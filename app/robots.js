import { headers } from 'next/headers'
import { publicOrigin } from '../server/origin.js'
export const dynamic = 'force-dynamic'
export default async function robots() {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: publicOrigin(await headers()) + '/sitemap.xml',
  }
}
