import { createHash } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { statuses, categories, arCategories, today } from '../src/shared.js'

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

function cleanProduct(p, previous) {
  record(p)
  check(typeof p.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(p.id), 'Invalid product ID.')
  check(categories.includes(p.category), 'Choose a menu category.')
  const { image = '', hidden = false, archived = false, contents = [] } = p
  const oldImages = previous?.images ?? []
  const ids = p.mediaIds === undefined ? oldImages.map((entry) => entry.mediaId) : p.mediaIds
  check(
    Array.isArray(ids) &&
      ids.length <= 10 &&
      ids.every((id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id)) &&
      new Set(ids).size === ids.length,
    'Choose up to ten different photos from the media library.',
  )
  // A client can echo the previous primary URL when editing the product. It is
  // never used to choose a photo. Only a catalog key or a Media ID is authoritative.
  const builtin = typeof image === 'string' && /^i[0-7]$/.test(image)
  check(
    image === '' || builtin || image === oldImages[0]?.media.url,
    'Choose a menu photo from the library.',
  )
  const builtinImage = ids.length
    ? ''
    : builtin
      ? image
      : p.mediaIds === undefined
        ? (previous?.builtinImage ?? '')
        : ''
  check(typeof hidden === 'boolean' && typeof archived === 'boolean', 'Invalid menu visibility.')
  check(Array.isArray(contents) && contents.length <= 100, 'Invalid box contents.')
  if (p.category === 'Party boxes') check(contents.length, 'Add the contents of the party box.')
  else check(!contents.length, 'Only party boxes can contain other items.')
  return {
    id: p.id,
    categoryName: p.category,
    priceCents: priceCents(p.price),
    builtinImage,
    mediaIds: ids,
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

const byPosition = { position: 'asc' }
const contents = { orderBy: byPosition, select: { name: true, ar: true, qty: true } }
const productRelations = {
  contents,
  images: { orderBy: byPosition, include: { media: { select: { id: true, url: true } } } },
}
const orderRelations = { items: { orderBy: byPosition, include: { contents } } }
const toStatus = (value) => (value === 'Out for delivery' ? 'OutForDelivery' : value)
const fromStatus = (value) => (value === 'OutForDelivery' ? 'Out for delivery' : value)

// Freeze text, selling units and recipe components on each ordered line.
// The optional product FK may disappear without changing the historical item ID.
function catalogFields(row) {
  return {
    version: row.version,
    categoryName: row.categoryName,
    name: row.name,
    ar: row.ar,
    unit: row.unit,
    unitAr: row.unitAr,
    description: row.description,
    descriptionAr: row.descriptionAr,
    priceCents: row.priceCents,
    contents: row.contents,
  }
}

function itemView(row, id, image, images) {
  const { categoryName, priceCents, ...fields } = catalogFields(row)
  return {
    ...fields,
    id,
    category: categoryName,
    price: priceCents / 100,
    image,
    images,
    mediaIds: images.map((photo) => photo.id),
    hidden: row.hidden ?? false,
    archived: row.archived ?? false,
  }
}

function productView(row) {
  const images = row.images.map((entry) => entry.media)
  return itemView(row, row.id, images[0]?.url ?? row.builtinImage, images)
}

function deliveryFields(row) {
  return {
    name: row.name,
    phone: row.phone,
    email: row.email,
    area: row.area,
    address: row.address,
    notes: row.notes,
    privateNotes: row.privateNotes,
    source: row.source,
    slot: row.slot,
    collected: row.collected,
  }
}

function orderView(row) {
  return {
    id: 'CH-' + (1000 + row.id),
    version: row.version,
    ...deliveryFields(row),
    date: row.deliveryDate.toISOString().slice(0, 10),
    time: '',
    status: fromStatus(row.status),
    items: row.items.map((line) => ({
      ...itemView(
        line,
        line.catalogId,
        line.image,
        line.mediaId ? [{ id: line.mediaId, url: line.image }] : [],
      ),
      qty: line.qty,
      comment: line.comment,
    })),
    total: Number(row.totalCents) / 100,
    createdAt: row.createdAt.toISOString(),
  }
}

async function seed(tx, products) {
  // The unique marker and the entire catalog commit together. A later startup
  // cannot repopulate a menu deliberately cleared by the owner.
  const { count } = await tx.catalogSeed.createMany({ data: [{ id: 1 }], skipDuplicates: true })
  if (!count) return
  await tx.category.createMany({
    data: categories.map((name, position) => ({ name, ar: arCategories[position], position })),
  })
  if (!products.length) return
  const menu = products.map((product) => cleanProduct(product))
  check(
    menu.every((p) => !p.mediaIds.length),
    'Seed products must use built-in photos.',
  )
  await tx.product.createMany({ data: menu.map(({ contents, mediaIds, ...fields }) => fields) })
  const pieces = menu.flatMap((product) =>
    product.contents.map((piece, position) => ({ ...piece, position, productId: product.id })),
  )
  if (pieces.length) await tx.boxContent.createMany({ data: pieces })
}

function ensureVersion(row, input, label) {
  check(row, label + ' not found.', 404)
  check(
    row.version === input.version,
    'This ' + label.toLowerCase() + ' changed. Refresh and try again.',
    409,
  )
}

// PostgreSQL may abort a concurrent write. Retry the whole transaction against
// a fresh snapshot so the normal version checks decide which edits survive.
async function write(db, work) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(work, { isolationLevel: 'RepeatableRead' })
    } catch (error) {
      if (error.code === 'P2034' && attempt < 3) continue
      if (['P2034', 'P2002', 'P2003', 'P2025'].includes(error.code)) {
        check(false, 'The record changed. Refresh and try again.', 409)
      }
      throw error
    }
  }
}

