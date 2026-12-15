import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { dataDir, httpError } from './config.js'

export const photoPath = /^\/uploads\/[a-f0-9]{64}\.webp$/

export async function savePhoto(db, input) {
  if (!input.startsWith('data:image/jpeg;base64,')) throw httpError(400, 'Select a photo to upload.')
  const data = Buffer.from(input.slice('data:image/jpeg;base64,'.length), 'base64')
  if (data[0] !== 255 || data[1] !== 216) throw httpError(400, 'Please choose a valid image.')
  const bytes = await sharp(data, { limitInputPixels: 4000000 })
    .rotate()
    .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 87 })
    .toBuffer()
    .catch(() => {
      throw httpError(400, 'The image could not be processed.')
    })
  const path = '/uploads/' + createHash('sha256').update(bytes).digest('hex') + '.webp'
  await db.execute({
    sql: 'INSERT OR IGNORE INTO product_images(path,content) VALUES (?,?)',
    args: [path, bytes],
  })
  return path
}

export async function readPhoto(db, path) {
  if (!photoPath.test(path)) return null
  const result = await db.execute({
    sql: 'SELECT content FROM product_images WHERE path=?',
    args: [path],
  })
  if (result.rows.length) return result.rows[0].content
  // Preserve existing uploads from the standalone SQLite app.
  if (process.env.TURSO_DATABASE_URL || process.env.VERCEL === '1') return null
  try {
    return await readFile(join(dataDir, path))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}
