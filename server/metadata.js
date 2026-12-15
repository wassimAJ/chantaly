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
  const visible = products.filter((item) => !item.hidden && !item.archived)
  return {
    '@type': 'ItemList',
    name: copy[lang].menu,
    numberOfItems: visible.length,
    itemListElement: visible.map((item, index) => ({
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

function pageInfo({ origin, lang, product }) {
  const language = lang === 'ar' ? 'ar' : 'en'
  const item = product && localize(product, language)
  const { title, description } = item ? productCopy(item, language) : copy[language]
  const page = origin + storefrontPath(language, product)
  const ownImage = productImage(item, origin)
  const image = ownImage
    ? { url: ownImage, alt: item.name, type: 'image/webp' }
    : {
        url: origin + '/assets/share.jpg',
        alt: copy[language].imageAlt,
        type: 'image/jpeg',
        width: 1200,
        height: 630,
      }
  return { language, item, page, title, description, image }
}

// Next.js escapes text and attributes when rendering the metadata object.
/** @returns {import('next').Metadata} */
export function metadata(input) {
  const { origin, product } = input
  const { language, page, title, description, image } = pageInfo(input)
  const en = origin + storefrontPath('en', product)
  const ar = origin + storefrontPath('ar', product)
  return {
    title,
    description,
    alternates: {
      canonical: page,
      languages: { en, ar, 'x-default': en },
    },
    openGraph: {
      type: 'website',
      siteName: 'Chantaly',
      title,
      description,
      url: page,
      locale: copy[language].locale,
      alternateLocale: [copy[language === 'ar' ? 'en' : 'ar'].locale],
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [{ url: image.url, alt: image.alt }],
    },
  }
}

export function structuredData(input) {
  const { origin, products = [] } = input
  const { language, item, page, title, description, image } = pageInfo(input)
  const home = origin + storefrontPath('en')
  const organization = { '@id': home + '#organization' }
  const website = { '@id': home + '#website' }
  return {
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
        image: image.url,
        inLanguage: language,
        isPartOf: website,
        publisher: organization,
        mainEntity: item
          ? productSchema(item, origin, language, organization)
          : menuSchema(products, origin, language),
      },
    ],
  }
}