async function customerFor(tx, draft) {
  const { name, phone, email } = draft
  // Use the same local Lebanon convention as the owner's WhatsApp button.
  const digits = phone.replace(/\D/g, '')
  const number =
    phone.startsWith('+') || digits.startsWith('00')
      ? digits.replace(/^00/, '')
      : digits.length <= 8
        ? '961' + digits.replace(/^0/, '')
        : digits
  const phoneKey = number.replace(/^9610/, '961')
  const prior = await tx.customer.findUnique({ where: { phoneKey } })
  if (prior && prior.name === name && prior.phone === phone && prior.email === email) return prior.id
  const profile = { name, phone, email }
  const customer = await tx.customer.upsert({
    where: { phoneKey },
    create: { phoneKey, ...profile },
    update: profile,
    select: { id: true },
  })
  return customer.id
}

async function snapshot(tx, draft, previous) {
  const prior = new Map(previous?.items.map((item) => [item.catalogId, item]))
  const ids = draft.items.map((line) => line.id).filter((id) => !prior.has(id))
  const catalog = ids.length
    ? await tx.product.findMany({
        where: { id: { in: ids }, hidden: false, archived: false },
        include: productRelations,
      })
    : []
  const lookup = new Map(catalog.map((p) => [p.id, p]))
  let cents = 0
  const items = draft.items.map((line, position) => {
    const existing = prior.get(line.id)
    const product = existing ?? lookup.get(line.id)
    check(product, 'An item is no longer available. Review the menu.', 409)
    check(
      product.priceCents === priceCents(line.price),
      'The price of ' + product.name + ' changed. Review the order.',
      409,
    )
    const primary = product.images?.[0]?.media
    cents += product.priceCents * line.qty
    return {
      ...catalogFields(product),
      catalogId: line.id,
      productId: existing ? existing.productId : product.id,
      mediaId: existing ? existing.mediaId : (primary?.id ?? null),
      image: existing ? existing.image : (primary?.url ?? product.builtinImage),
      position,
      qty: line.qty,
      comment: line.comment,
    }
  })
  check(Number.isSafeInteger(cents), 'Order total is too large.')
  return { items, totalCents: BigInt(cents) }
}

