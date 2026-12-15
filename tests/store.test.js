import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Store } from '../server/store.js'
import { today, plus } from '../src/shared.js'

const rolls = {
  id: 'p1',
  name: 'Cheese rolls',
  ar: 'رقاقات بالجبنة',
  image: 'i1',
  category: 'Kibbeh & rolls',
  unit: '12 pieces',
  price: 7.15,
}
const box = {
  id: 'b0',
  name: 'Party box',
  image: 'i7',
  category: 'Party boxes',
  unit: '24 pieces',
  price: 12.95,
  contents: [{ name: rolls.name, ar: rolls.ar, qty: 24 }],
}
const line = { id: rolls.id, qty: 3, price: rolls.price, comment: 'No mint' }
const draft = () => ({
  name: 'Test Buyer',
  phone: '+٩٦١ ٨١ ٠٠٠ ٠٠٠',
  address: 'Test street',
  date: today(),
  slot: 1,
  items: [line],
})

async function temporary(t) {
  const directory = await mkdtemp(join(tmpdir(), 'chantaly-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return { url: 'file:' + join(directory, 'orders.sqlite') }
}

async function fresh(t) {
  const store = await Store.open(await temporary(t), [rolls, box])
  t.after(() => store.close())
  return store
}

test('seeds once, persists across restarts and detects concurrent edits', async (t) => {
  const config = await temporary(t)
  const first = await Store.open(config, [rolls])
  const second = await Store.open(config, [box])
  const requestId = randomUUID()
  const body = draft()
  let updated, product
  try {
    assert.deepEqual(await first.orders(), [])
    const [initial] = await second.products()
    assert.equal(initial.name, rolls.name)
    const placed = await first.createOrder(body, 'Website', requestId)
    assert.deepEqual(await second.createOrder(body, 'Website', requestId), placed)
    updated = await second.updateOrder({ ...placed, status: 'Confirmed', privateNotes: 'Fragile' })
    await assert.rejects(first.updateOrder({ ...placed, status: 'Cancelled' }), { status: 409 })
    product = await first.saveProduct({ ...initial, price: 9, hidden: true })
    await assert.rejects(second.saveProduct(initial), { status: 409 })
    assert.deepEqual(await second.products(), [])
  } finally {
    second.close()
    first.close()
  }
  const reopened = await Store.open(config, [rolls, box])
  try {
    assert.deepEqual(await reopened.orders(), [updated])
    assert.deepEqual(await reopened.products(true), [product])
    assert.equal((await reopened.createOrder(body, 'Website', requestId)).id, updated.id)
  } finally {
    reopened.close()
  }
})

test('website checkout normalizes contact details and trusts only catalog prices, descriptions and contents', async (t) => {
  const store = await fresh(t)
  const created = await store.createOrder(
    {
      ...draft(),
      source: 'Phone',
      status: 'Delivered',
      collected: true,
      total: 0,
      id: 'CH-5000',
      privateNotes: 'override',
      email: 'Test@EXAMPLE.COM',
      items: [
        { ...line, name: 'Other' },
        { id: box.id, qty: 2, price: box.price, contents: [] },
      ],
    },
    'Website',
    randomUUID(),
  )
  assert.equal(created.id, 'CH-1001')
  assert.equal(created.version, 1)
  assert.equal(created.source, 'Website')
  assert.equal(created.status, 'New')
  assert.equal(created.collected, false)
  assert.equal(created.privateNotes, '')
  assert.equal(created.phone, '+961 81 000 000')
  assert.equal(created.email, 'Test@example.com')
  assert.equal(created.total, 47.35)
  assert.equal(created.items[0].name, rolls.name)
  assert.equal(created.items[0].comment, line.comment)
  assert.deepEqual(created.items[1].contents, box.contents)
})

test('phone orders share the order book and start as confirmed or pending', async (t) => {
  const store = await fresh(t)
  const web = await store.createOrder(draft(), 'Website', randomUUID())
  const call = await store.createOrder(
    { ...draft(), collected: true, privateNotes: 'Call back' },
    'Phone',
    randomUUID(),
  )
  const pending = await store.createOrder({ ...draft(), status: 'New' }, 'Phone', randomUUID())
  assert.equal(call.source, 'Phone')
  assert.equal(call.privateNotes, 'Call back')
  assert.equal(call.status, 'Confirmed')
  assert.equal(call.collected, false)
  assert.equal(pending.status, 'New')
  assert.deepEqual(await store.orders(), [pending, call, web])
  await assert.rejects(store.createOrder({ ...draft(), status: 'Delivered' }, 'Phone', randomUUID()), {
    status: 400,
  })
})

test('retries return the original receipt, never disclosing private edits or duplicating an order', async (t) => {
  const store = await fresh(t)
  const request = randomUUID()
  const body = draft()
  const initial = await store.createOrder(body, 'Website', request)
  const edited = await store.updateOrder({
    ...initial,
    source: 'Phone',
    address: 'New address',
    privateNotes: 'Private',
  })
  assert.equal(edited.source, 'Website')
  await store.updateOrder({ ...edited, status: 'Preparing' })
  await store.saveProduct({ ...(await store.products())[0], archived: true })
  assert.deepEqual(await store.createOrder(body, 'Website', request), initial)
  await assert.rejects(store.createOrder({ ...body, slot: 2 }, 'Website', request), { status: 409 })
  await assert.rejects(store.createOrder(body, 'Phone', request), { status: 409 })
  assert.equal((await store.orders()).length, 1)
})

test('rejects malformed or outdated checkouts without partial writes', async (t) => {
  const store = await fresh(t)
  const request = randomUUID()
  const body = draft()
  await assert.rejects(store.createOrder(body, 'Website', 'not-a-uuid'), { status: 400 })
  for (const patch of [
    { name: ' ' },
    { phone: '1234' },
    { address: '' },
    { email: 'test@' },
    { date: plus(today(), -1) },
    { date: '2099-02-29' },
    { date: '2099-01-1' },
    { slot: '1' },
    { slot: 3 },
    { items: [] },
    { items: [line, line] },
    { items: [null] },
    { items: [{ ...line, qty: 1.2 }] },
    { items: [{ ...line, qty: 0 }] },
    { items: [{ ...line, price: '7.15' }] },
    { items: [{ ...line, comment: 'x'.repeat(301) }] },
  ]) {
    await assert.rejects(store.createOrder({ ...body, ...patch }, 'Website', request), { status: 400 })
  }
  for (const items of [[{ ...line, price: 0.01 }], [line, { ...line, id: 'missing' }]]) {
    await assert.rejects(store.createOrder({ ...body, items }, 'Website', request), { status: 409 })
  }
  assert.deepEqual(await store.orders(), [])
  assert.equal((await store.createOrder(body, 'Website', request)).id, 'CH-1001')
})

test('new catalog items support translations, uploads, hiding, archiving and restoring', async (t) => {
  const store = await fresh(t)
  const product = {
    ...rolls,
    id: 'product-' + randomUUID(),
    image: '/uploads/' + 'a'.repeat(64) + '.webp',
  }
  const created = await store.saveProduct(product)
  assert.equal(created.ar, product.ar)
  assert.equal(created.image, product.image)
  assert.equal((await store.products()).length, 3)
  const hidden = await store.saveProduct({ ...created, hidden: true })
  assert.equal((await store.products()).length, 2)
  const order = { ...draft(), items: [{ ...line, id: created.id }] }
  await assert.rejects(store.createOrder(order, 'Website', randomUUID()), { status: 409 })
  const archived = await store.saveProduct({ ...hidden, hidden: false, archived: true })
  assert.equal((await store.products()).length, 2)
  assert.equal((await store.products(true)).length, 3)
  await assert.rejects(store.createOrder(order, 'Phone', randomUUID()), { status: 409 })
  await store.saveProduct({ ...archived, archived: false })
  assert.equal((await store.products()).length, 3)
  assert.equal((await store.createOrder(order, 'Website', randomUUID())).items[0].id, created.id)
})

test('checks price precision, categories, photo references, box contents and product versions', async (t) => {
  const store = await fresh(t)
  const [product, bundle] = await store.products()
  for (const patch of [
    { name: '' },
    { price: 0 },
    { price: 1.234 },
    { price: Infinity },
    { unit: ' ' },
    { image: 'https://example.com/image' },
    { hidden: 'true' },
    { category: 'Unknown' },
  ]) {
    await assert.rejects(store.saveProduct({ ...product, ...patch }), { status: 400 })
  }
  await assert.rejects(store.saveProduct({ ...bundle, contents: [] }), { status: 400 })
  await assert.rejects(store.saveProduct({ ...bundle, contents: [{ name: rolls.name, qty: -1 }] }), {
    status: 400,
  })
  await assert.rejects(store.saveProduct({ ...product, version: undefined }), { status: 409 })
  assert.deepEqual(await store.products(), [product, bundle])
})

test('rescheduling preserves original order lines and prices when the menu changes', async (t) => {
  const store = await fresh(t)
  const old = await store.createOrder(
    { ...draft(), items: [{ id: box.id, qty: 1, price: box.price }] },
    'Website',
    randomUUID(),
  )
  await store.saveProduct({
    ...(await store.products())[1],
    price: 20,
    archived: true,
    contents: [{ name: 'Changed', qty: 5 }],
  })
  const updated = await store.updateOrder({
    ...old,
    date: plus(today(), 3),
    slot: 2,
    items: [...old.items, line],
  })
  assert.equal(updated.total, 34.4)
  assert.deepEqual(updated.items[0], old.items[0])
  assert.equal(updated.slot, 2)
  assert.equal(updated.date, plus(today(), 3))
  assert.equal(updated.version, old.version + 1)
  await assert.rejects(store.updateOrder({ ...updated, date: plus(today(), -1) }), { status: 400 })
  await assert.rejects(store.updateOrder({ ...updated, items: [{ ...old.items[0], price: 20 }] }), {
    status: 409,
  })
  assert.deepEqual(await store.orders(), [updated])
})

test('after Beirut midnight, existing orders can still be fulfilled but past windows cannot be newly requested', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2030, 0, 1, 21, 59) })
  const store = await fresh(t)
  assert.equal(today(), '2030-01-01')
  const original = await store.createOrder(draft(), 'Phone', randomUUID())
  t.mock.timers.tick(120000)
  assert.equal(today(), '2030-01-02')
  await assert.rejects(store.updateOrder({ ...original, slot: 2 }), { status: 400 })
  assert.equal((await store.updateOrder({ ...original, status: 'Delivered' })).status, 'Delivered')
})

