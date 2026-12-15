import { cache } from 'react'
import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import Storefront from '../src/Storefront'
import { getProducts } from '../server/runtime.js'
import { publicOrigin } from '../server/origin.js'
import { metadata, structuredData, jsonForHtml } from '../server/metadata.js'

// Share a single catalog read across the metadata and the visible page per request.
const getPage = cache(async (lang, id) => {
  const requestHeaders = await headers()
  const origin = publicOrigin(requestHeaders)
  const products = await getProducts()
  const product = id ? products.find((item) => item.id === id) : undefined
  if (id && !product) notFound()
  return { origin, lang, products, product }
})

export async function shopMetadata(lang, id) {
  return metadata(await getPage(lang, id))
}

export async function Shop({ lang, id }) {
  const input = await getPage(lang, id)
  const nonce = (await headers()).get('x-nonce') || undefined
  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: jsonForHtml(structuredData(input)) }}
      />
      <noscript>
        {lang === 'ar' ? 'لتقديم طلب، فعّل جافاسكريبت أو ' : 'Enable JavaScript to order or '}
        <a href="https://wa.me/96181516967">
          {lang === 'ar' ? 'تواصل معنا على واتساب' : 'contact Chantaly on WhatsApp'}
        </a>
        .
      </noscript>
      <Storefront lang={lang} initialProducts={input.products} productId={id} />
    </>
  )
}