async function insertItems(tx, orderId, items) {
  const created = await tx.orderItem.createManyAndReturn({
    data: items.map(({ contents, ...fields }) => ({ ...fields, orderId })),
    select: { id: true, position: true },
  })
  const pieces = created.flatMap(({ id, position }) =>
    items[position].contents.map((piece, index) => ({
      ...piece,
      orderItemId: id,
      position: index,
    })),
  )
  if (pieces.length) await tx.orderItemContent.createMany({ data: pieces })
}

async function orderData(tx, draft, totalCents, previous) {
  // A status or payment change to an older order must not overwrite the
  // latest customer profile. Only edited contact fields can update it.
  const sameContact = previous && ['name', 'phone', 'email'].every((key) => previous[key] === draft[key])
  return {
    ...deliveryFields(draft),
    deliveryDate: new Date(draft.date + 'T00:00:00Z'),
    status: toStatus(draft.status),
    totalCents,
    customerId: sameContact ? previous.customerId : await customerFor(tx, draft),
  }
}

async function receipt(db, requestId, fingerprint) {
  const existing = await db.order.findUnique({ where: { requestId }, include: orderRelations })
  if (!existing) return null
  check(existing.fingerprint === fingerprint, 'This request ID was used for another order.', 409)
  return existing.receipt ?? orderView(existing)
}

export class Store {
  constructor(db) {
    this.db = db
  }

  static async open({ url }, seedProducts = []) {
    const connection = new URL(url)
    if (connection.hostname.endsWith('.neon.tech')) connection.searchParams.set('sslmode', 'verify-full')
    const schema = connection.searchParams.get('schema') || 'public'
    const adapter = new PrismaPg({ connectionString: connection.href, max: 4 }, { schema })
    const db = new PrismaClient({ adapter, transactionOptions: { maxWait: 10000, timeout: 15000 } })
    try {
      if (!(await db.catalogSeed.findUnique({ where: { id: 1 } }))) {
        await db.$transaction((tx) => seed(tx, seedProducts))
      }
      return new Store(db)
    } catch (error) {
      await db.$disconnect()
      throw error
    }
  }

  async close() {
    await this.db.$disconnect()
  }

  async products(includeHidden = false) {
    const rows = await this.db.product.findMany({
      where: includeHidden ? {} : { hidden: false, archived: false },
      include: productRelations,
      orderBy: byPosition,
    })
    return rows.map(productView)
  }

  async saveProduct(product) {
    record(product)
    const id = text(product.id, 'a product ID', 80, true)
    return write(this.db, async (tx) => {
      const previous = await tx.product.findUnique({ where: { id }, include: productRelations })
      if (previous) ensureVersion(previous, product, 'Product')
      else {
        check(product.version === undefined, 'Product not found.', 404)
        check(id.startsWith('product-') && uuid.test(id.slice(8)), 'Invalid new product ID.')
      }
      const { mediaIds, contents, ...fields } = cleanProduct(product, previous)
      if (mediaIds.length) {
        // Take row locks until image links commit, so a simultaneous media
        // deletion cannot slip between validation and attachment.
        const locked = await tx.media.updateMany({
          where: { id: { in: mediaIds }, deleting: false },
          data: { deleting: false },
        })
        check(locked.count === mediaIds.length, 'A photo is no longer available. Choose another.', 409)
      }
      if (previous) {
        const changed = await tx.product.updateMany({
          where: { id, version: previous.version },
          data: { ...fields, version: { increment: 1 } },
        })
        check(changed.count === 1, 'The product changed. Refresh and try again.', 409)
        await tx.productImage.deleteMany({ where: { productId: id } })
        await tx.boxContent.deleteMany({ where: { productId: id } })
      } else await tx.product.create({ data: fields })
      if (mediaIds.length)
        await tx.productImage.createMany({
          data: mediaIds.map((mediaId, position) => ({ productId: id, mediaId, position })),
        })
      if (contents.length)
        await tx.boxContent.createMany({
          data: contents.map((piece, position) => ({ ...piece, position, productId: id })),
        })
      return productView(
        await tx.product.findUniqueOrThrow({ where: { id }, include: productRelations }),
      )
    })
  }

