import { httpError } from './config.js'
import { checkWrite, publicOrigin } from './origin.js'
import { listMedia, removePhoto, savePhoto } from './photos.js'

function json(value, status = 200, cookie) {
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  if (cookie) headers['Set-Cookie'] = cookie
  return Response.json(value, { status, headers })
}

async function bodyOf(request, limit = 160000) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    throw httpError(415, 'Expected JSON.')
  if (Number(request.headers.get('content-length')) > limit)
    throw httpError(413, 'The request is too large.')
  const chunks = []
  let size = 0
  for await (const chunk of request.body || []) {
    size += chunk.byteLength
    if (size > limit) throw httpError(413, 'The request is too large.')
    chunks.push(chunk)
  }
  try {
    const obj = JSON.parse(Buffer.concat(chunks).toString())
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw Error()
    return obj
  } catch {
    throw httpError(400, 'Invalid JSON data.')
  }
}

function limiter() {
  const buckets = new Map()
  return (key, limit, ms) => {
    const now = Date.now()
    if (buckets.size > 1000) for (const [k, v] of buckets) if (v.end <= now) buckets.delete(k)
    if (!buckets.has(key) || buckets.get(key).end <= now) buckets.set(key, { count: 0, end: now + ms })
    if (++buckets.get(key).count > limit) throw httpError(429, 'Please wait before trying again.')
  }
}

export function createApi(getRuntime, allowSetup = false, storage) {
  const throttle = limiter()
  return async function handle(request) {
    try {
      const path = new URL(request.url).pathname
      const route = request.method + ' ' + path
      const origin = publicOrigin(request.headers)
      const secure = request.method === 'GET' ? false : checkWrite(request)
      const { store, auth } = await getRuntime()
      if (route === 'GET /api/products') return json(await store.products())
      const ip =
        process.env.VERCEL === '1'
          ? request.headers.get('x-vercel-forwarded-for')?.split(',')[0]
          : 'local'
      if (route === 'POST /api/orders') {
        throttle('checkout:' + ip, 60, 60000)
        const body = await bodyOf(request)
        const { id, date, slot, total } = await store.createOrder(body, 'Website', body.requestId)
        return json({ id, date, slot, total }, 201)
      }
      const setup = allowSetup && origin.startsWith('http://') && !(await auth.configured())
      if (route === 'POST /api/logout')
        return json({ ok: true }, 200, await auth.setSession(request, secure, false))
      if (route === 'POST /api/login' || route === 'POST /api/setup') {
        throttle('login:' + ip, 10, 60000)
        const { password } = await bodyOf(request, 4096)
        if (path === '/api/setup') {
          if (!setup) throw httpError(403, 'Owner setup is unavailable.')
          await auth.setPassword(password)
        } else if (!(await auth.verify(password))) throw httpError(401, 'Incorrect password.')
        return json({ ok: true }, 200, await auth.setSession(request, secure, true))
      }
      if (!(await auth.check(request))) return json({ error: 'Sign in to manage Chantaly.', setup }, 401)
      if (route === 'GET /api/owner') {
        const [products, orders, media] = await Promise.all([
          store.products(true),
          store.orders(),
          listMedia(store.db),
        ])
        return json({ products, orders, media })
      }
      if (route === 'GET /api/owner/media') return json(await listMedia(store.db))
      if (route === 'POST /api/owner/media')
        return json(await savePhoto(store.db, await bodyOf(request, 2100000), storage), 201)
      if (route === 'DELETE /api/owner/media')
        return json(await removePhoto(store.db, await bodyOf(request, 4096), storage))
      if (route === 'PUT /api/owner/products')
        return json(await store.saveProduct(await bodyOf(request)))
      if (route === 'POST /api/owner/products/delete')
        return json(await store.deleteProduct(await bodyOf(request, 4096)))
      if (route === 'POST /api/owner/orders') {
        const body = await bodyOf(request)
        return json(await store.createOrder(body, 'Phone', body.requestId), 201)
      }
      if (route === 'PUT /api/owner/orders') return json(await store.updateOrder(await bodyOf(request)))
      throw httpError(404, 'Unknown route.')
    } catch (error) {
      if (!error.status) console.error('Request failed:', error.code || error.name)
      return json(
        { error: error.status ? error.message : 'Unable to process this request. Please try again.' },
        error.status || 500,
      )
    }
  }
}
