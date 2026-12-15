import React, { useState, useRef } from 'react'
import {
  ChefHat,
  ShoppingBag,
  CookingPot,
  UtensilsCrossed,
  MessageCircle,
  CalendarDays,
  Mail,
  Store,
  LogOut,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
  ArrowUpRight,
  Plus,
  Search,
  SlidersHorizontal,
  Phone,
  Globe2,
  MapPin,
  Clock3,
  Check,
  Pencil,
  X,
  Archive,
  ArchiveRestore,
  Upload,
  Images,
  Package,
  ArrowRight,
  CircleCheckBig,
  EyeOff,
  Trash2,
} from 'lucide-react'
import { today, plus, pretty, money, windows, statuses, photo, categories } from './shared'
import { Drawer } from './Drawer'
import { MediaLibrary, ConfirmRemoval } from './Media'
import { ProductPhotos, useProductGallery } from './MediaProduct'

const pages = [
  ['Orders', ShoppingBag],
  ['Kitchen', CookingPot],
  ['Menu', UtensilsCrossed],
  ['Media', Images],
  ['Contact', MessageCircle],
]
const countLabel = (n) => n + (n === 1 ? ' order' : ' orders')
// Keep current work above historical orders, even when the list spans multiple years.
const orderByTime = (day) => (a, b) => {
  if (a.date !== b.date) {
    const aPast = a.date < day,
      bPast = b.date < day
    if (aPast !== bPast) return aPast ? 1 : -1
    return aPast ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
  }
  return a.slot - b.slot || (a.time || '').localeCompare(b.time || '') || b.id.localeCompare(a.id)
}
const dated = (date) =>
  pretty(date) + (date.slice(0, 4) !== today().slice(0, 4) ? ', ' + date.slice(0, 4) : '')
const dayName = (date, day, tomorrow) =>
  (date === day ? 'Today · ' : date === tomorrow ? 'Tomorrow · ' : '') + dated(date)
