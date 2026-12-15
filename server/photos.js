import { randomUUID } from 'node:crypto'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { put, del } from '@vercel/blob'
import sharp from 'sharp'
import { dataDir, httpError, localDatabase, prepareDir } from './config.js'

export const photoPath = /^\/uploads\/[a-f0-9-]{36}\.webp$/
const fields = {
  id: true,
  name: true,
  url: true,
  createdAt: true,
  products: { select: { product: { select: { name: true, categoryName: true } } } },
  _count: { select: { orderItems: true } },
}

function view({ id, name, url, createdAt, products, _count }) {
  return {
    id,
    name,
    url,
    createdAt,
    products: products.map(({ product }) => product.name),
    categories: [...new Set(products.map(({ product }) => product.categoryName))],
    orderCount: _count.orderItems,
  }
}

export async function listMedia(db) {
  const rows = await db.media.findMany({
    select: fields,
    where: { deleting: false },
    orderBy: { createdAt: 'desc' },
  })
  return rows.map(view)
}

async function webp(image) {
  const prefix = 'data:image/jpeg;base64,'
  if (typeof image !== 'string' || !image.startsWith(prefix) || image.length > 2000000)
    throw httpError(400, 'Choose a valid photo under the upload limit.')
  const data = Buffer.from(image.slice(prefix.length), 'base64')
  if (data[0] !== 255 || data[1] !== 216) throw httpError(400, 'Please choose a valid image.')
  return sharp(data, { limitInputPixels: 4000000 })
    .rotate()
    .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 87 })
    .toBuffer()
    .catch(() => {
      throw httpError(400, 'The image could not be processed.')
    })
}

// Only the server generates object names. A deployment never writes to ephemeral disk.
export function photoStorage() {
  const token = process.env.BLOB_READ_WRITE_TOKEN
  if (!token && localDatabase()) return diskStorage(dataDir)
  const requireToken = () => {
    if (!token) throw httpError(503, 'Connect Vercel Blob to manage photos.')
  }
  return {
    async save(id, bytes) {
      requireToken()
      const path = 'products/' + id + '.webp'
      const blob = await put(path, bytes, {
        access: 'public',
        token,
        contentType: 'image/webp',
        addRandomSuffix: false,
        allowOverwrite: false,
      })
      return { url: blob.url, path: blob.pathname }
    },
    async remove({ url }) {
      requireToken()
      await del(url, { token })
    },
  }
}

export function diskStorage(dir) {
  return {
    async save(id, bytes) {
      prepareDir(join(dir, 'uploads'))
      const path = 'uploads/' + id + '.webp'
      await writeFile(join(dir, path), bytes, { flag: 'wx', mode: 0o600 })
      return { url: '/' + path, path }
    },
    async remove({ url }) {
      if (!photoPath.test(url)) throw httpError(400, 'Invalid local photo.')
      try {
        await unlink(join(dir, url))
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    },
  }
}

export async function readPhoto(path, dir = dataDir) {
  if (!photoPath.test(path) || (dir === dataDir && !localDatabase())) return null
  try {
    return await readFile(join(dir, path))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

export async function savePhoto(db, { name, image }, storage = photoStorage()) {
  if (typeof name !== 'string' || !name.trim() || name.length > 80 || /[\u0000-\u001f]/.test(name))
    throw httpError(400, 'Enter a photo name up to 80 characters.')
  const bytes = await webp(image)
  const id = randomUUID()
  let object
  try {
    object = await storage.save(id, bytes)
  } catch (error) {
    if (error.status === 503) throw error
    throw httpError(502, 'Could not upload the photo. Please try again.')
  }
  try {
    return view(await db.media.create({ data: { id, name: name.trim(), ...object }, select: fields }))
  } catch (error) {
    // A dropped database response can mean the insert actually succeeded.
    const stored = await db.media.findUnique({ where: { id }, select: fields })
    if (stored) return view(stored)
    await storage.remove(object)
    throw error
  }
}

export async function removePhoto(db, { id }, storage = photoStorage()) {
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id))
    throw httpError(400, 'Choose a library photo.')
  // Product saves lock the same row and refuse to link a pending deletion.
  // Check both relations after obtaining the lock, before contacting Blob.
  const item = await db.$transaction(async (tx) => {
    const claim = await tx.media.updateMany({ where: { id, deleting: false }, data: { deleting: true } })
    if (!claim.count) throw httpError(409, 'This photo is no longer available.')
    const row = await tx.media.findUniqueOrThrow({
      where: { id },
      select: { path: true, url: true, _count: { select: { products: true, orderItems: true } } },
    })
    if (row._count.products || row._count.orderItems)
      throw httpError(409, 'This photo is still used by a product or order.')
    return { path: row.path, url: row.url }
  })
  try {
    await storage.remove(item)
  } catch {
    await db.media.update({ where: { id }, data: { deleting: false } })
    throw httpError(502, 'Could not delete the photo. Please try again.')
  }
  await db.media.delete({ where: { id, deleting: true } })
  return { ok: true }
}
