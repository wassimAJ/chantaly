import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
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

function fresh(t) {
  const store = new Store(':memory:', [rolls, box])
  t.after(() => store.close())
  return store
}

test('seeds once, persists across restarts and detects concurrent edits', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'chantaly-test-'))
  const file = join(directory, 'orders.sqlite')
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const first = new Store(file, [rolls])
  const second = new Store(file, [box])
  const requestId = randomUUID()
  const body = draft()
  let updated, product
  try {
    assert.deepEqual(first.orders(), [])
    const [initial] = second.products()
    assert.equal(initial.name, rolls.name)
    const placed = first.createOrder(body, 'Website', requestId)
    assert.deepEqual(second.createOrder(body, 'Website', requestId), placed)
    updated = second.updateOrder({ ...placed, status: 'Confirmed', privateNotes: 'Fragile' })
    assert.throws(() => first.updateOrder({ ...placed, status: 'Cancelled' }), { status: 409 })
    product = first.saveProduct({ ...initial, price: 9, hidden: true })
    assert.throws(() => second.saveProduct(initial), { status: 409 })
    assert.deepEqual(second.products(), [])
  } finally {
    second.close()
    first.close()
  }
  const reopened = new Store(file, [rolls, box])
  try {
    assert.deepEqual(reopened.orders(), [updated])
    assert.deepEqual(reopened.products(true), [product])
    assert.equal(reopened.createOrder(body, 'Website', requestId).id, updated.id)
  } finally {
    reopened.close()
  }
})

