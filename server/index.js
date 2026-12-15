import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve, extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { Store } from './store.js'
import { OwnerAuth } from './auth.js'
import { dataDir, prepareDir, httpError } from './config.js'
import { sampleMenu } from './menu.js'
import { servePage } from './pages.js'

const formats = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}
const photoPath = /^\/uploads\/[a-f0-9]{64}\.webp$/

async function serveStatic(path, res, dir) {
  const upload = photoPath.test(path)
  if (
    !upload &&
    !/^\/(?:favicon\.(?:ico|svg)|(?:favicon-96x96|apple-touch-icon|icon-192|icon-512)\.png|site\.webmanifest|assets\/share\.jpg|app\.(?:js|css)|licenses\.txt|assets\/(?:hero|chef|i[0-7])\.webp|fonts\/[a-zA-Z0-9_-]+\.woff2|chunks\/[a-zA-Z0-9_-]+\.js)$/.test(
      path,
    )
  )
    throw httpError(404, 'Not found.')
  const content = await readFile(join(upload ? dir : 'dist', path)).catch((error) => {
    if (error.code === 'ENOENT') throw httpError(404, 'Not found.')
    throw error
  })
  res.setHeader('Content-Type', formats[extname(path)])
  res.setHeader(
    'Cache-Control',
    upload || path.startsWith('/fonts/') || path.startsWith('/chunks/')
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
  )
  res.end(content)
}

function json(res, value, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(value))
}

async function bodyOf(req, limit = 160000) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw httpError(415, 'Expected JSON.')
  if (Number(req.headers['content-length']) > limit) throw httpError(413, 'The request is too large.')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw httpError(413, 'The request is too large.')
    chunks.push(chunk)
  }
  try {
    const obj = JSON.parse(Buffer.concat(chunks).toString())
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error()
    return obj
  } catch {
    throw httpError(400, 'Invalid JSON data.')
  }
}

async function savePhoto(input, dir) {
  if (typeof input !== 'string' || !input.startsWith('data:image/jpeg;base64,'))
    throw httpError(400, 'Select a photo to upload.')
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
  const image = '/uploads/' + createHash('sha256').update(bytes).digest('hex') + '.webp'
  await writeFile(join(dir, image), bytes, { mode: 0o600, flag: 'wx' }).catch((error) => {
    if (error.code !== 'EEXIST') throw error
  })
  return image
}

function limiter() {
  const buckets = new Map()
  return (key, limit, ms) => {
    const now = Date.now()
    if (buckets.size > 1000) for (const [k, v] of buckets) if (v.end <= now) buckets.delete(k)
    if (!buckets.has(key) || buckets.get(key).end <= now) buckets.set(key, { count: 0, end: now + ms })
    const state = buckets.get(key)
    if (++state.count > limit) throw httpError(429, 'Please wait before trying again.')
  }
}

export function createApp({
  dir = dataDir,
  development = false,
  origin = '',
  seed = development ? sampleMenu : [],
} = {}) {
  if (origin && (!origin.startsWith('https://') || new URL(origin).origin !== origin))
    throw Error('PUBLIC_ORIGIN must be an HTTPS origin without a path or trailing slash.')
  if (development && origin) throw Error('Use production mode with PUBLIC_ORIGIN.')
  prepareDir(dir)
  prepareDir(join(dir, 'uploads'))
  const store = new Store(join(dir, 'chantaly.sqlite'), seed)
  const auth = new OwnerAuth(store.db)
  const throttle = limiter()
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    )
    res.setHeader('Cache-Control', 'no-store')
    try {
      const host = req.headers.host
      const localPort = req.socket.localPort
      const allowed = origin
        ? host === new URL(origin).host
        : [`127.0.0.1:${localPort}`, `localhost:${localPort}`].includes(host)
      if (!allowed) throw httpError(403, 'Unexpected host.')
      const path = req.url.split('?')[0]
      if (!path.startsWith('/api/')) {
        if (!['GET', 'HEAD'].includes(req.method)) throw httpError(405, 'Method not allowed.')
        if (servePage({ path, origin: origin || 'http://' + host, store, development, res })) return
        return await serveStatic(path, res, dir)
      }
      res.setHeader('X-Robots-Tag', 'noindex')
      if (req.method !== 'GET' && req.headers.origin !== (origin || 'http://' + host))
        throw httpError(403, 'The request must come from this site.')
      const route = req.method + ' ' + path
      if (route === 'GET /api/products') return json(res, store.products())
      const ip = req.socket.remoteAddress
      if (route === 'POST /api/orders') {
        throttle('checkout:' + ip, 60, 60000)
        const body = await bodyOf(req)
        const { id, date, slot, total } = store.createOrder(body, 'Website', body.requestId)
        return json(res, { id, date, slot, total }, 201)
      }
      const localSetup = development && !origin && ip === '127.0.0.1' && !auth.configured()
      if (route === 'POST /api/logout') {
        auth.setSession(req, res, !!origin, false)
        return json(res, { ok: true })
      }
      if (route === 'POST /api/login' || route === 'POST /api/setup') {
        throttle('login:' + ip, 10, 60000)
        const { password } = await bodyOf(req, 4096)
        if (path === '/api/setup') {
          if (!localSetup) throw httpError(403, 'Owner setup is unavailable.')
          await auth.setPassword(password)
        } else if (!(await auth.verify(password))) throw httpError(401, 'Incorrect password.')
        auth.setSession(req, res, !!origin, true)
        return json(res, { ok: true })
      }
      if (!auth.check(req))
        return json(res, { error: 'Sign in to manage Chantaly.', setup: localSetup }, 401)
      if (route === 'GET /api/owner')
        return json(res, { products: store.products(true), orders: store.orders() })
      if (route === 'PUT /api/owner/products') {
        const product = await bodyOf(req, 2500000)
        if (typeof product.image === 'string' && product.image.startsWith('data:'))
          product.image = await savePhoto(product.image, dir)
        if (photoPath.test(product.image) && !existsSync(join(dir, product.image)))
          throw httpError(400, 'Upload a valid menu photo.')
        return json(res, store.saveProduct(product))
      }
      if (route === 'POST /api/owner/orders') {
        const body = await bodyOf(req)
        return json(res, store.createOrder(body, 'Phone', body.requestId), 201)
      }
      if (route === 'PUT /api/owner/orders') return json(res, store.updateOrder(await bodyOf(req)))
      throw httpError(404, 'Unknown route.')
    } catch (error) {
      if (res.destroyed || res.headersSent) return
      if (!error.status) console.error('Request failed:', development ? error : error.code || error.name)
      json(
        res,
        { error: error.status ? error.message : 'Unable to process this request. Please try again.' },
        error.status || 500,
      )
    }
  })
  server.on('close', () => store.close())
  return server
}

export async function start({ development = false } = {}) {
  process.umask(0o077)
  if (!existsSync(resolve('dist/index.html')))
    throw Error('Run npm run build before starting the server.')
  const port = Number(process.env.PORT || 4173)
  const origin = process.env.PUBLIC_ORIGIN || ''
  const server = createApp({ development, origin })
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  const url = origin || 'http://127.0.0.1:' + server.address().port
  console.log('Chantaly storefront  ' + url + '/\nOwner dashboard     ' + url + '/owner')
  return server
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await start()
