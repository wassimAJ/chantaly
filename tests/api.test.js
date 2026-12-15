import { createTestDatabase, testDatabase } from './postgres.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { createApi } from '../server/api.js'
import { initRuntime } from '../server/runtime.js'
import { Store } from '../server/store.js'
import { sampleMenu } from '../server/menu.js'
import { diskStorage, readPhoto, removePhoto, listMedia } from '../server/photos.js'
import { today } from '../src/shared.js'

async function fixture(t, development = true) {
  const db = await createTestDatabase()
  const dir = mkdtempSync(join(tmpdir(), 'chantaly-api-'))
  const base = 'http://127.0.0.1:4173'
  let runtime
  async function start() {
    await runtime?.store.close()
    runtime = await initRuntime(await Store.open({ url: db.url }, development ? sampleMenu : []))
  }
  t.after(async () => {
    await runtime?.store.close()
    await db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  await start()
  const handler = createApi(async () => runtime, development, diskStorage(dir))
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
  return { api, restart: start, image: (path) => readPhoto(path, dir) }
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
  const data = { name: 'Pie', image: 'data:image/jpeg;base64,' + jpeg.toString('base64') }
  await api('POST', 'owner/media', 401, data)
  await api('GET', 'owner/media', 401)
  await api('DELETE', 'owner/media', 401, { id: randomUUID() })
  await api('POST', 'owner/media', 400, { ...data, image: 'data:image/jpeg;base64,AA==' }, cookie)
  await api('POST', 'owner/media', 403, data, cookie, 'https://other.invalid')
  const { data: photo } = await api('POST', 'owner/media', 201, data, cookie)
  const { data: updated } = await api(
    'PUT',
    'owner/products',
    200,
    { ...p, mediaIds: [photo.id] },
    cookie,
  )
  assert.equal(updated.image, '/uploads/' + photo.id + '.webp')
  assert.deepEqual(updated.images, [{ id: photo.id, url: photo.url }])
  await restart()
  assert.deepEqual((await api('GET', 'products', 200)).data[0], updated)
  const bytes = Buffer.from(await image(updated.image))
  assert.equal((await sharp(bytes).metadata()).format, 'webp')
  await api('PUT', 'owner/products', 200, { ...updated, hidden: true }, cookie)
  assert.equal(
    (await api('GET', 'products', 200)).data.some((item) => item.id === p.id),
    false,
  )
  assert.equal((await api('GET', 'owner', 200, undefined, cookie)).data.products[0].hidden, true)
})

test('library filters reflect shared products, archives, and permanent historical use', async (t) => {
  const { api, image } = await fixture(t)
  const { cookie } = await api('POST', 'setup', 200, { password: randomUUID() })
  const { data: menu } = await api('GET', 'products', 200)
  const [p] = menu
  const q = menu.find((item) => item.category !== p.category)
  const jpeg = await sharp({ create: { width: 5, height: 4, channels: 3, background: '#bb5158' } })
    .jpeg()
    .toBuffer()
  const upload = async (name) =>
    (
      await api(
        'POST',
        'owner/media',
        201,
        { name, image: 'data:image/jpeg;base64,' + jpeg.toString('base64') },
        cookie,
      )
    ).data
  const a = await upload('first')
  const b = await upload('second')
  const list = async () => (await api('GET', 'owner/media', 200, undefined, cookie)).data
  const save = async (item, ids, extra = {}) =>
    (await api('PUT', 'owner/products', 200, { ...item, ...extra, mediaIds: ids }, cookie)).data
  let first = await save(p, [a.id, b.id])
  let second = await save(q, [b.id])
  assert.deepEqual(
    new Set((await list()).find((row) => row.id === b.id).categories),
    new Set([p.category, q.category]),
  )
  await api('POST', 'orders', 201, {
    name: 'Test buyer',
    phone: '00000000',
    address: 'Test',
    date: today(),
    slot: 0,
    requestId: randomUUID(),
    items: [{ id: p.id, price: p.price, qty: 1 }],
  })
  first = await save(first, [b.id])
  assert.equal(first.image, b.url)
  assert.equal((await list()).find((row) => row.id === a.id).orderCount, 1)
  await api('DELETE', 'owner/media', 409, { id: a.id }, cookie)
  await api('POST', 'owner/products/delete', 409, { id: p.id, version: first.version }, cookie)
  first = await save(first, [b.id], { archived: true, hidden: true })
  second = await save(second, [])
  await api('DELETE', 'owner/media', 409, { id: b.id }, cookie)
  await api('POST', 'owner/products/delete', 200, { id: p.id, version: first.version }, cookie)
  await api('DELETE', 'owner/media', 200, { id: b.id }, cookie)
  assert.equal(await image(b.url), null)
  await api('PUT', 'owner/products', 409, { ...second, mediaIds: [b.id] }, cookie)
  await api('DELETE', 'owner/media', 409, { id: a.id }, cookie)
  const dashboard = (await api('GET', 'owner', 200, undefined, cookie)).data
  assert.equal(dashboard.orders[0].items[0].image, a.url)
  assert.equal(dashboard.media.length, 1)
  assert.deepEqual(dashboard.media[0].products, [])
})

test('a failed object removal unlocks the photo and an in-flight deletion blocks new product links', async (t) => {
  const url = await testDatabase(t)
  const store = await Store.open({ url }, sampleMenu)
  t.after(() => store.close())
  const [product] = await store.products()
  const id = randomUUID()
  const path = 'products/' + id + '.webp'
  const row = await store.db.media.create({
    data: { id, path, url: 'https://library.public.blob.vercel-storage.com/' + path, name: 'Pie' },
  })
  const link = () => store.saveProduct({ ...product, mediaIds: [id] })
  await assert.rejects(
    removePhoto(store.db, row, {
      remove: async () => {
        throw Error('offline')
      },
    }),
    { status: 502 },
  )
  assert.equal((await listMedia(store.db)).length, 1)
  let attempts = 0
  await removePhoto(store.db, row, {
    remove: async () => {
      attempts++
      await assert.rejects(link(), { status: 409 })
      assert.equal((await listMedia(store.db)).length, 0)
    },
  })
  assert.equal(attempts, 1)
  assert.equal(await store.db.media.count(), 0)
  await assert.rejects(link(), { status: 409 })
})