test('website checkout normalizes contact details and trusts only catalog prices, descriptions and contents', (t) => {
  const store = fresh(t)
  const created = store.createOrder(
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

test('phone orders share the order book and start as confirmed or pending', (t) => {
  const store = fresh(t)
  const web = store.createOrder(draft(), 'Website', randomUUID())
  const call = store.createOrder(
    { ...draft(), collected: true, privateNotes: 'Call back' },
    'Phone',
    randomUUID(),
  )
  const pending = store.createOrder({ ...draft(), status: 'New' }, 'Phone', randomUUID())
  assert.equal(call.source, 'Phone')
  assert.equal(call.privateNotes, 'Call back')
  assert.equal(call.status, 'Confirmed')
  assert.equal(call.collected, false)
  assert.equal(pending.status, 'New')
  assert.deepEqual(store.orders(), [pending, call, web])
  assert.throws(() => store.createOrder({ ...draft(), status: 'Delivered' }, 'Phone', randomUUID()), {
    status: 400,
  })
})

test('retries return the original receipt, never disclosing private edits or duplicating an order', (t) => {
  const store = fresh(t)
  const request = randomUUID()
  const body = draft()
  const initial = store.createOrder(body, 'Website', request)
  const edited = store.updateOrder({
    ...initial,
    source: 'Phone',
    address: 'New address',
    privateNotes: 'Private',
  })
  assert.equal(edited.source, 'Website')
  store.updateOrder({ ...edited, status: 'Preparing' })
  store.saveProduct({ ...store.products()[0], archived: true })
  assert.deepEqual(store.createOrder(body, 'Website', request), initial)
  assert.throws(() => store.createOrder({ ...body, slot: 2 }, 'Website', request), { status: 409 })
  assert.throws(() => store.createOrder(body, 'Phone', request), { status: 409 })
  assert.equal(store.orders().length, 1)
})

test('rejects malformed or outdated checkouts without partial writes', (t) => {
  const store = fresh(t)
  const request = randomUUID()
  const body = draft()
  assert.throws(() => store.createOrder(body, 'Website', 'not-a-uuid'), { status: 400 })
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
    assert.throws(() => store.createOrder({ ...body, ...patch }, 'Website', request), { status: 400 })
  }
  for (const items of [[{ ...line, price: 0.01 }], [line, { ...line, id: 'missing' }]]) {
    assert.throws(() => store.createOrder({ ...body, items }, 'Website', request), { status: 409 })
  }
  assert.deepEqual(store.orders(), [])
  assert.equal(store.createOrder(body, 'Website', request).id, 'CH-1001')
})

test('new catalog items support translations, uploads, hiding, archiving and restoring', (t) => {
  const store = fresh(t)
  const product = {
    ...rolls,
    id: 'product-' + randomUUID(),
    image: '/uploads/' + 'a'.repeat(64) + '.webp',
  }
  const created = store.saveProduct(product)
  assert.equal(created.ar, product.ar)
  assert.equal(created.image, product.image)
  assert.equal(store.products().length, 3)
  const hidden = store.saveProduct({ ...created, hidden: true })
  assert.equal(store.products().length, 2)
  const order = { ...draft(), items: [{ ...line, id: created.id }] }
  assert.throws(() => store.createOrder(order, 'Website', randomUUID()), { status: 409 })
  const archived = store.saveProduct({ ...hidden, hidden: false, archived: true })
  assert.equal(store.products().length, 2)
  assert.equal(store.products(true).length, 3)
  assert.throws(() => store.createOrder(order, 'Phone', randomUUID()), { status: 409 })
  store.saveProduct({ ...archived, archived: false })
  assert.equal(store.products().length, 3)
  assert.equal(store.createOrder(order, 'Website', randomUUID()).items[0].id, created.id)
})

test('checks price precision, categories, photo references, box contents and product versions', (t) => {
  const store = fresh(t)
  const [product, bundle] = store.products()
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
    assert.throws(() => store.saveProduct({ ...product, ...patch }), { status: 400 })
  }
  assert.throws(() => store.saveProduct({ ...bundle, contents: [] }), { status: 400 })
  assert.throws(() => store.saveProduct({ ...bundle, contents: [{ name: rolls.name, qty: -1 }] }), {
    status: 400,
  })
  assert.throws(() => store.saveProduct({ ...product, version: undefined }), { status: 409 })
  assert.deepEqual(store.products(), [product, bundle])
})

test('rescheduling preserves original order lines and prices when the menu changes', (t) => {
  const store = fresh(t)
  const old = store.createOrder(
    { ...draft(), items: [{ id: box.id, qty: 1, price: box.price }] },
    'Website',
    randomUUID(),
  )
  store.saveProduct({
    ...store.products()[1],
    price: 20,
    archived: true,
    contents: [{ name: 'Changed', qty: 5 }],
  })
  const updated = store.updateOrder({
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
  assert.throws(() => store.updateOrder({ ...updated, date: plus(today(), -1) }), { status: 400 })
  assert.throws(() => store.updateOrder({ ...updated, items: [{ ...old.items[0], price: 20 }] }), {
    status: 409,
  })
  assert.deepEqual(store.orders(), [updated])
})

test('after Beirut midnight, existing orders can still be fulfilled but past windows cannot be newly requested', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2030, 0, 1, 21, 59) })
  const store = fresh(t)
  assert.equal(today(), '2030-01-01')
  const original = store.createOrder(draft(), 'Phone', randomUUID())
  t.mock.timers.tick(120000)
  assert.equal(today(), '2030-01-02')
  assert.throws(() => store.updateOrder({ ...original, slot: 2 }), { status: 400 })
  assert.equal(store.updateOrder({ ...original, status: 'Delivered' }).status, 'Delivered')
})

test('locks cancelled orders and allows only collection updates after delivery', (t) => {
  const store = fresh(t)
  const a = store.createOrder(draft(), 'Website', randomUUID())
  const b = store.createOrder(draft(), 'Phone', randomUUID())
  const cancelled = store.updateOrder({ ...a, status: 'Cancelled' })
  assert.throws(() => store.updateOrder({ ...cancelled, status: 'New' }), { status: 409 })
  const delivered = store.updateOrder({ ...b, status: 'Delivered' })
  assert.equal(delivered.collected, false)
  assert.throws(() => store.updateOrder({ ...delivered, address: 'Elsewhere' }), { status: 409 })
  assert.throws(() => store.updateOrder({ ...delivered, status: 'Preparing' }), { status: 409 })
  const paid = store.updateOrder({ ...delivered, collected: true })
  assert.deepEqual(store.orders(), [paid, cancelled])
})
