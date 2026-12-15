import { headers } from 'next/headers'
import { publicOrigin } from '../server/origin.js'
import { getProducts } from '../server/runtime.js'
import { storefrontPath } from '../src/shared.js'
export const dynamic = 'force-dynamic'
export default async function sitemap() {
  const origin = publicOrigin(await headers())
  const catalog = await getProducts()
  return [undefined, ...catalog].flatMap((product) =>
    ['en', 'ar'].map((lang) => ({ url: origin + storefrontPath(lang, product) })),
  )
}
