export const statuses = ['New', 'Confirmed', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled']
export const windows = ['Morning', 'Afternoon', 'Evening']
export const arabicWindows = ['صباحًا', 'بعد الظهر', 'مساءً']
export const categories = ['Kibbeh & rolls', 'Pastries', 'Mini bakes', 'Party boxes']
export const arCategories = ['كبّة ورقاقات', 'فطاير وسمبوسك', 'معجّنات صغيرة', 'علب الحفلات']
export const money = (n) => '$' + Number(n).toFixed(2).replace(/\.00$/, '')
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Beirut',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
export const plus = (d, n) =>
  new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10)
export const pretty = (d, lang = 'en') =>
  d
    ? new Date(d + 'T12:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-LB' : 'en-US', {
        timeZone: 'UTC',
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      })
    : ''
const blobPhoto =
  /^https:\/\/[a-zA-Z0-9-]+\.public\.blob\.vercel-storage\.com\/products\/[a-zA-Z0-9_-]+\.webp$/
const uploadedPhoto = /^\/uploads\/[a-zA-Z0-9_-]+\.webp$/

function photoUrl(value) {
  if (typeof value !== 'string') return
  if (/^i[0-7]$/.test(value)) return '/assets/' + value + '.webp'
  if (uploadedPhoto.test(value) || blobPhoto.test(value)) return value
}

// Catalog records include the primary image in both fields. Historic orders can have just image.
export function productPhotos(product) {
  const gallery = Array.isArray(product?.images) ? product.images.map((item) => item?.url) : []
  return [...new Set([product?.image, ...gallery].map(photoUrl).filter(Boolean))]
}

export const photo = (product) => productPhotos(product)[0] || '/assets/hero.webp'

export const sum = (items) => Number(items.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2))
export function available(date, slot) {
  return !!date && date >= today() && [0, 1, 2].includes(slot)
}
export const localize = (product, lang) =>
  lang === 'ar'
    ? {
        ...product,
        name: product.ar || product.name,
        description: product.descriptionAr || product.description,
        unit: product.unitAr || product.unit,
      }
    : product
export const blank = (staff = false) => ({
  id: '',
  name: '',
  phone: '',
  email: '',
  area: '',
  address: '',
  notes: '',
  privateNotes: '',
  source: staff ? 'Phone' : 'Website',
  date: '',
  slot: -1,
  time: '',
  status: staff ? 'Confirmed' : 'New',
  collected: false,
  items: [],
  total: 0,
})

// A catalog ID stays stable when the owner changes a translation or price.
export function storefrontPath(lang, product) {
  const prefix = lang === 'ar' ? '/ar' : ''
  return product ? prefix + '/menu/' + encodeURIComponent(product.id) : prefix || '/'
}
