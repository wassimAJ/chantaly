import { api, orderPayload } from './api'
import { useNotice } from './Notice'
import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Truck,
  CalendarDays,
  Globe2,
  ShoppingBag,
  Menu,
  X,
  Plus,
  Minus,
  Trash2,
  Search,
  Check,
  ChevronRight,
  CalendarCheck2,
  Banknote,
  LayoutDashboard,
  MessageCircle,
  ShoppingBasket,
} from 'lucide-react'
import {
  today,
  pretty,
  money,
  windows,
  arabicWindows,
  photo,
  categories,
  arCategories,
  localize,
  sum,
  available,
  blank,
} from './shared'
import { Schedule } from './Schedule'
import { Drawer } from './Drawer'
import Checkout from './Checkout'

const emptySlot = { date: '', slot: -1, time: '' }
const key = 'chantaly-bag-v1'
function restore() {
  try {
    const state = JSON.parse(sessionStorage.getItem(key))
    if (state?.day === today()) return state
  } catch {}
  return { cart: {}, notes: {}, lang: 'en', slot: emptySlot }
}
const start = restore()
function HeartMark() {
  return (
    <svg viewBox="0 0 68 66" className="heart" fill="none" aria-hidden="true">
      <path
        d="M26 53C15 42-3 22 7 12C17 2 28 20 29 28C33 11 49-4 58 6C71 21 44 42 23 57"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M30 56Q55 41 64 47" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  )
}
function Sprig() {
  return (
    <svg viewBox="0 0 50 26" fill="currentColor" aria-hidden="true">
      <path d="M0 22Q32 16 48 4Q30 19 0 24ZM12 20Q7 6 1 7Q2 16 12 20M22 17Q18 0 12 4Q12 11 22 17M32 12Q32 -1 26 0Q24 7 32 12M37 10Q41 -1 50 1Q47 7 37 10M11 22Q19 30 29 23Q24 19 11 22M25 17Q37 23 43 16Q35 14 25 17" />
    </svg>
  )
}
function Logo() {
  return (
    <span className="brand" dir="ltr">
      <img src="/assets/chef.webp" alt="" />
      <span>Chantaly</span>
    </span>
  )
}
function Counter({ value, onChange, t }) {
  return (
    <div className="counter">
      <button
        aria-label={value === 1 ? t('Remove', 'حذف') : t('Decrease', 'إنقاص')}
        onClick={() => onChange(value - 1)}
      >
        {value === 1 ? <Trash2 size={15} /> : <Minus size={16} />}
      </button>
      <b>{value}</b>
      <button
        disabled={value >= 999}
        aria-label={t('Increase', 'زيادة')}
        onClick={() => onChange(value + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  )
}
export default function Storefront() {
  const [cart, setCart] = useState(start.cart),
    [lang, setLang] = useState(start.lang),
    [slot, setSlot] = useState(start.slot)
  const [notes, setNotes] = useState(start.notes),
    [productNote, setProductNote] = useState('')
  const [panel, setPanel] = useState(''),
    [receipt, setReceipt] = useState(null),
    [draftSlot, setDraftSlot] = useState(emptySlot),
    [current, setCurrent] = useState(null),
    [qty, setQty] = useState(1)
  const [cat, setCat] = useState(-1),
    [query, setQuery] = useState(''),
    [searching, setSearching] = useState(false),
    [active, setActive] = useState('home')
  const menu = useRef(null),
    search = useRef(null)
  const [notice, announce] = useNotice()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState(false)
  const [orderId, setOrderId] = useState(() => start.orderId || crypto.randomUUID())
  const [orderDraft, setOrderDraft] = useState(null)
  const revision = useRef(0)
  const load = useCallback(async () => {
    const run = ++revision.current
    try {
      const rows = await api('products')
      if (run !== revision.current) return
      setProducts(rows)
      setFailure(false)
    } catch {
      if (run === revision.current) setFailure(true)
    } finally {
      if (run === revision.current) setLoading(false)
    }
  }, [])
  useEffect(() => {
    load()
    const refetch = () => {
      if (!document.hidden) load()
    }
    window.addEventListener('focus', refetch)
    return () => {
      revision.current++
      window.removeEventListener('focus', refetch)
    }
  }, [load])
  const ar = lang === 'ar',
    t = (a, b) => (ar ? b : a),
    loc = (p) => localize(p, ar ? 'ar' : 'en'),
    slots = ar ? arabicWindows : windows
  const visible = products
  const items = visible
      .filter((p) => cart[p.id] > 0)
      .map((p) => ({ ...p, qty: cart[p.id], comment: notes[p.id] || '' })),
    count = items.reduce((s, p) => s + p.qty, 0)
  const list = visible.filter(
    (p) =>
      (cat === -1 || p.category === categories[cat]) &&
      [p.name, p.ar, p.description, p.descriptionAr]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  )
  const pick = (p) => {
    setCurrent(p)
    setProductNote(notes[p.id] || '')
    setQty(1)
    setPanel('detail')
  }
  const close = () => setPanel('')
  useLayoutEffect(() => {
    document.documentElement.lang = ar ? 'ar' : 'en'
    document.documentElement.dir = ar ? 'rtl' : 'ltr'
    document.title = t('Chantaly · Lebanese kitchen', 'شانتالي · مطبخ لبناني')
  }, [ar])
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify({ orderId, cart, notes, slot, lang, day: today() }))
    } catch {}
  }, [orderId, cart, notes, slot, lang])
  useEffect(() => {
    function scroll() {
      setActive(menu.current?.getBoundingClientRect().top <= 120 ? 'menu' : 'home')
    }
    scroll()
    window.addEventListener('scroll', scroll, { passive: true })
    return () => window.removeEventListener('scroll', scroll)
  }, [])
  useEffect(() => {
    if (searching) search.current?.focus()
  }, [searching])
  function editNote(id, comment) {
    setNotes((old) => ({ ...old, [id]: comment }))
  }
  function changeQty(p, n) {
    if (n <= 0) editNote(p.id, '')
    setCart((prev) => ({ ...prev, [p.id]: Math.min(999, Math.max(0, n)) }))
  }
  function showMenu(i = -1) {
    close()
    setQuery('')
    setSearching(false)
    setCat(i)
    requestAnimationFrame(() => {
      menu.current?.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
      document
        .querySelector('.cat-list button[aria-pressed="true"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  }
  function schedule() {
    setDraftSlot(slot)
    setPanel('schedule')
  }
  async function saveOrder(order) {
    setOrderDraft(order)
    try {
      const saved = await api('orders', orderPayload(order, orderId))
      setCart({})
      setNotes({})
      setSlot(emptySlot)
      setOrderDraft(null)
      setOrderId(crypto.randomUUID())
      setReceipt(saved)
      setPanel('success')
      return true
    } catch (error) {
      if (error.status === 409) {
        await load()
        setPanel('bag')
        announce(
          t(
            'The menu has changed. Review your bag before ordering.',
            'تغيّرت القائمة. راجع سلّتك قبل إرسال الطلب.',
          ),
          true,
        )
      } else {
        announce(
          t(
            error.message,
            error.status === 429
              ? 'يرجى الانتظار ثم المحاولة مجددًا.'
              : 'تعذّر حفظ الطلب. تحقّق من البيانات والاتصال وحاول مجددًا.',
          ),
          true,
        )
      }
      return false
    }
  }
  const showHome = () => {
    close()
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const nav = (
    <>
      <button aria-current={active === 'home' ? 'page' : undefined} onClick={showHome}>
        {t('Home', 'الرئيسية')}
      </button>
      <button
        aria-current={active === 'menu' && cat !== 3 ? 'page' : undefined}
        onClick={() => showMenu()}
      >
        {t('Our menu', 'القائمة')}
      </button>
      <button
        aria-current={active === 'menu' && cat === 3 ? 'page' : undefined}
        onClick={() => showMenu(3)}
      >
        {t('Party boxes', 'علب الحفلات')}
      </button>
      <button onClick={() => setPanel('how')}>{t('How it works', 'كيف تطلب')}</button>
    </>
  )
  const ownerLink = (
    <a href="/owner" className="dash-link" aria-label={t('Owner dashboard', 'لوحة الإدارة')}>
      <LayoutDashboard size={14} />
      <span>{t('Owner dashboard', 'لوحة الإدارة')}</span>
      <ArrowUpRight size={15} className="flip" />
    </a>
  )
  const whatsapp = (
    <a
      className="whatsapp"
      href="https://wa.me/96181516967"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('Contact Chantaly on WhatsApp', 'تواصل مع شانتالي على واتساب') + ' +961 81 516 967'}
    >
      <MessageCircle size={16} />
      <span>{t('WhatsApp', 'واتساب')}</span>
      <bdi dir="ltr">+961 81 516 967</bdi>
    </a>
  )
  const itemField = (value, change) => (
    <label className="field item-request">
      <span>
        {t('Special request', 'طلب خاص')} <small>{t('(optional)', '(اختياري)')}</small>
      </span>
      <textarea
        dir="auto"
        rows="2"
        maxLength={300}
        value={value}
        onChange={(e) => change(e.target.value)}
        placeholder={t('E.g. Pack the sauce separately', 'مثلاً، ضع الصلصة في علبة منفصلة')}
      />
    </label>
  )
  const switchLang = (
    <button className="language" onClick={() => setLang(ar ? 'en' : 'ar')}>
      <Globe2 size={17} />
      <span lang={ar ? 'en' : 'ar'}>{t('العربية', 'English')}</span>
    </button>
  )
  const summary = (val) => (
    <span>
      {pretty(val.date, lang)} · {slots[val.slot]}
    </span>
  )
  const info = (
    <div className="how">
      {[
        [
          ShoppingBasket,
          t('Choose your favorites', 'اختر ما تحبّ'),
          t(
            'Order individual dishes by the dozen or browse party boxes by guest count.',
            'اطلب أصنافك المفضّلة بالدزينة أو اختر علبة حسب عدد الضيوف.',
          ),
        ],
        [
          CalendarDays,
          t('Request a delivery window', 'حدّد موعد التوصيل'),
          t(
            'Enter your address and phone, then choose a day and time of day. Chantaly will contact you to confirm.',
            'أدخل عنوانك ورقم هاتفك واختر اليوم والفترة. سنتواصل معك لتأكيد الموعد.',
          ),
        ],
        [
          Banknote,
          t('Pay on delivery', 'ادفع عند الاستلام'),
          t(
            'Prices are in USD. Chantaly will confirm any delivery charge with you. Pay when the order arrives.',
            'الأسعار بالدولار الأميركي. سنؤكّد معك أي رسوم توصيل قبل التحضير. ادفع عند وصول الطلب.',
          ),
        ],
      ].map(([Icon, h, p]) => (
        <div key={h}>
          <Icon size={23} />
          <div>
            <h3>{h}</h3>
            <p>{p}</p>
          </div>
        </div>
      ))}
      {whatsapp}
      <button className="primary wide" onClick={() => showMenu()}>
        {t('Browse menu', 'تصفّح القائمة')}
        <ArrowRight className="flip" size={18} />
      </button>
    </div>
  )
  return (
    <>
      <div className="shop">
        <div className="ribbon">
          <div className="wrap">
            {whatsapp}
            <span>
              <Truck size={16} />
              {t('Scheduled delivery', 'توصيل حسب الموعد')}
              <i>✦</i>
              {t('Pay on delivery', 'الدفع عند الاستلام')}
            </span>
            <span className="currency">USD</span>
          </div>
        </div>
        <header className="mast">
          <div className="wrap">
            <button
              className="mobile-nav round"
              onClick={() => setPanel('nav')}
              aria-label={t('Open navigation', 'افتح القائمة')}
            >
              <Menu size={24} />
            </button>
            <button onClick={showHome}>
              <Logo />
            </button>
            <nav>{nav}</nav>
            <div className="tools">
              {switchLang}
              <button
                className="primary bag-button"
                aria-label={t('Your bag, ', 'سلّتك ') + count}
                onClick={() => setPanel('bag')}
              >
                <ShoppingBag size={19} />
                <span>{t('Bag', 'السلة')}</span>
                <b>{count}</b>
              </button>
            </div>
          </div>
        </header>
        <main>
          <section className="hero">
            <img className="scene" alt="" src="/assets/hero.webp" />
            <div className="wrap">
              <div className="hero-copy">
                <div className="kicker">
                  <Sprig />
                  {t('Homemade in Lebanon', 'من مطبخنا في لبنان')}
                  <Sprig />
                </div>
                <h1>
                  {t('Lebanese bites,', 'لقمات لبنانية،')}
                  <br />
                  <em>
                    {t('made with love', 'محضّرة بحبّ')}
                    <HeartMark />
                  </em>
                </h1>
                <p>
                  {t(
                    'From golden fatayer to crispy kibbeh, order your favorites by the dozen or share a party box.',
                    'من الفطاير الذهبية للكبّة المقرمشة، اطلب أصنافك المفضّلة بالدزينة أو شارك أحبابك علبة مشكّلة.',
                  )}
                </p>
                <div className="hero-actions">
                  <button className="primary" onClick={() => showMenu()}>
                    {t('Explore menu', 'تصفّح القائمة')}
                    <ArrowDown size={18} />
                  </button>
                  <button className="when" onClick={schedule}>
                    <CalendarDays size={19} />
                    {slot.date ? summary(slot) : t('Schedule delivery', 'حدّد موعد التوصيل')}
                  </button>
                </div>
              </div>
            </div>
          </section>
          <section className="menu wrap" ref={menu}>
            <div className="menu-top">
              <h2>{t('Our menu', 'قائمتنا')}</h2>
              <div className="cat-list">
                {[t('All items', 'الكل'), ...(ar ? arCategories : categories)].map((c, i) => (
                  <button
                    key={c}
                    aria-pressed={cat === i - 1}
                    onClick={() => {
                      setCat(i - 1)
                      setQuery('')
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <button
                className="round search"
                aria-label={t('Search menu', 'ابحث في القائمة')}
                aria-expanded={searching}
                onClick={() => {
                  setQuery('')
                  setSearching(!searching)
                }}
              >
                {searching ? <X size={20} /> : <Search size={20} />}
              </button>
            </div>
            {searching && (
              <div className="menu-search">
                <Search size={19} />
                <input
                  type="search"
                  ref={search}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('Search the menu', 'ابحث في القائمة')}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setSearching(false)
                      setQuery('')
                    }
                  }}
                />
              </div>
            )}
            {failure && (
              <p className="menu-error" role="alert">
                {t('Could not refresh the menu.', 'تعذّر تحديث القائمة.')}{' '}
                <button onClick={load}>{t('Try again', 'حاول مجددًا')}</button>
              </p>
            )}
            {loading && (
              <div className="empty" role="status">
                {t('Loading menu…', 'جارٍ تحميل القائمة…')}
              </div>
            )}
            <div className="food-grid">
              {list.map((p) => {
                const item = loc(p)
                return (
                  <article key={p.id} className="food">
                    <button className="food-info" onClick={() => pick(p)}>
                      <span className="food-pic">
                        <img src={photo(p)} alt="" />
                      </span>
                      <h3>{item.name}</h3>
                      <div>
                        <strong dir="ltr">{money(p.price)}</strong>
                        <span>·</span>
                        {item.unit}
                      </div>
                      {!!p.contents?.length && <p>{item.description}</p>}
                    </button>
                    {cart[p.id] > 0 ? (
                      <div className="quick has">
                        <Counter value={cart[p.id]} onChange={(n) => changeQty(p, n)} t={t} />
                      </div>
                    ) : (
                      <button
                        className="quick"
                        aria-label={t('Add ', 'أضف ') + item.name}
                        onClick={() => changeQty(p, 1)}
                      >
                        <Plus size={22} />
                      </button>
                    )}
                  </article>
                )
              })}
            </div>
            {!loading && !failure && !products.length && (
              <div className="empty">
                <p>
                  {t(
                    'Our menu is being updated. Contact us for today’s dishes.',
                    'نحدّث قائمة الطعام. تواصل معنا لمعرفة أصناف اليوم.',
                  )}
                </p>
                {whatsapp}
              </div>
            )}
            {!loading && !!products.length && !list.length && (
              <div className="empty">
                <Search />
                <p>{t('No items found.', 'لا توجد نتائج.')}</p>
                <button className="secondary" onClick={() => showMenu()}>
                  {t('Show all items', 'عرض الكل')}
                </button>
              </div>
            )}
          </section>
        </main>
        <footer>
          <div className="wrap">
            <Logo />
            {whatsapp}
            <button onClick={() => setPanel('how')}>{t('How to order', 'طريقة الطلب')}</button>
            <button onClick={schedule}>{t('Schedule delivery', 'موعد التوصيل')}</button>
            {ownerLink}
          </div>
        </footer>
      </div>
      {panel === 'nav' && (
        <Drawer title={t('Chantaly', 'شانتالي')} onClose={close}>
          <div className="mob-links">
            {nav}
            <button onClick={schedule}>{t('Schedule delivery', 'موعد التوصيل')}</button>
            {whatsapp}
            {ownerLink}
          </div>
        </Drawer>
      )}
      {panel === 'how' && (
        <Drawer title={t('How it works', 'كيف تطلب')} onClose={close}>
          {info}
        </Drawer>
      )}
      {panel === 'schedule' && (
        <Drawer title={t('Plan your order', 'خطّط لطلبك')} onClose={close}>
          <Schedule
            value={draftSlot}
            onChange={(v) => setDraftSlot({ ...draftSlot, ...v })}
            lang={lang}
          />
          <div className="stack">
            <button
              disabled={!available(draftSlot.date, draftSlot.slot)}
              className="wide primary"
              onClick={() => {
                setSlot(draftSlot)
                setOrderDraft((old) => (old ? { ...old, ...draftSlot } : old))
                close()
                announce(t('Delivery preference saved', 'تمّ حفظ الموعد المفضّل'))
              }}
            >
              {t('Save preferred time', 'حفظ الموعد المفضّل')}
            </button>
            {slot.date && (
              <button
                onClick={() => {
                  setSlot(emptySlot)
                  setOrderDraft((old) => (old ? { ...old, ...emptySlot } : old))
                  close()
                }}
              >
                {t('Clear preference', 'إزالة الموعد')}
              </button>
            )}
          </div>
        </Drawer>
      )}
      {panel === 'detail' && (
        <Drawer title={loc(current).name} onClose={close}>
          <div className="detail">
            <img src={photo(current)} alt={loc(current).name} />
            <div className="line">
              <b>{loc(current).unit}</b>
              <strong dir="ltr">{money(current.price)}</strong>
            </div>
            <p>{loc(current).description}</p>
            {itemField(productNote, setProductNote)}
            {!!current.contents?.length && (
              <div className="contents">
                <h3>{t('Inside the box', 'محتويات العلبة')}</h3>
                {current.contents.map((c, i) => (
                  <div className="line" key={i}>
                    <span>{ar ? c.ar || c.name : c.name}</span>
                    <b>× {c.qty}</b>
                  </div>
                ))}
              </div>
            )}
            <div className="detail-actions">
              <Counter t={t} value={qty} onChange={(n) => (n ? setQty(n) : close())} />
              <button
                className="primary"
                disabled={qty + (cart[current.id] || 0) > 999}
                onClick={() => {
                  changeQty(current, (cart[current.id] || 0) + qty)
                  editNote(current.id, productNote)
                  setPanel('bag')
                }}
              >
                {t('Add to bag', 'أضف إلى السلة')} · <bdi dir="ltr">{money(qty * current.price)}</bdi>
              </button>
            </div>
          </div>
        </Drawer>
      )}
      {panel === 'bag' && (
        <Drawer title={t('Your bag', 'سلّتك')} onClose={close}>
          {!items.length ? (
            <div className="empty">
              <ShoppingBag size={38} />
              <p>{t('Your bag is empty.', 'سلّتك فارغة.')}</p>
              <button className="primary" onClick={() => showMenu()}>
                {t('Explore menu', 'تصفّح القائمة')}
              </button>
            </div>
          ) : (
            <>
              {items.map((p) => (
                <section className="bag-item" key={p.id}>
                  <div className="line bag-row">
                    <img src={photo(p)} alt="" />
                    <div>
                      <h3>{loc(p).name}</h3>
                      <small>{loc(p).unit}</small>
                      <Counter value={p.qty} t={t} onChange={(n) => changeQty(p, n)} />
                    </div>
                    <strong dir="ltr">{money(p.qty * p.price)}</strong>
                  </div>
                  <details className="bag-request" open={!!p.comment || undefined}>
                    <summary>
                      {t('Special request', 'طلب خاص')}
                      {p.comment ? '' : ' ' + t('(optional)', '(اختياري)')}
                    </summary>
                    <textarea
                      aria-label={t('Special request for ', 'طلب خاص لصنف ') + loc(p).name}
                      dir="auto"
                      rows="2"
                      maxLength={300}
                      value={p.comment}
                      onChange={(e) => editNote(p.id, e.target.value)}
                      placeholder={t('E.g. Pack the sauce separately', 'مثلاً، ضع الصلصة في علبة منفصلة')}
                    />
                  </details>
                </section>
              ))}
              <div className="stack">
                <div className="line">
                  <b>{t('Food subtotal (USD)', 'مجموع الأصناف بالدولار')}</b>
                  <strong dir="ltr">{money(sum(items))}</strong>
                </div>
                <div className="pay">
                  <Banknote size={18} />
                  {t('Pay on delivery', 'الدفع عند الاستلام')}
                </div>
                <p className="helper">
                  {t('Chantaly will confirm any delivery fee with you.', 'سنؤكّد معك أي رسوم توصيل.')}
                </p>
                <button className="primary wide" onClick={() => setPanel('checkout')}>
                  {t('Checkout', 'إتمام الطلب')}
                  <ArrowRight className="flip" size={18} />
                </button>
                <button onClick={close}>{t('Continue shopping', 'متابعة التسوّق')}</button>
              </div>
            </>
          )}
        </Drawer>
      )}
      {panel === 'checkout' && (
        <Checkout
          order={{ ...blank(), ...slot, ...orderDraft, items, total: sum(items) }}
          staff={false}
          products={products}
          lang={lang}
          onItemNote={editNote}
          onSave={saveOrder}
          onClose={close}
          onBack={() => setPanel('bag')}
        />
      )}
      {panel === 'success' && (
        <Drawer title={t('Request received', 'تمّ استلام طلبك')} onClose={close}>
          <div className="success">
            <CalendarCheck2 size={44} />
            <h3 dir="ltr">{receipt.id}</h3>
            <p>
              {t(
                'Chantaly will contact you to confirm your requests, delivery time and any delivery fee. Pay on delivery.',
                'ستتواصل معك شانتالي لتأكيد طلباتك وموعد التوصيل وأي رسوم إضافية. الدفع عند الاستلام.',
              )}
            </p>
            <b>
              {pretty(receipt.date, lang)}
              <br />
              {slots[receipt.slot]}
            </b>
            <div className="line">
              <b>{t('Food subtotal (USD)', 'مجموع الأصناف بالدولار')}</b>
              <strong dir="ltr">{money(receipt.total)}</strong>
            </div>
            {whatsapp}
            <button className="primary wide" onClick={close}>
              {t('Back to shop', 'العودة إلى المتجر')}
            </button>
          </div>
        </Drawer>
      )}
      {notice}
    </>
  )
}
