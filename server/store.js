import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { createClient } from '@libsql/client'
import { statuses, categories, today } from '../src/shared.js'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function check(valid, message, status = 400) {
  if (!valid) throw Object.assign(new Error(message), { status })
}

function record(value) {
  check(value && typeof value === 'object' && !Array.isArray(value), 'Expected an object.')
}

function text(value = '', label, max, required = false) {
  check(
    typeof value === 'string' && value.length <= max && !value.includes('\0'),
    'Invalid ' + label + '. Use up to ' + max + ' characters.',
  )
  const trimmed = value.trim()
  if (required) check(trimmed, 'Please enter ' + label + '.')
  return trimmed
}

function quantity(value) {
  check(
    Number.isInteger(value) && value >= 1 && value <= 9999,
    'Quantity must be a whole number from 1 to 9999.',
  )
  return value
}

function priceCents(value) {
  check(
    typeof value === 'number' &&
      value >= 0.01 &&
      value <= 99999 &&
      Math.round(value * 100) / 100 === value,
    'Enter a valid USD price with at most two decimal places.',
  )
  return Math.round(value * 100)
}

function cleanProduct(p, version) {
  record(p)
  check(typeof p.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(p.id), 'Invalid product ID.')
  check(categories.includes(p.category), 'Choose a menu category.')
  priceCents(p.price)
  const { image = '', hidden = false, archived = false, contents = [] } = p
  check(
    typeof image === 'string' && /^(?:i[0-7]|\/uploads\/[a-f0-9]{64}\.webp)?$/.test(image),
    'Choose a menu photo or upload a new one.',
  )
  check(typeof hidden === 'boolean' && typeof archived === 'boolean', 'Invalid menu visibility.')
  check(Array.isArray(contents) && contents.length <= 100, 'Invalid box contents.')
  if (p.category === 'Party boxes') check(contents.length, 'Add the contents of the party box.')
  else check(!contents.length, 'Only party boxes can contain other items.')
  return {
    id: p.id,
    version,
    category: p.category,
    price: p.price,
    image,
    hidden,
    archived,
    name: text(p.name, 'a product name', 80, true),
    ar: text(p.ar, 'Arabic name', 80),
    unit: text(p.unit, 'a selling unit', 40, true),
    unitAr: text(p.unitAr, 'Arabic unit', 40),
    description: text(p.description, 'description', 650),
    descriptionAr: text(p.descriptionAr, 'Arabic description', 650),
    contents: contents.map((item) => {
      record(item)
      return {
        name: text(item.name, 'an item name', 80, true),
        ar: text(item.ar, 'Arabic item name', 80),
        qty: quantity(item.qty),
      }
    }),
  }
}

function cleanOrder(input, source, previous) {
  record(input)
  check(source === 'Website' || source === 'Phone', 'Invalid order source.')
  const staff = Boolean(previous) || source === 'Phone'
  const status = previous ? input.status : staff ? (input.status ?? 'Confirmed') : 'New'
  check((previous ? statuses : ['Confirmed', 'New']).includes(status), 'Invalid order status.')
  const collected = previous ? input.collected : false
  check(typeof collected === 'boolean', 'Invalid payment status.')

  const phone = text(input.phone, 'a phone number', 30, true).replace(/[٠-٩۰-۹]/g, (digit) =>
    String(digit.charCodeAt(0) & 15),
  )
  check(
    /^\+?[\d ()-]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g, '')),
    'Enter a phone number with 7 to 15 digits.',
  )
  const email = text(input.email, 'email', 254).replace(/@.*/, (domain) => domain.toLowerCase())
  check(
    !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    'Enter a valid email address or leave it blank.',
  )

  const { date, slot } = input
  const stamp = typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) ? Date.parse(date) : NaN
  check(
    Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === date,
    'Choose a valid delivery date.',
  )
  check([0, 1, 2].includes(slot), 'Choose a delivery window.')

  check(
    Array.isArray(input.items) && input.items.length && input.items.length <= 100,
    'Choose between 1 and 100 menu items.',
  )
  const seen = new Set()
  const items = input.items.map((line) => {
    record(line)
    const id = text(line.id, 'a product ID', 80, true)
    check(!seen.has(id), 'Combine duplicate items by changing the quantity.')
    seen.add(id)
    priceCents(line.price)
    return {
      id,
      qty: quantity(line.qty),
      comment: text(line.comment, 'special request', 300),
      price: line.price,
    }
  })
  return {
    source,
    status,
    collected,
    date,
    slot,
    time: '',
    items,
    name: text(input.name, 'a name', 120, true),
    phone,
    email,
    area: text(input.area, 'area', 120),
    address: text(input.address, 'a delivery address', 300, true),
    notes: text(input.notes, 'delivery instructions', 500),
    privateNotes: staff ? text(input.privateNotes, 'kitchen notes', 500) : '',
  }
}

