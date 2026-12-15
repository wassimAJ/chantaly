import { localize, money, photo, storefrontPath } from '../src/shared.js'

const copy = {
  en: {
    title: 'Chantaly | Homemade Lebanese Bites & Party Boxes',
    description:
      'Order homemade kibbeh, spinach fatayer and cheese rolls by the dozen, or choose a party box from Chantaly. Request a delivery time and pay on arrival.',
    menu: 'Chantaly menu',
    imageAlt: 'An assortment of homemade Lebanese bites from Chantaly',
    locale: 'en_LB',
  },
  ar: {
    title: 'شانتالي | مقبّلات لبنانية منزلية وعلب للحفلات',
    description:
      'اطلب الكبّة وفطاير السبانخ ورقاقات الجبنة بالدزينة من مطبخ شانتالي، أو اختر علبة مشكّلة لحفلتك. حدّد موعد التوصيل المفضّل وادفع عند الاستلام.',
    menu: 'قائمة شانتالي',
    imageAlt: 'تشكيلة من المقبّلات اللبنانية المنزلية من مطبخ شانتالي',
    locale: 'ar_LB',
  },
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => entities[char])

// Script text is raw HTML. JSON escapes preserve menu text without allowing a closing script tag.
export const jsonForHtml = (value) =>
  JSON.stringify(value).replace(
    /[<>&\u2028\u2029]/g,
    (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'),
  )

function productImage(item, origin) {
  if (!item?.image) return undefined
  const path = photo(item)
  return path.startsWith('/') ? new URL(path, origin).href : undefined
}

function productSchema(item, origin, lang, seller) {
  const url = origin + storefrontPath(lang, item)
  return {
    '@type': 'Product',
    '@id': url + '#product',
    url,
    name: item.name,
    description: [item.unit, item.description].filter(Boolean).join(' · '),
    image: productImage(item, origin),
    offers: {
      '@type': 'Offer',
      url,
      price: Number(item.price).toFixed(2),
      priceCurrency: 'USD',
      seller,
    },
  }
}

// The menu lists links. Only the page for a specific dish describes a Product and its Offer.
function menuSchema(products, origin, lang) {
  return {
    '@type': 'ItemList',
    name: copy[lang].menu,
    numberOfItems: products.length,
    itemListElement: products.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: localize(item, lang).name,
      url: origin + storefrontPath(lang, item),
    })),
  }
}

function productCopy(item, lang) {
  const ar = lang === 'ar'
  const summary = [item.name, item.unit, money(item.price)].filter(Boolean).join(' · ')
  const details = item.description
    ?.trim()
    .replace(/\s+/g, ' ')
    .replace(/[.。]+$/u, '')
  const order = ar
    ? 'حدّد موعد التوصيل المفضّل وادفع عند الاستلام.'
    : 'Request a delivery time and pay on arrival.'
  const preview = [summary, details, order].filter(Boolean).join('. ')
  return {
    title: summary + (ar ? ' | شانتالي' : ' | Chantaly'),
    description: preview.length <= 160 ? preview : preview.slice(0, 160).replace(/\s+\S*$/u, '') + '…',
  }
}

export function metadata({ origin, lang, products = [], product }) {
  const language = lang === 'ar' ? 'ar' : 'en'
  const other = language === 'ar' ? 'en' : 'ar'
  const item = product && localize(product, language)
  const { title, description } = item ? productCopy(item, language) : copy[language]
  const home = origin + storefrontPath('en')
  const pages = {
    en: origin + storefrontPath('en', product),
    ar: origin + storefrontPath('ar', product),
  }
  pages['x-default'] = pages.en
  const page = pages[language]
  const ownImage = productImage(item, origin)
  const image = ownImage || origin + '/assets/share.jpg'
  const imageAlt = ownImage ? item.name : copy[language].imageAlt
  const organization = { '@id': home + '#organization' }
  const website = { '@id': home + '#website' }
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        ...organization,
        name: 'Chantaly',
        alternateName: 'شانتالي',
        url: home,
        logo: origin + '/icon-512.png',
        telephone: '+96181516967',
      },
      {
        '@type': 'WebSite',
        ...website,
        name: 'Chantaly',
        alternateName: 'شانتالي',
        url: home,
        inLanguage: ['en', 'ar'],
        publisher: organization,
      },
      {
        '@type': 'WebPage',
        '@id': page + '#webpage',
        url: page,
        name: title,
        description,
        image,
        inLanguage: language,
        isPartOf: website,
        publisher: organization,
        mainEntity: item
          ? productSchema(item, origin, language, organization)
          : menuSchema(products, origin, language),
      },
    ],
  }
  const openGraph = {
    type: item ? 'product' : 'website',
    site_name: 'Chantaly',
    title,
    description,
    url: page,
    locale: copy[language].locale,
    'locale:alternate': copy[other].locale,
    image,
    ...(ownImage
      ? { 'image:type': 'image/webp' }
      : { 'image:type': 'image/jpeg', 'image:width': 1200, 'image:height': 630 }),
    'image:alt': imageAlt,
  }
  const twitter = { card: 'summary_large_image', title, description, image, 'image:alt': imageAlt }

  return [
    '<title>' + escapeHtml(title) + '</title>',
    '<meta name="description" content="' + escapeHtml(description) + '">',
    '<link rel="canonical" href="' + escapeHtml(page) + '">',
    ...Object.entries(pages).map(
      ([code, href]) => '<link rel="alternate" hreflang="' + code + '" href="' + escapeHtml(href) + '">',
    ),
    ...Object.entries(openGraph).map(
      ([property, value]) => '<meta property="og:' + property + '" content="' + escapeHtml(value) + '">',
    ),
    ...Object.entries(twitter).map(
      ([name, value]) => '<meta name="twitter:' + name + '" content="' + escapeHtml(value) + '">',
    ),
    '<script type="application/ld+json">' + jsonForHtml(schema) + '</script>',
  ].join('\n')
}