function timeLabel(o) {
  if (!o.time) return ''
  const [h, m] = o.time.split(':')
  return (h % 12 || 12) + ':' + m + ' ' + (+h > 11 ? 'PM' : 'AM')
}
// The ref blocks double-clicks even before React commits disabled controls.
function useAction(action) {
  const active = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const run = async (...args) => {
    if (active.current) return false
    active.current = true
    setBusy(true)
    setFailed(false)
    try {
      return await action(...args)
    } catch {
      setFailed(true)
      return false
    } finally {
      active.current = false
      setBusy(false)
    }
  }
  return { run, busy, failed }
}
function ActionError({ failed }) {
  return failed ? (
    <p className="owner-error" role="alert">
      The request failed. Check your connection and try again.
    </p>
  ) : null
}
function ContactCustomer({ phone }) {
  const digits = phone.replace(/[^0-9]/g, '')
  const international = phone.trim().startsWith('+') || digits.startsWith('00')
  const number = international
    ? digits.replace(/^00/, '')
    : digits.length <= 8
      ? '961' + digits.replace(/^0/, '')
      : digits
  const wa = number.replace(/^9610/, '961')
  return (
    <div className="owner-customer">
      <a
        href={'tel:' + (international ? '+' : '') + (international ? number : digits)}
        aria-label={'Call ' + phone}
      >
        <Phone />
        <bdi>{phone}</bdi>
      </a>
      <a
        href={'https://wa.me/' + wa}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={'WhatsApp +' + wa}
      >
        <MessageCircle />
        WhatsApp
        <ArrowUpRight />
      </a>
    </div>
  )
}
function Status({ status }) {
  return <span className={'owner-status owner-s' + statuses.indexOf(status)}>{status}</span>
}
function Source({ source }) {
  const Icon = source === 'Phone' ? Phone : Globe2
  return (
    <span className="owner-source">
      <Icon size={14} />
      {source}
    </span>
  )
}
function Empty({ children, icon: Icon = ShoppingBag }) {
  return (
    <div className="owner-empty">
      <Icon size={30} strokeWidth={1.55} />
      {children}
    </div>
  )
}
function TabList({ labels, value, set }) {
  return (
    <div className="owner-tabs">
      {labels.map((label) => (
        <button key={label} aria-pressed={value === label} onClick={() => set(label)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export default function Owner({
  orders,
  products,
  saveOrder,
  saveProduct,
  media = [],
  uploadMedia,
  deleteMedia,
  deleteProduct,
  onShop,
  onPhone,
  onLogout,
  onRefresh,
}) {
  const [page, setPage] = useState('Orders')
  const mediaInput = useRef(null)
  const [detail, setDetail] = useState(null)
  const [editing, setEditing] = useState(null)
  const pending = orders.filter((o) => o.status === 'New').length
  const sorted = [...orders].sort(orderByTime(today()))
  const refresh = useAction(onRefresh)
  const logout = useAction(onLogout)
  const titles = {
    Orders: 'Orders',
    Kitchen: 'Kitchen prep',
    Menu: 'Menu items',
    Media: 'Media library',
    Contact: 'Contact & ordering',
  }
  function createProduct() {
    setEditing({
      id: 'product-' + crypto.randomUUID(),
      name: '',
      category: categories[0],
      unit: '12 pieces',
      price: '',
      description: '',
      image: '',
      hidden: false,
      archived: false,
      contents: [],
    })
  }
  return (
    <div className="owner">
      <aside className="owner-side">
        <div className="owner-brand">
          <ChefHat size={31} strokeWidth={1.65} />
          Chantaly
        </div>
        <span className="owner-caption">Dashboard</span>
        <nav aria-label="Owner tools">
          {pages.map(([name, Icon]) => (
            <button
              key={name}
              aria-current={page === name ? 'page' : undefined}
              onClick={() => setPage(name)}
            >
              <Icon size={19} />
              {name}
              {name === 'Orders' && pending > 0 && <b>{pending}</b>}
            </button>
          ))}
        </nav>
        <div className="owner-links">
          <button
            disabled={refresh.busy || logout.busy}
            onClick={() => refresh.run()}
            aria-label="Refresh"
            title="Refresh"
          >
            <RefreshCw className={refresh.busy ? 'owner-spin' : undefined} size={17} />
            <span>{refresh.busy ? 'Refreshing…' : 'Refresh'}</span>
          </button>
          <button
            disabled={logout.busy}
            onClick={() => logout.run()}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={17} />
            <span>Sign out</span>
          </button>
          <button onClick={onShop}>
            <Store size={17} />
            View shop
            <ArrowUpRight size={14} />
          </button>
        </div>
      </aside>
      <main className="owner-main">
        <ActionError failed={refresh.failed || logout.failed} />
        <header className="owner-head">
          <div>
            <div className="owner-today">
              <CalendarDays size={15} />
              {pretty(today())} · Beirut
            </div>
            <h1>{titles[page]}</h1>
          </div>
          {page === 'Orders' && (
            <button className="primary" onClick={() => onPhone()}>
              <Plus size={18} />
              New phone order
            </button>
          )}
          {page === 'Menu' && (
            <button className="primary" onClick={createProduct}>
              <Plus size={18} />
              Add product
            </button>
          )}
          {page === 'Media' && (
            <button className="primary" onClick={() => mediaInput.current?.click()}>
              <Upload size={18} />
              Upload photos
            </button>
          )}
        </header>
        {page === 'Media' && (
          <MediaLibrary media={media} upload={uploadMedia} remove={deleteMedia} inputRef={mediaInput} />
        )}
        {page === 'Orders' && <Orders orders={sorted} open={setDetail} />}
        {page === 'Kitchen' && <Kitchen orders={sorted} open={setDetail} />}
        {page === 'Menu' && <Menu products={products} edit={setEditing} save={saveProduct} />}
        {page === 'Contact' && <Contact />}
      </main>
      {detail && (
        <OrderDetails
          order={detail}
          save={saveOrder}
          close={() => setDetail(null)}
          edit={() => {
            setDetail(null)
            onPhone(detail)
          }}
        />
      )}
      {editing && (
        <ProductEdit
          product={editing}
          exists={products.some((p) => p.id === editing.id)}
          save={saveProduct}
          media={media}
          upload={uploadMedia}
          remove={deleteProduct}
          close={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function Orders({ orders, open }) {
  const [tab, setTab] = useState('All orders')
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(false)
  const [status, setStatus] = useState('')
  const [source, setSource] = useState('')
  const [payment, setPayment] = useState('')
  const [date, setDate] = useState('')
  const q = search.toLowerCase().trim().replace(/^#/, '')
  const digits = /^[+0-9 ()-]+$/.test(q) ? q.replace(/[^0-9]/g, '') : ''
  const day = today(),
    tomorrow = plus(day, 1)
  const active = [status, source, payment, date].filter(Boolean).length
  function reset() {
    setSearch('')
    setStatus('')
    setSource('')
    setPayment('')
    setDate('')
    setTab('All orders')
  }
  const rows = orders.filter((o) => {
    if (tab === 'Today' && o.date !== day) return false
    if (tab === 'Upcoming' && (o.date <= day || ['Delivered', 'Cancelled'].includes(o.status)))
      return false
    if (tab === 'Pending' && o.status !== 'New') return false
    if ((date && date !== o.date) || (source && source !== o.source) || (status && status !== o.status))
      return false
    if (
      (payment === 'Due' && (o.collected || o.status === 'Cancelled')) ||
      (payment === 'Collected' && !o.collected)
    )
      return false
    return (
      [o.id, o.name, o.area, o.address, o.phone, o.email]
        .filter(Boolean)
        .some((t) => t.toLowerCase().includes(q)) ||
      (digits.length > 0 && o.phone.replace(/[^0-9]/g, '').includes(digits))
    )
  })
  const groups = new Map()
  for (const o of rows) {
    if (!groups.has(o.date)) groups.set(o.date, [])
    groups.get(o.date).push(o)
  }
  const due = rows
    .filter((o) => !o.collected && o.status !== 'Cancelled')
    .reduce((sum, o) => sum + o.total, 0)
  const collected = rows.filter((o) => o.collected).reduce((sum, o) => sum + o.total, 0)
  return (
    <>
      <TabList
        labels={['All orders', 'Today', 'Upcoming', 'Pending']}
        value={tab}
        set={(v) => {
          setTab(v)
          setDate('')
          setStatus('')
        }}
      />
      <div className="owner-bar">
        <label className="owner-search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search by name, phone or order"
            aria-label="Search orders"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button className="owner-outline" aria-expanded={filters} onClick={() => setFilters(!filters)}>
          <SlidersHorizontal size={16} />
          Filters{active > 0 ? ' (' + active + ')' : ''}
        </button>
      </div>
      {filters && (
        <div className="owner-filters">
          <label className="field">
            Delivery date
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value)
                setTab('All orders')
              }}
            />
          </label>
          {[
            ['Status', statuses, status, setStatus],
            ['Source', ['Website', 'Phone'], source, setSource],
            ['Payment', ['Due', 'Collected'], payment, setPayment],
          ].map(([name, options, v, set]) => (
            <label key={name} className="field">
              {name}
              <select
                value={v}
                onChange={(e) => {
                  set(e.target.value)
                  if (name === 'Status' && tab === 'Pending') setTab('All orders')
                }}
              >
                <option value="">All</option>
                {options.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          ))}
          <button className="owner-link" onClick={reset}>
            Clear all
          </button>
        </div>
      )}
      <div className="owner-summary">
        <b>{countLabel(rows.length)}</b>
        <span>Food · {money(due)} due</span>
        <span>{money(collected)} collected</span>
      </div>
      {orders.length === 0 ? (
        <Empty>
          <b>No orders yet</b>
          <p>Website and phone orders will appear here.</p>
        </Empty>
      ) : rows.length === 0 ? (
        <Empty>
          <b>No matching orders</b>
          <button className="owner-link" onClick={reset}>
            Show all orders
          </button>
        </Empty>
      ) : (
        <div className="owner-table">
          <div className="owner-grid owner-column">
            <span>Order</span>
            <span>Customer</span>
            <span>Delivery</span>
            <span>Source</span>
            <span>Status</span>
            <span>Food</span>
          </div>
          {[...groups].map(([date, list]) => (
            <section key={date} className="owner-group">
              <h2>
                <CalendarDays size={14} />
                {dayName(date, day, tomorrow)}
                <span>{countLabel(list.length)}</span>
              </h2>
              {list.map((o) => (
                <button key={o.id} className="owner-grid owner-row" onClick={() => open(o)}>
                  <span className="owner-number">{o.id}</span>
                  <span className="owner-person">
                    <b>{o.name}</b>
                    <small>{o.phone}</small>
                  </span>
                  <span className="owner-slot">
                    <b>{timeLabel(o) || windows[o.slot]}</b>
                    <small>{o.area || o.address}</small>
                  </span>
                  <Source source={o.source} />
                  <Status status={o.status} />
                  <span className="owner-price">
                    <b>{money(o.total)}</b>
                    <small className={o.collected ? 'owner-paid' : ''}>
                      {o.collected ? 'Collected' : o.status === 'Cancelled' ? '—' : 'Due'}
                    </small>
                  </span>
                  <ChevronRight className="owner-chevron" size={16} />
                </button>
              ))}
            </section>
          ))}
        </div>
      )}
    </>
  )
}

function OrderDetails({ order: o, close, save, edit }) {
  const [cancel, setCancel] = useState(false)
  const [status, setStatus] = useState(o.status)
  const [collected, setCollected] = useState(o.collected)
  const locked = ['Cancelled', 'Delivered'].includes(o.status)
  const changed = status !== o.status || collected !== o.collected
  const { run, busy, failed } = useAction(save)
  const commit = async (patch) => {
    if (await run({ ...o, ...patch })) close()
  }
  return (
    <Drawer
      title={'Order ' + o.id}
      onClose={() => {
        if (!busy) close()
      }}
    >
      <fieldset className="owner-drawer" disabled={busy} aria-busy={busy}>
        <div className="owner-between">
          <Source source={o.source} />
          <Status status={o.status} />
        </div>
        <section className="owner-facts">
          <h3 dir="auto">{o.name}</h3>
          <ContactCustomer phone={o.phone} />
          {o.email && (
            <p>
              <Mail />
              <bdi>{o.email}</bdi>
            </p>
          )}
          <p>
            <MapPin />
            {[o.area, o.address].filter(Boolean).join(' · ')}
          </p>
          <p>
            <CalendarDays />
            {dated(o.date)}
          </p>
          <p>
            <Clock3 />
            {windows[o.slot]}
            {o.time ? ' · Prefers ' + timeLabel(o) : ''}
          </p>
          {o.notes && (
            <div>
              <b>Delivery notes</b>
              <p>{o.notes}</p>
            </div>
          )}
          {o.privateNotes && (
            <div>
              <b>Kitchen notes · Private</b>
              <p>{o.privateNotes}</p>
            </div>
          )}
        </section>
        <section className="owner-lines">
          {o.items.map((i, k) => (
            <div key={k} className="owner-line">
              <img src={photo(i)} alt="" />
              <span>
                <b>
                  {i.qty} × {i.name}
                </b>
                <small>{i.unit}</small>
                <BoxContents item={i} />
                <SpecialRequest text={i.comment} />
              </span>
              <b>{money(i.qty * i.price)}</b>
            </div>
          ))}
          <div className="owner-between">
            <b>Food subtotal</b>
            <b>{money(o.total)}</b>
          </div>
          <small>Confirm any delivery fee separately with the customer.</small>
        </section>
        <ActionError failed={failed} />
        {!locked && (
          <button className="owner-outline" onClick={edit} disabled={changed}>
            <Pencil size={15} />
            Edit order or reschedule
          </button>
        )}
        {o.status !== 'Cancelled' && (
          <>
            {!locked && (
              <label className="field">
                Order status
                <select value={status} onChange={(e) => setStatus(e.target.value)}>
                  {statuses
                    .filter((s) => s !== 'Cancelled')
                    .map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                </select>
              </label>
            )}
            <label className="owner-check">
              <input
                type="checkbox"
                checked={collected}
                onChange={(e) => setCollected(e.target.checked)}
              />
              Food payment collected on delivery
            </label>
            {changed ? (
              <button className="primary wide" onClick={() => commit({ status, collected })}>
                Save changes
                <Check size={18} />
              </button>
            ) : (
              !locked && (
                <button
                  className="primary wide"
                  onClick={() => commit({ status: statuses[statuses.indexOf(status) + 1] })}
                >
                  {
                    ['Confirm order', 'Start preparing', 'Send out for delivery', 'Mark delivered'][
                      statuses.indexOf(status)
                    ]
                  }
                  <ArrowRight size={17} />
                </button>
              )
            )}
            {!locked && !changed && !cancel && (
              <button className="owner-link" onClick={() => setCancel(true)}>
                Cancel order
              </button>
            )}
            {!locked && !changed && cancel && (
              <div className="owner-cancel">
                <p>Cancel {o.id}? The order will stay in the history.</p>
                {o.collected && (
                  <p>Payment has already been collected. Arrange any refund separately.</p>
                )}
                <div className="owner-between">
                  <button className="owner-link" onClick={() => setCancel(false)}>
                    Keep order
                  </button>
                  <button className="primary" onClick={() => commit({ status: 'Cancelled' })}>
                    Yes, cancel
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </fieldset>
    </Drawer>
  )
}

function BoxContents({ item }) {
  if (!item.contents?.length) return null
  return (
    <details className="owner-box">
      <summary>Per box</summary>
      {item.contents.map((piece, index) => (
        <div key={index}>
          {piece.qty} × {piece.name}
        </div>
      ))}
    </details>
  )
}

function SpecialRequest({ text }) {
  return text?.trim() ? (
    <span className="owner-request">
      <b>Special request</b> · <bdi>{text}</bdi>
    </span>
  ) : null
}

function Kitchen({ orders, open }) {
  const [date, setDate] = useState(today())
  const day = orders.filter((o) => o.date === date)
  const active = day.filter((o) => ['Confirmed', 'Preparing'].includes(o.status))
  const pending = day.filter((o) => o.status === 'New')
  const totals = new Map()
  function add(name, unit, n) {
    const key = JSON.stringify([name.trim().toLowerCase(), unit.trim().toLowerCase()])
    const item = totals.get(key) || { name, unit, qty: 0 }
    item.qty += n
    totals.set(key, item)
  }
  for (const o of active)
    for (const i of o.items) {
      if (i.contents?.length)
        for (const piece of i.contents) add(piece.name, 'pieces', piece.qty * i.qty)
      else if (/^\d+\s*(?:pieces?|pcs?)$/i.test(i.unit.trim()))
        add(i.name, 'pieces', parseInt(i.unit, 10) * i.qty)
      else add(i.name, i.unit, i.qty)
    }
  return (
    <>
      <div className="owner-date">
        <button aria-label="Previous day" onClick={() => setDate(plus(date, -1))}>
          <ChevronLeft size={18} />
        </button>
        <input
          type="date"
          aria-label="Kitchen date"
          value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
        <button aria-label="Next day" onClick={() => setDate(plus(date, 1))}>
          <ChevronRight size={18} />
        </button>
        <button className="owner-link" onClick={() => setDate(today())}>
          Today
        </button>
      </div>
      <p className="owner-info">
        {countLabel(active.length)} confirmed or in preparation for {pretty(date)}.
        {pending.length > 0 ? ' ' + pending.length + ' awaiting confirmation.' : ''}
      </p>
      <div className="owner-prep">
        <section>
          <h2>Prep list</h2>
          {active.length ? (
            <div className="owner-table">
              {[...totals].map(([key, item]) => (
                <div className="owner-prep-row" key={key}>
                  <b>{item.name}</b>
                  <span>
                    {item.qty} {item.unit === 'pieces' ? 'pcs' : '× ' + item.unit}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Empty icon={CookingPot}>No items to prepare.</Empty>
          )}
        </section>
        <section>
          <h2>Packing list</h2>
          {active.length ? (
            <div className="owner-table">
              {active.map((o) => (
                <button key={o.id} className="owner-packing" onClick={() => open(o)}>
                  <span className="owner-between">
                    <b>
                      {o.name} · {o.id}
                    </b>
                    <ChevronRight size={17} />
                  </span>
                  <small>
                    {timeLabel(o) || windows[o.slot]} · {o.area || o.address}
                  </small>
                  {o.items.map((i, k) => (
                    <span key={k}>
                      {i.qty} × {i.name} ({i.unit})<SpecialRequest text={i.comment} />
                    </span>
                  ))}
                  {o.privateNotes && <em>{o.privateNotes}</em>}
                </button>
              ))}
            </div>
          ) : (
            <Empty icon={Package}>No orders to pack.</Empty>
          )}
        </section>
      </div>
    </>
  )
}

function Menu({ products, edit, save }) {
  const [tab, setTab] = useState('Current menu')
  const [q, setQ] = useState('')
  const { run, busy, failed } = useAction(save)
  const list = products.filter(
    (p) =>
      (tab === 'Archived' ? p.archived : !p.archived) &&
      [p.name, p.ar, p.category].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <>
      <TabList labels={['Current menu', 'Archived']} value={tab} set={setTab} />
      <div className="owner-bar">
        <label className="owner-search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search products or categories"
            aria-label="Search products"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>
      <ActionError failed={failed} />
      {list.length ? (
        <fieldset className="owner-table" disabled={busy} aria-busy={busy}>
          {list.map((p) => (
            <div key={p.id} className="owner-product">
              <button onClick={() => edit(p)}>
                <img src={photo(p)} alt="" />
                <span>
                  <b>{p.name}</b>
                  <small>
                    {p.category} · {p.unit}
                    {p.mediaIds?.length > 1 && ' · ' + p.mediaIds.length + ' photos'}
                  </small>
                </span>
              </button>
              <b>{money(p.price)}</b>
              {p.archived ? (
                <button className="owner-outline" onClick={() => run({ ...p, archived: false })}>
                  <ArchiveRestore size={15} />
                  Restore
                </button>
              ) : (
                <button
                  className={'owner-stock' + (p.hidden ? ' hidden-item' : '')}
                  onClick={() => run({ ...p, hidden: !p.hidden })}
                  title={p.hidden ? 'Show in shop' : 'Hide from shop'}
                  aria-label={(p.hidden ? 'Show ' : 'Hide ') + p.name}
                >
                  {p.hidden ? <EyeOff size={14} /> : <CircleCheckBig size={14} />}
                  {p.hidden ? 'Hidden' : 'Available'}
                </button>
              )}
              <button className="owner-outline" onClick={() => edit(p)} aria-label={'Edit ' + p.name}>
                <Pencil size={15} />
                <span>Edit</span>
              </button>
            </div>
          ))}
        </fieldset>
      ) : (
        <Empty icon={UtensilsCrossed}>{q ? 'No matching items.' : 'No items in this list.'}</Empty>
      )}
    </>
  )
}

function ProductEdit({ product, exists, save, close, media, upload, remove }) {
  const [p, set] = useState({ ...product, contents: product.contents || [] })
  const [error, setError] = useState('')
  const gallery = useProductGallery(product, media, upload)
  const [deleting, setDeleting] = useState(false)
  const {
    run,
    busy: saving,
    failed,
  } = useAction(async (record, applyPhotos) => {
    setError('')
    try {
      const next = applyPhotos ? { ...record, ...(await gallery.resolvePhotos()) } : record
      if (await save(next)) close()
    } catch (err) {
      setError(err.message)
    }
  })
  const busy = !!gallery.progress || saving
  function update(key, value) {
    set((old) => ({ ...old, [key]: value }))
    setError('')
  }
  function bind(key) {
    return { value: p[key] || '', onChange: (e) => update(key, e.target.value) }
  }
  const isBox = p.category === 'Party boxes'
  function commit(e) {
    e.preventDefault()
    const contents = isBox
      ? p.contents.map((i) => ({ ...i, name: i.name.trim(), qty: Number(i.qty) }))
      : []
    if (!p.name.trim() || !p.unit.trim() || contents.some((i) => !i.name))
      return setError('Please complete the name and quantity fields.')
    if (isBox && !contents.length) return setError('Add the contents of this box for the kitchen list.')
    if (!busy)
      return run(
        { ...p, name: p.name.trim(), unit: p.unit.trim(), price: Number(p.price), contents },
        true,
      )
  }
  if (deleting)
    return (
      <ConfirmRemoval
        kind="product"
        name={product.name}
        onClose={() => setDeleting(false)}
        onDelete={async () => {
          await remove(product)
          close()
        }}
      />
    )
  return (
    <Drawer title={exists ? 'Edit product' : 'Add product'} onClose={close} busy={busy}>
      <form onSubmit={commit}>
        <fieldset className="owner-drawer" disabled={busy} aria-busy={busy}>
          <ProductPhotos gallery={gallery} media={media} />
          <label className="field">
            Name
            <input required maxLength={80} {...bind('name')} />
          </label>
          <label className="field">
            Category
            <select {...bind('category')}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <div className="owner-duo">
            <label className="field">
              Selling unit
              <input required maxLength={40} {...bind('unit')} />
            </label>
            <label className="field">
              Price (USD)
              <input type="number" step=".01" min=".01" max="99999" required {...bind('price')} />
            </label>
          </div>
          <label className="field">
            Description
            <textarea rows={3} maxLength={650} {...bind('description')} />
          </label>
          <details className="owner-ar">
            <summary>Arabic translation (optional)</summary>
            <label className="field">
              Arabic name
              <input dir="rtl" lang="ar" maxLength={80} {...bind('ar')} />
            </label>
            <label className="field">
              Arabic selling unit
              <input dir="rtl" lang="ar" maxLength={40} {...bind('unitAr')} />
            </label>
            <label className="field">
              Arabic description
              <textarea dir="rtl" lang="ar" rows={3} maxLength={650} {...bind('descriptionAr')} />
            </label>
          </details>
          {isBox && (
            <div className="owner-contents">
              <b>Inside the box</b>
              {p.contents.map((i, k) => {
                const change = (patch) =>
                  update(
                    'contents',
                    p.contents.map((v, j) => (j === k ? { ...v, ...patch } : v)),
                  )
                return (
                  <div key={k}>
                    <div className="owner-item-fields">
                      <label className="field">
                        Item
                        <input
                          required
                          maxLength={80}
                          value={i.name}
                          onChange={(e) => change({ name: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        <input
                          dir="rtl"
                          lang="ar"
                          maxLength={80}
                          aria-label="Arabic item name"
                          placeholder="الاسم بالعربي"
                          value={i.ar || ''}
                          onChange={(e) => change({ ar: e.target.value })}
                        />
                      </label>
                    </div>
                    <label className="field">
                      Pieces
                      <input
                        required
                        type="number"
                        min="1"
                        max="9999"
                        value={i.qty}
                        onChange={(e) => change({ qty: e.target.value })}
                      />
                    </label>
                    <button
                      className="owner-link"
                      aria-label="Remove item"
                      type="button"
                      onClick={() =>
                        update(
                          'contents',
                          p.contents.filter((v, j) => k !== j),
                        )
                      }
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                )
              })}
              <button
                className="owner-link"
                type="button"
                onClick={() => update('contents', [...p.contents, { name: '', qty: 12 }])}
              >
                <Plus size={16} />
                Add item
              </button>
            </div>
          )}
          <label className="owner-check">
            <input
              type="checkbox"
              checked={!p.hidden}
              onChange={(e) => update('hidden', !e.target.checked)}
            />
            Show in shop
          </label>
          <ActionError failed={failed} />
          {error && (
            <p role="alert" className="owner-error">
              {error}
            </p>
          )}
          <button className="primary wide" disabled={busy} type="submit">
            {gallery.progress || (saving ? 'Saving…' : exists ? 'Save changes' : 'Add product')}
          </button>
          {exists && (
            <button
              className="owner-link"
              type="button"
              disabled={busy}
              onClick={() => run({ ...product, archived: !product.archived }, false)}
            >
              <Archive size={16} />
              {p.archived ? 'Restore product' : 'Archive product'}
            </button>
          )}
          {exists && product.archived && (
            <button
              type="button"
              className="owner-outline media-danger"
              onClick={() => setDeleting(true)}
            >
              <Trash2 size={16} /> Delete product
            </button>
          )}
        </fieldset>
      </form>
    </Drawer>
  )
}

function Contact() {
  return (
    <div className="owner-contact">
      <section>
        <h2>Chantaly on WhatsApp</h2>
        <a href="https://wa.me/96181516967" target="_blank" rel="noopener noreferrer">
          <MessageCircle size={19} />
          +961 81 516 967
          <ArrowUpRight size={16} />
        </a>
      </section>
      <section>
        <h2>Delivery requests</h2>
        <p className="owner-info">
          Customers type their delivery address and request a day and time. Confirm the timing and any
          delivery fee with the customer before preparing the order.
        </p>
      </section>
      <section>
        <h2>Payment on delivery</h2>
        <p className="owner-info">
          Menu prices and food subtotals are in US dollars (USD). Delivery charges are separate. Mark the
          food payment as collected when the customer pays at the door.
        </p>
      </section>
    </div>
  )
}
