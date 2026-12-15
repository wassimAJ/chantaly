import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { createApi } from '../server/api.js'
import { initRuntime } from '../server/runtime.js'
import { Store } from '../server/store.js'
import { sampleMenu } from '../server/menu.js'
import { readPhoto } from '../server/photos.js'
import { today } from '../src/shared.js'

async function fixture(t, development = true) {
  const dir = mkdtempSync(join(tmpdir(), 'chantaly-api-'))
  const base = 'http://127.0.0.1:4173'
  let runtime
  async function start() {
    runtime?.store.close()
    runtime = await initRuntime(
      await Store.open({ url: 'file:' + join(dir, 'chantaly.sqlite') }, development ? sampleMenu : []),
    )
  }
  t.after(() => {
    runtime?.store.close()
    rmSync(dir, { recursive: true, force: true })
  })
  await start()
  const handler = createApi(async () => runtime, development)
  async function api(method, path, expected, body, cookie, origin = base) {
    const headers = { host: new URL(base).host }
    if (cookie) headers.cookie = cookie
    if (origin) headers.origin = origin
    if (body) headers['content-type'] = 'application/json'
    const response = await handler(
      new Request(base + '/api/' + path, { method, headers, body: JSON.stringify(body) }),
    )
    const data = await response.json()
    assert.equal(response.status, expected, method + ' ' + path + ' returned ' + response.status)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const setCookie = response.headers.get('set-cookie')
    return { data, setCookie, cookie: setCookie?.split(';')[0] }
  }
  return { api, restart: start, image: (path) => readPhoto(runtime.store.db, path) }
}

test('only the first local development setup can establish an owner, and logout invalidates the session', async (t) => {
  const { api } = await fixture(t)
  const { data: guest } = await api('GET', 'owner', 401)
  assert.equal(guest.setup, true)
  assert.equal(guest.orders, undefined)
  await api('PUT', 'owner/products', 401, {})
  await api('POST', 'owner/orders', 401, {})
  await api('PUT', 'owner/orders', 401, {})

  const credentials = { password: randomUUID() }
  await api('POST', 'setup', 400, { password: 'short' })
  const { cookie, setCookie } = await api('POST', 'setup', 200, credentials)
  assert.match(setCookie, /; HttpOnly/)
  assert.match(setCookie, /; SameSite=Strict/)
  assert.deepEqual((await api('GET', 'owner', 200, undefined, cookie)).data.orders, [])
  await api('POST', 'setup', 403, { password: randomUUID() })
  assert.equal((await api('GET', 'owner', 401)).data.setup, false)
  const logout = await api('POST', 'logout', 200, {}, cookie)
  assert.match(logout.setCookie, /Max-Age=0/)
  await api('GET', 'owner', 401, undefined, cookie)
  await api('POST', 'login', 401, { password: randomUUID() })
  const loggedIn = await api('POST', 'login', 200, credentials)
  assert.notEqual(loggedIn.cookie, cookie)
  await api('GET', 'owner', 200, undefined, loggedIn.cookie)
})

test('production does not expose setup or seed a development menu', async (t) => {
  const { api } = await fixture(t, false)
  assert.equal((await api('GET', 'owner', 401)).data.setup, false)
  await api('POST', 'setup', 403, { password: randomUUID() })
  assert.deepEqual((await api('GET', 'products', 200)).data, [])
})

test('public receipts contain only scheduling and amount, owner sees validated website and phone orders', async (t) => {
  const { api } = await fixture(t)
  const { cookie } = await api('POST', 'setup', 200, { password: randomUUID() })
  const [p] = (await api('GET', 'products', 200)).data
  const item = { id: p.id, price: p.price, qty: 2, name: 'Other name', comment: 'Pack separately' }
  const request = {
    requestId: randomUUID(),
    name: 'Test buyer',
    phone: '00000000',
    address: 'Test address',
    date: today(),
    slot: 1,
    source: 'Phone',
    status: 'Confirmed',
    total: 0,
    collected: true,
    privateNotes: 'Owner only',
    items: [item],
  }
  await api('POST', 'orders', 403, request, undefined, null)
  await api('POST', 'orders', 409, { ...request, items: [{ ...item, price: p.price + 1 }] })
  const { data: receipt } = await api('POST', 'orders', 201, request)
  assert.deepEqual(receipt, {
    id: 'CH-1001',
    date: request.date,
    slot: request.slot,
    total: p.price * 2,
  })
  const { data: owner } = await api('GET', 'owner', 200, undefined, cookie)
  assert.equal(owner.orders.length, 1)
  const [order] = owner.orders
  assert.equal(order.source, 'Website')
  assert.equal(order.status, 'New')
  assert.equal(order.collected, false)
  assert.equal(order.privateNotes, '')
  assert.equal(order.items[0].name, p.name)
  assert.equal(order.items[0].comment, item.comment)
  const edited = { ...order, status: 'Preparing', privateNotes: 'Keep warm' }
  await api('PUT', 'owner/orders', 200, edited, cookie)
  assert.deepEqual((await api('POST', 'orders', 201, request)).data, receipt)
  const { data: call } = await api(
    'POST',
    'owner/orders',
    201,
    { ...request, requestId: randomUUID() },
    cookie,
  )
  assert.equal(call.source, 'Phone')
  assert.equal(call.status, 'Confirmed')
  assert.equal(call.privateNotes, request.privateNotes)
  assert.equal((await api('GET', 'owner', 200, undefined, cookie)).data.orders.length, 2)
})

test('same-origin owner writes persist menu uploads as WebP and keep hidden products off the public menu', async (t) => {
  const { api, restart, image } = await fixture(t)
  const { cookie } = await api('POST', 'setup', 200, { password: randomUUID() })
  const [p] = (await api('GET', 'products', 200)).data
  await api('PUT', 'owner/products', 403, { ...p, hidden: true }, cookie, 'https://example.invalid')
  assert.deepEqual((await api('GET', 'products', 200)).data[0], p)
  const jpeg = await sharp({ create: { width: 4, height: 3, channels: 3, background: '#73101a' } })
    .jpeg()
    .toBuffer()
  const product = { ...p, image: 'data:image/jpeg;base64,' + jpeg.toString('base64') }
  const { data: updated } = await api('PUT', 'owner/products', 200, product, cookie)
  assert.match(updated.image, /^\/uploads\/[a-f0-9]{64}\.webp$/)
  await restart()
  assert.deepEqual((await api('GET', 'products', 200)).data[0], updated)
  const bytes = Buffer.from(await image(updated.image))
  assert.equal((await sharp(bytes).metadata()).format, 'webp')
  assert.equal(updated.image, '/uploads/' + createHash('sha256').update(bytes).digest('hex') + '.webp')
  await api('PUT', 'owner/products', 200, { ...updated, hidden: true }, cookie)
  assert.equal(
    (await api('GET', 'products', 200)).data.some((item) => item.id === p.id),
    false,
  )
  assert.equal((await api('GET', 'owner', 200, undefined, cookie)).data.products[0].hidden, true)
})