  async deleteProduct(product) {
    record(product)
    const id = text(product.id, 'a product ID', 80, true)
    return write(this.db, async (tx) => {
      const previous = await tx.product.findUnique({ where: { id } })
      ensureVersion(previous, product, 'Product')
      check(previous.archived, 'Archive the product before deleting it.', 409)
      const result = await tx.product.deleteMany({
        where: { id, version: previous.version, archived: true },
      })
      check(result.count === 1, 'The product changed. Refresh and try again.', 409)
      return { id }
    })
  }

  async orders() {
    const rows = await this.db.order.findMany({ orderBy: { id: 'desc' }, include: orderRelations })
    return rows.map(orderView)
  }

  async createOrder(body, source, requestId) {
    check(typeof requestId === 'string' && uuid.test(requestId), 'Invalid order request ID.')
    const draft = cleanOrder(body, source)
    const fingerprint = createHash('sha256').update(JSON.stringify(draft)).digest('hex')
    try {
      return await write(this.db, async (tx) => {
        const prior = await receipt(tx, requestId, fingerprint)
        if (prior) return prior
        check(draft.date >= today(), 'Choose today or a future delivery date.')
        const { items, totalCents } = await snapshot(tx, draft)
        const data = await orderData(tx, draft, totalCents)
        const created = await tx.order.create({
          data: {
            ...data,
            requestId,
            fingerprint,
            history: { create: { status: data.status } },
          },
        })
        await insertItems(tx, created.id, items)
        return orderView({ ...created, items })
      })
    } catch (error) {
      // Two identical checkouts can race the unique request ID. Re-read only
      // the immutable customer receipt, never the current owner's private notes.
      if (error.status === 409) {
        const prior = await write(this.db, (tx) => receipt(tx, requestId, fingerprint))
        if (prior) return prior
      }
      throw error
    }
  }

  async updateOrder(order) {
    record(order)
    check(typeof order.id === 'string' && /^CH-[1-9]\d{3,14}$/.test(order.id), 'Invalid order ID.')
    const id = Number(order.id.slice(3)) - 1000
    check(id >= 1 && id <= 2147483647, 'Order not found.', 404)
    return write(this.db, async (tx) => {
      const row = await tx.order.findUnique({ where: { id }, include: orderRelations })
      ensureVersion(row, order, 'Order')
      const previous = orderView(row)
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
      if (draft.date !== previous.date || draft.slot !== previous.slot) {
        check(draft.date >= today(), 'Choose today or a future delivery date.')
      }
      const { items, totalCents } = await snapshot(tx, draft, row)
      const data = await orderData(tx, draft, totalCents, row)
      const updated = await tx.order.update({
        where: { id, version: row.version },
        data: {
          ...data,
          version: { increment: 1 },
          ...(row.receipt ? {} : { receipt: previous }),
        },
      })
      const changed =
        items.length !== row.items.length ||
        items.some((line, index) => {
          const prior = row.items[index]
          return (
            line.catalogId !== prior.catalogId ||
            line.qty !== prior.qty ||
            line.comment !== prior.comment
          )
        })
      if (changed) {
        await tx.orderItem.deleteMany({ where: { orderId: id } })
        await insertItems(tx, id, items)
      }
      if (row.status !== data.status)
        await tx.orderStatusHistory.create({ data: { orderId: id, status: data.status } })
      return orderView({ ...updated, items })
    })
  }
}
