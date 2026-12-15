import { readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { storefrontPath } from '../src/shared.js'
import { metadata, jsonForHtml } from './metadata.js'

const require = createRequire(import.meta.url)
const renderer = resolve('dist/render.cjs')
let builtAt
function renderPage(props, development) {
  // The two esbuild watchers update the matching client and server bundles.
  if (development) {
    const mtime = statSync(renderer).mtimeMs
    if (mtime !== builtAt) {
      delete require.cache[renderer]
      builtAt = mtime
    }
  }
  return require(renderer).render(props)
}

function xmlSitemap(origin, products) {
  const locations = [undefined, ...products].flatMap((product) =>
    ['en', 'ar'].map((lang) => origin + storefrontPath(lang, product)),
  )
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    locations.map((loc) => '  <url><loc>' + loc.replaceAll('&', '&amp;') + '</loc></url>').join('\n') +
    '\n</urlset>\n'
  )
}

function reply(res, type, content) {
  res.setHeader('Content-Type', type + '; charset=utf-8')
  res.setHeader('Content-Length', Buffer.byteLength(content))
  res.end(content)
}

// All origins come from the configured public URL or an allowlisted loopback host.
export function servePage({ path, origin, store, development, res }) {
  const redirect = { '/index.html': '/', '/ar/': '/ar' }[path]
  if (redirect) {
    res.writeHead(308, { Location: redirect })
    res.end()
    return true
  }
  if (path === '/robots.txt') {
    // Leave the owner page crawlable so that crawlers see its noindex directive.
    reply(
      res,
      'text/plain',
      'User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ' + origin + '/sitemap.xml\n',
    )
    return true
  }
  if (path === '/sitemap.xml') {
    reply(res, 'application/xml', xmlSitemap(origin, store.products()))
    return true
  }
  const owner = path === '/owner' || path === '/owner/'
  const productMatch = path.match(/^\/(?:ar\/)?menu\/([a-zA-Z0-9_-]+)$/)
  if (!owner && !productMatch && path !== '/' && path !== '/ar') return false
  const lang = path === '/ar' || path.startsWith('/ar/') ? 'ar' : 'en'
  const products = owner ? [] : store.products()
  const product = productMatch ? products.find((p) => p.id === productMatch[1]) : undefined
  if (productMatch && !product) {
    res.setHeader('X-Robots-Tag', 'noindex')
    res.statusCode = 404
    reply(
      res,
      'text/html',
      '<!doctype html><html lang="' +
        lang +
        '" dir="' +
        (lang === 'ar' ? 'rtl' : 'ltr') +
        '"><meta charset="utf-8"><title>Chantaly | 404</title><h1>404</h1><a href="' +
        storefrontPath(lang) +
        '">' +
        (lang === 'ar' ? 'العودة إلى قائمة شانتالي' : 'Return to the Chantaly menu') +
        '</a></html>',
    )
    return true
  }
  const props = { lang, initialProducts: products, productId: product?.id }
  const fields = {
    lang,
    dir: lang === 'ar' ? 'rtl' : 'ltr',
    head: owner
      ? '<title>Chantaly | Owner dashboard</title><meta name="robots" content="noindex, nofollow">'
      : metadata({ origin, lang, products, product }),
    app: owner ? '' : renderPage(props, development),
    state: owner
      ? ''
      : '<script type="application/json" id="storefront-state">' + jsonForHtml(props) + '</script>',
    fallback: owner
      ? 'Enable JavaScript to access the dashboard.'
      : lang === 'ar'
        ? 'لتقديم طلب، فعّل جافاسكريبت أو <a href="https://wa.me/96181516967">تواصل معنا على واتساب</a>.'
        : 'Enable JavaScript to order or <a href="https://wa.me/96181516967">contact Chantaly on WhatsApp</a>.',
  }
  if (owner) res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  else res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Content-Language', lang)
  // A single substitution keeps user-authored menu text out of the template language.
  const html = readFileSync('dist/index.html', 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key) => fields[key])
  reply(res, 'text/html', html)
  return true
}