function unpack(row) {
  return { ...JSON.parse(row.data), id: 'CH-' + (1000 + row.number), version: row.version }
}

const schema = [
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL CHECK(json_valid(data))
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS orders (
    number INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id TEXT NOT NULL UNIQUE,
    fingerprint TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    data TEXT NOT NULL CHECK(json_valid(data)),
    receipt TEXT
  ) STRICT`,
]
const tableQuery = "SELECT name FROM sqlite_schema WHERE type='table' AND name IN ('products','orders')"

// Local libSQL borrows separate SQLite connections. Avoid a blocking BEGIN on
// the event loop while another transaction still needs that same loop to commit.
// Other processes coordinate via SQLite's write lock and the client busy timeout.
const localWrites = new Map()
async function serialize(file, work) {
  const previous = localWrites.get(file) ?? Promise.resolve()
  const current = previous.then(work, work)
  localWrites.set(file, current)
  try {
    return await current
  } finally {
    if (localWrites.get(file) === current) localWrites.delete(file)
  }
}

// Only retry SQLite lock contention. An ambiguous network failure must not replay a write.
async function onBusy(action) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await action()
    } catch (error) {
      if (!['SQLITE_BUSY', 'SQLITE_LOCKED'].includes(error.code) || attempt >= 7) throw error
      await delay(10 * 2 ** attempt)
    }
  }
}

export class Store {
  #file
  constructor(db, file) {
    this.#file = file
    this.db = db
  }

  static async open({ url, authToken }, seedProducts = []) {
    const file = url.startsWith('file:') ? new URL(url).href : null
    const store = new Store(createClient({ url, authToken, timeout: 5000 }), file)
    try {
      if (file) {
        await serialize(file, () => store.db.execute('PRAGMA journal_mode = WAL'))
      }
      // Avoid acquiring a remote write lock on every cold start. Recheck under
      // the write lock so two processes cannot both seed a fresh database.
      const { rows } = await store.db.execute(tableQuery)
      if (rows.length < 2) {
        await store.#write(async (tx) => {
          const current = await tx.execute(tableQuery)
          const statements = [...schema]
          if (!current.rows.some((row) => row.name === 'products')) {
            for (const product of seedProducts) {
              const saved = cleanProduct(product, 1)
              statements.push({
                sql: 'INSERT INTO products (id, data) VALUES (?, ?)',
                args: [saved.id, JSON.stringify(saved)],
              })
            }
          }
          await tx.batch(statements)
        })
      }
      return store
    } catch (error) {
      store.close()
      throw error
    }
  }

  close() {
    this.db.close()
  }

  // Keep version checks, menu snapshots and writes on one libSQL transaction.
  async #write(action) {
    const run = async () => {
      const tx = await this.db.transaction('write')
      try {
        const result = await action(tx)
        await tx.commit()
        return result
      } finally {
        if (!tx.closed) await tx.rollback()
      }
    }
    return this.#file ? serialize(this.#file, run) : onBusy(run)
  }

  async products(includeHidden = false) {
    const { rows } = await this.db.execute('SELECT data FROM products ORDER BY rowid')
    return rows
      .map((row) => JSON.parse(row.data))
      .filter((p) => includeHidden || (!p.hidden && !p.archived))
  }

  async saveProduct(product) {
    record(product)
    const id = text(product.id, 'a product ID', 80, true)
    return this.#write(async (tx) => {
      const { rows } = await tx.execute({ sql: 'SELECT data FROM products WHERE id = ?', args: [id] })
      const previous = rows.length ? JSON.parse(rows[0].data) : null
      if (previous) {
        check(
          previous.version === product.version,
          'This product changed. Refresh the menu and try again.',
          409,
        )
      } else {
        check(product.version === undefined, 'Product not found.', 404)
        check(id.startsWith('product-') && uuid.test(id.slice(8)), 'Invalid new product ID.')
      }
      const saved = cleanProduct(product, previous ? previous.version + 1 : 1)
      await tx.execute({
        sql: 'INSERT INTO products (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
        args: [saved.id, JSON.stringify(saved)],
      })
      return saved
    })
  }

  async orders() {
    const { rows } = await this.db.execute(
      'SELECT number, version, data FROM orders ORDER BY number DESC',
    )
    return rows.map(unpack)
  }

  // Retain the agreed selling unit, box contents and price even when the menu changes.
  // Fetch newly added items in a single round trip and keep the caller's line order.
  async #snapshot(tx, draft, previous) {
    if (draft.date !== previous?.date || draft.slot !== previous?.slot) {
      check(draft.date >= today(), 'Choose today or a future delivery date.')
    }
    const products = new Map(previous?.items.map((item) => [item.id, item]))
    const ids = draft.items.map((item) => item.id).filter((id) => !products.has(id))
    if (ids.length) {
      const { rows } = await tx.execute({
        sql: `SELECT id, data FROM products WHERE id IN (${ids.map(() => '?').join(', ')})`,
        args: ids,
      })
      for (const row of rows) products.set(row.id, JSON.parse(row.data))
    }
    let cents = 0
    const items = draft.items.map((line) => {
      const product = products.get(line.id)
      check(
        product && !product.archived && !product.hidden,
        'An item is no longer available. Review the menu.',
        409,
      )
      check(
        product.price === line.price,
        'The price of ' + product.name + ' changed. Review the order.',
        409,
      )
      cents += priceCents(product.price) * line.qty
      return { ...product, qty: line.qty, comment: line.comment }
    })
    check(Number.isSafeInteger(cents), 'Order total is too large.')
    return {
      ...draft,
      items,
      total: cents / 100,
      createdAt: previous?.createdAt ?? new Date().toISOString(),
    }
  }

  async createOrder(body, source, requestId) {
    check(typeof requestId === 'string' && uuid.test(requestId), 'Invalid order request ID.')
    const draft = cleanOrder(body, source)
    const fingerprint = createHash('sha256').update(JSON.stringify(draft)).digest('hex')
    return this.#write(async (tx) => {
      // Replaying a successful checkout must work after a price change or delivery,
      // without exposing any subsequent owner edits or private kitchen notes.
      const { rows } = await tx.execute({
        sql: 'SELECT number, fingerprint, coalesce(receipt, data) AS data FROM orders WHERE request_id = ?',
        args: [requestId],
      })
      const prior = rows[0]
      if (prior) {
        check(prior.fingerprint === fingerprint, 'This request ID was used for another order.', 409)
        return unpack({ number: prior.number, data: prior.data, version: 1 })
      }
      const data = JSON.stringify(await this.#snapshot(tx, draft))
      const result = await tx.execute({
        sql: 'INSERT INTO orders (request_id, fingerprint, data) VALUES (?, ?, ?) RETURNING number',
        args: [requestId, fingerprint, data],
      })
      return unpack({ data, version: 1, number: result.rows[0].number })
    })
  }

  async updateOrder(order) {
    record(order)
    check(typeof order.id === 'string' && /^CH-[1-9]\d{3,14}$/.test(order.id), 'Invalid order ID.')
    const number = Number(order.id.slice(3)) - 1000
    return this.#write(async (tx) => {
      const { rows } = await tx.execute({
        sql: 'SELECT number, version, data FROM orders WHERE number = ?',
        args: [number],
      })
      const row = rows[0]
      check(row, 'Order not found.', 404)
      const previous = unpack(row)
      check(
        previous.version === order.version,
        'This order changed. Refresh the order and try again.',
        409,
      )
      check(previous.status !== 'Cancelled', 'Cancelled orders cannot be edited.', 409)
      const draft = cleanOrder(order, previous.source, previous)
      if (previous.status === 'Delivered') {
        const original = cleanOrder(previous, previous.source, previous)
        check(
          JSON.stringify({ ...draft, collected: original.collected }) === JSON.stringify(original),
          'Only payment collection can change on a delivered order.',
          409,
        )
      }
      const data = JSON.stringify(await this.#snapshot(tx, draft, previous))
      await tx.execute({
        sql: 'UPDATE orders SET version=version+1, receipt=coalesce(receipt,data), data=? WHERE number=?',
        args: [data, number],
      })
      return unpack({ number, version: row.version + 1, data })
    })
  }
}