test('locks cancelled orders and allows only collection updates after delivery', async (t) => {
  const store = await fresh(t)
  const a = await store.createOrder(draft(), 'Website', randomUUID())
  const b = await store.createOrder(draft(), 'Phone', randomUUID())
  const cancelled = await store.updateOrder({ ...a, status: 'Cancelled' })
  await assert.rejects(store.updateOrder({ ...cancelled, status: 'New' }), { status: 409 })
  const delivered = await store.updateOrder({ ...b, status: 'Delivered' })
  assert.equal(delivered.collected, false)
  await assert.rejects(store.updateOrder({ ...delivered, address: 'Elsewhere' }), { status: 409 })
  await assert.rejects(store.updateOrder({ ...delivered, status: 'Preparing' }), { status: 409 })
  const paid = await store.updateOrder({ ...delivered, collected: true })
  assert.deepEqual(await store.orders(), [paid, cancelled])
})

test('concurrent opens seed exactly once and concurrent retries create one order', async (t) => {
  const config = await temporary(t)
  const stores = await Promise.all([Store.open(config, [rolls, box]), Store.open(config, [rolls, box])])
  try {
    const [a, b] = stores
    assert.equal((await a.products()).length, 2)
    const requestId = randomUUID()
    const body = draft()
    const receipts = await Promise.all(
      stores.map((store) => store.createOrder(body, 'Website', requestId)),
    )
    assert.deepEqual(receipts[0], receipts[1])
    assert.deepEqual(await b.orders(), [receipts[0]])

    const writes = await Promise.allSettled([
      a.updateOrder({ ...receipts[0], status: 'Confirmed' }),
      b.updateOrder({ ...receipts[1], status: 'Cancelled' }),
    ])
    const winner = writes.find((write) => write.status === 'fulfilled')
    const conflict = writes.find((write) => write.status === 'rejected')
    assert.equal(conflict?.reason.status, 409)
    assert.deepEqual(await a.orders(), [winner.value])
    assert.equal(winner.value.version, 2)
  } finally {
    for (const store of stores) store.close()
  }
})

