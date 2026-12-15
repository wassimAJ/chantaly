import React, { useRef, useState } from 'react'
import { Banknote, Check, LoaderCircle, Minus, Plus, Trash2 } from 'lucide-react'
import { Drawer } from './Drawer'
import { Schedule } from './Schedule'
import { categories, localize, money, photo, sum, today } from './shared'

const MAX_QUANTITY = 999

function normalizePhone(value) {
  return value
    .trim()
    .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(/[\u200e\u200f\u061c]/g, '')
    .replace(/\s+/g, ' ')
}

export default function Checkout({
  order,
  staff,
  products,
  onClose,
  onSave,
  onBack,
  onItemNote,
  lang = 'en',
}) {
  const ar = !staff && lang === 'ar'
  const t = (en, arabic) => (ar ? arabic : en)
  const editing = staff && Boolean(order.id)
  const [draft, setDraft] = useState(() => ({
    ...order,
    status: editing ? order.status : staff ? 'Confirmed' : 'New',
  }))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const form = useRef(null)
  const { items } = draft
  const total = sum(items)
  const available = products.filter((product) => !product.archived && !product.hidden)
  const maxed = new Set(items.filter((item) => item.qty >= MAX_QUANTITY).map((item) => item.id))

  function update(patch) {
    setDraft((previous) => ({ ...previous, ...patch }))
    if (error && (error.field in patch || error.field === 'save')) setError(null)
  }

  function add(id) {
    const product = available.find((item) => item.id === id)
    if (!product || maxed.has(id)) return
    const index = items.findIndex((item) => item.id === id)
    if (index === -1) update({ items: [...items, { ...product, qty: 1, comment: '' }] })
    else changeQuantity(index, 1)
  }

  function changeQuantity(index, step) {
    update({
      items: items
        .map((item, i) =>
          i === index ? { ...item, qty: Math.min(MAX_QUANTITY, item.qty + step) } : item,
        )
        .filter((item) => item.qty > 0),
    })
  }

  function changeComment(index, comment) {
    update({ items: items.map((item, i) => (i === index ? { ...item, comment } : item)) })
    if (!staff) onItemNote?.(items[index].id, comment)
  }

  function showError(field, message) {
    setError({ field, message })
    const target =
      field === 'slot'
        ? form.current.querySelector('.sch-list button:not(:disabled)')
        : form.current.elements.namedItem(field)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'center' })
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting.current) return
    const name = draft.name?.trim()
    const phone = normalizePhone(draft.phone || '')
    const email = (draft.email || '').trim().replace(/@.*/, (part) => part.toLowerCase())
    const area = draft.area?.trim() || ''
    const address = draft.address?.trim()

    if (!items.length)
      return showError('items', t('Add at least one item.', 'يُرجى إضافة صنف واحد على الأقل.'))
    if (items.some((item) => !Number.isInteger(item.qty) || item.qty < 1 || item.qty > MAX_QUANTITY)) {
      return showError(
        'items',
        t('Choose between 1 and 999 of each item.', 'يُرجى اختيار كمية بين ١ و٩٩٩ لكل صنف.'),
      )
    }
    if (!name) return showError('name', t('Enter a name.', 'يُرجى إدخال الاسم.'))
    if (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))) {
      return showError(
        'phone',
        t('Enter a phone number with 7 to 15 digits.', 'يُرجى إدخال رقم هاتف من ٧ إلى ١٥ رقمًا.'),
      )
    }
    if (
      email &&
      (form.current.elements.namedItem('email').validity.typeMismatch ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    ) {
      return showError(
        'email',
        t(
          'Enter a valid email address or leave this field blank.',
          'يُرجى إدخال بريد إلكتروني صالح أو ترك الحقل فارغًا.',
        ),
      )
    }
    if (!address)
      return showError('address', t('Enter the delivery address.', 'يُرجى إدخال عنوان التوصيل.'))
    if (!draft.date || draft.date < today() || !form.current.elements.namedItem('date').validity.valid) {
      return showError('date', t('Choose today or a future date.', 'يُرجى اختيار اليوم أو تاريخ لاحق.'))
    }
    if (![0, 1, 2].includes(draft.slot)) {
      return showError('slot', t('Choose a delivery time.', 'يُرجى اختيار فترة التوصيل.'))
    }

    submitting.current = true
    setError(null)
    setBusy(true)
    try {
      // Keep the draft and its original version on a rejected update. The parent
      // handles API messages and closes the drawer after a successful save.
      await onSave({
        ...draft,
        name,
        phone,
        email,
        area,
        address,
        total,
        items: items.map((item) => ({ ...item, comment: item.comment?.trim() || '' })),
        notes: draft.notes?.trim() || '',
        privateNotes: draft.privateNotes?.trim() || '',
      })
    } catch {
      setError({
        field: 'save',
        message: t(
          'Could not confirm that the order was saved. Please check your connection.',
          'تعذّر التأكّد من حفظ الطلب. يُرجى التحقّق من اتصال الإنترنت.',
        ),
      })
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  function fieldError(key) {
    return (
      error?.field === key && (
        <span role="alert" id="checkout-error" className="checkout-error">
          {error.message}
        </span>
      )
    )
  }

  function field(key, label, options = {}) {
    const { multiline, optional, autoComplete, ...input } = options
    const Control = multiline ? 'textarea' : 'input'
    const invalid = error?.field === key
    return (
      <label className="field">
        <span>
          {label}
          {optional && <span className="checkout-optional"> {t('(optional)', '(اختياري)')}</span>}
        </span>
        <Control
          name={key}
          required={!optional}
          value={draft[key] ?? ''}
          onChange={(e) => update({ [key]: e.target.value })}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? 'checkout-error' : undefined}
          autoComplete={staff ? 'off' : autoComplete || 'off'}
          dir="auto"
          maxLength={multiline ? 500 : 120}
          {...input}
        />
        {fieldError(key)}
      </label>
    )
  }

  const lines = (
    <section className="checkout-section">
      <h3>{staff ? 'Order items' : t('Your order', 'طلبك')}</h3>
      {staff && (
        <label className="field">
          <select
            name="items"
            aria-label="Add a menu item"
            value=""
            onChange={(e) => add(e.target.value)}
            aria-invalid={error?.field === 'items' || undefined}
            aria-describedby={error?.field === 'items' ? 'checkout-error' : undefined}
          >
            <option disabled value="">
              {available.length ? '+ Add a menu item' : 'No available products'}
            </option>
            {categories.map((category) => {
              const group = available.filter((product) => product.category === category)
              return group.length ? (
                <optgroup key={category} label={category}>
                  {group.map((product) => (
                    <option key={product.id} disabled={maxed.has(product.id)} value={product.id}>
                      {product.name} · {product.unit} · {money(product.price)}
                    </option>
                  ))}
                </optgroup>
              ) : null
            })}
          </select>
        </label>
      )}
      {fieldError('items')}
      {items.map((product, i) => {
        const item = ar ? localize(product, 'ar') : product
        return (
          <div key={item.id} className="checkout-line">
            <div className="checkout-item">
              <img src={photo(item)} alt="" />
              <div className="checkout-item-name">
                <strong dir="auto">{item.name}</strong>
                <small>
                  <bdi>{item.unit}</bdi> ·{' '}
                  <bdi dir="ltr">
                    {money(item.price)} × {item.qty}
                  </bdi>
                </small>
              </div>
              {staff && (
                <div className="checkout-counter">
                  <button
                    type="button"
                    aria-label={item.qty === 1 ? 'Remove ' + item.name : 'Decrease ' + item.name}
                    onClick={() => changeQuantity(i, -1)}
                  >
                    {item.qty === 1 ? <Trash2 size={14} /> : <Minus size={14} />}
                  </button>
                  <output aria-label={item.name + ' quantity'}>{item.qty}</output>
                  <button
                    type="button"
                    disabled={item.qty >= MAX_QUANTITY}
                    aria-label={'Increase ' + item.name}
                    onClick={() => changeQuantity(i, 1)}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              )}
              <strong dir="ltr">{money(item.price * item.qty)}</strong>
            </div>
            <label className="field checkout-request">
              <textarea
                rows={2}
                name={'comment-' + item.id}
                value={item.comment || ''}
                onChange={(e) => changeComment(i, e.target.value)}
                aria-label={t('Special request for ', 'طلب خاص لصنف ') + item.name}
                placeholder={t('Special request (optional)', 'طلب خاص لهذا الصنف (اختياري)')}
                dir="auto"
                autoComplete="off"
                maxLength={300}
              />
            </label>
          </div>
        )
      })}
    </section>
  )

  const title = staff
    ? editing
      ? 'Edit order ' + order.id
      : 'New phone order'
    : t('Checkout', 'إتمام الطلب')
  const action = staff
    ? editing
      ? 'Save changes'
      : 'Save phone order'
    : t('Place order request', 'إرسال الطلب')
  const pending = staff ? 'Saving order…' : t('Sending request…', 'جارٍ إرسال الطلب…')

  return (
    <Drawer
      title={title}
      busy={busy}
      onClose={() => {
        if (!submitting.current) onClose()
      }}
      onBack={
        onBack &&
        (() => {
          if (!submitting.current) onBack()
        })
      }
    >
      <form dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'} ref={form} onSubmit={submit} noValidate>
        <fieldset
          className={staff ? 'checkout-form owner-checkout' : 'checkout-form'}
          aria-label={title}
          aria-busy={busy}
          disabled={busy}
        >
          {staff && lines}
          <section className="checkout-section">
            <h3>{staff ? 'Customer details' : t('Delivery details', 'تفاصيل التوصيل')}</h3>
            <div className="checkout-pair">
              {field('name', t('Full name', 'الاسم الكامل'), {
                autoComplete: 'name',
                autoCapitalize: 'words',
              })}
              {field('phone', t('Phone number', 'رقم الهاتف'), {
                type: 'tel',
                dir: 'ltr',
                maxLength: 30,
                autoComplete: 'tel',
              })}
            </div>
            {field('email', t('Email', 'البريد الإلكتروني'), {
              type: 'email',
              dir: 'ltr',
              optional: true,
              maxLength: 254,
              autoCapitalize: 'none',
              spellCheck: false,
              autoComplete: 'email',
            })}
            {field('area', t('Area or town', 'المنطقة أو البلدة'), {
              optional: true,
              autoComplete: 'shipping address-level2',
            })}
            {field('address', t('Delivery address', 'عنوان التوصيل'), {
              multiline: true,
              rows: 2,
              placeholder: t(
                'Street, building, floor and landmark',
                'الشارع، المبنى، الطابق وأقرب معلم',
              ),
              autoComplete: 'shipping street-address',
              maxLength: 300,
            })}
          </section>
          <Schedule value={draft} onChange={update} compact lang={ar ? 'ar' : 'en'} error={error} />
          <div className="checkout-notes">
            {field('notes', t('Delivery instructions', 'ملاحظات التوصيل'), {
              optional: true,
              multiline: true,
              rows: 2,
            })}
            {staff &&
              field('privateNotes', 'Private kitchen notes', {
                optional: true,
                multiline: true,
                rows: 2,
              })}
          </div>
          {!staff && lines}
          {staff && !editing && (
            <label className="field">
              Order status
              <select
                name="status"
                value={draft.status}
                onChange={(e) => update({ status: e.target.value })}
              >
                <option value="Confirmed">Confirmed</option>
                <option value="New">New · Awaiting confirmation</option>
              </select>
            </label>
          )}
          <div className="checkout-bottom">
            <div className="checkout-total">
              <strong>{t('Food subtotal', 'مجموع الأصناف')}</strong>
              <strong dir="ltr" aria-live="polite">
                {money(total)}
              </strong>
            </div>
            <p className="checkout-pay">
              <Banknote size={18} />
              {draft.collected
                ? 'Payment collected in USD'
                : t('Pay in USD on delivery', 'الدفع بالدولار الأميركي عند الاستلام')}
            </p>
            {!draft.collected && (
              <p className="checkout-hint">
                {staff
                  ? 'Call or message the customer to confirm timing, special requests and any delivery charge before preparing the order.'
                  : t(
                      'Chantaly will call or message you to confirm timing, special requests and any delivery charge before preparing your order.',
                      'سنتواصل معك عبر الهاتف أو برسالة لتأكيد الموعد والطلبات الخاصة وأي رسوم توصيل قبل تحضير طلبك.',
                    )}
              </p>
            )}
            {fieldError('save')}
            <button type="submit" className="primary wide" disabled={busy}>
              {busy ? <LoaderCircle className="checkout-spinner" size={18} /> : <Check size={18} />}
              {busy ? pending : action}
            </button>
          </div>
        </fieldset>
        <span role="status" className="checkout-status">
          {busy ? pending : ''}
        </span>
      </form>
    </Drawer>
  )
}