test('failed seeding rolls back schema and rows, and an intentionally empty catalog stays empty', async (t) => {
  const config = await temporary(t)
  await assert.rejects(Store.open(config, [rolls, rolls]), /unique constraint/i)
  const first = await Store.open(config, [box])
  try {
    assert.deepEqual(
      (await first.products()).map((product) => product.id),
      [box.id],
    )
    await first.db.execute('DELETE FROM products')
  } finally {
    first.close()
  }
  const reopened = await Store.open(config, [rolls, box])
  try {
    assert.deepEqual(await reopened.products(true), [])
  } finally {
    reopened.close()
  }
})

test('a burst of independent phone and website orders survives a failed concurrent checkout', async (t) => {
  const store = await fresh(t)
  const body = draft()
  const attempts = Array.from({ length: 32 }, (_, i) =>
    store.createOrder(
      i === 4 ? { ...body, items: [{ ...line, price: 0.1 }] } : body,
      i % 2 ? 'Website' : 'Phone',
      randomUUID(),
    ),
  )
  const results = await Promise.allSettled(attempts)
  const errors = results.filter((result) => result.status === 'rejected')
  assert.deepEqual(
    errors.map((error) => error.reason.status),
    [409],
  )
  const orders = await store.orders()
  assert.equal(orders.length, 31)
  assert.equal(new Set(orders.map((order) => order.id)).size, 31)
  assert.equal(orders.filter((order) => order.source === 'Website').length, 16)
})
