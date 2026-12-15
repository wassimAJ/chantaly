import assert from 'node:assert/strict'
import { once } from 'node:events'
import { get as httpGet } from 'node:http'
import test from 'node:test'
import sharp from 'sharp'
import { startNext } from './next.js'
import { sampleMenu } from '../server/menu.js'
import { metadata, structuredData } from '../server/metadata.js'
import { photo, productPhotos } from '../src/shared.js'

const catalog = [
  { ...sampleMenu[0], name: 'Thyme pastry', ar: 'فطيرة الزعتر' },
  { ...sampleMenu[1], name: 'Hidden rolls', ar: 'رقاقات مخفية', hidden: true },
  { ...sampleMenu[2], name: 'Archived pie', ar: 'فطيرة مؤرشفة', archived: true },
  { ...sampleMenu[3], name: 'Tea & Mint </script><em>Order sample</em>', ar: 'شاي بالنعناع' },
]

test('gallery photos keep their display order in product schema and use the main photo for sharing', () => {
  const origin = 'https://chantaly.example'
  const primary = 'https://sample123.public.blob.vercel-storage.com/products/pie-1.webp'
  const local = '/uploads/pie_2.webp'
  const images = [primary, local, primary].map((url, id) => ({ id, url }))
  const product = { ...catalog[0], image: primary, images }

  for (const lang of ['en', 'ar']) {
    const input = { origin, lang, product }
    const social = metadata(input)
    const schema = structuredData(input)
    const page = schema['@graph'].find((node) => node['@type'] === 'WebPage')
    assert.equal(photo(product), primary)
    assert.deepEqual(productPhotos(product), [primary, local])
    assert.deepEqual(page.mainEntity.image, [primary, origin + local])
    assert.equal(page.image, primary)
    assert.equal(social.openGraph.images[0].url, primary)
    assert.equal(social.twitter.images[0].url, primary)
    assert.equal(social.openGraph.images[0].alt, lang === 'ar' ? product.ar : product.name)
  }
})

test('only built-in, local upload and Blob product images reach the storefront and its metadata', () => {
  const urls = [
    'https://example.org/products/dish.webp',
    'http://store.public.blob.vercel-storage.com/products/dish.webp',
    'https://store.public.blob.vercel-storage.com/other/dish.webp',
    'https://store.public.blob.vercel-storage.com/products/../dish.webp',
    '/uploads/../dish.webp',
    '/uploads/dish.svg',
    'i8',
    'data:image/jpeg;base64,abc',
  ]
  const product = { ...catalog[0], image: urls[0], images: urls.map((url, id) => ({ id, url })) }
  const origin = 'https://chantaly.example'
  const input = { origin, lang: 'en', product }
  assert.deepEqual(productPhotos(product), [])
  assert.equal(photo(product), '/assets/hero.webp')
  assert.equal(metadata(input).openGraph.images[0].url, origin + '/assets/share.jpg')
  assert.equal(
    structuredData(input)['@graph'].find((node) => node['@type'] === 'WebPage').mainEntity.image,
    undefined,
  )
  assert.equal(photo({ ...product, image: 'i7' }), '/assets/i7.webp')
})

test('an unconfigured Vercel deployment shows contact details and never accepts a checkout', async (t) => {
  const { base, close } = await startNext({ hosted: true })
  t.after(close)
  const home = await (await fetch(base)).text()
  assert.match(home, /Order on WhatsApp/)
  assert.match(home, /https:\/\/wa.me\/96181516967/)
  assert.equal(
    new URL(tags(home, 'link').find((link) => link.rel === 'canonical').href).href,
    'https://chantaly.example/',
  )
  assert.doesNotMatch(home, /Kibbeh Bites|\{\{head\}\}/)
  assert.deepEqual(await (await fetch(base + '/api/products')).json(), [])
  const checkout = await fetch(base + '/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base.replace('http:', 'https:') },
    body: '{}',
  })
  assert.equal(checkout.status, 503)
  assert.match(await (await fetch(base + '/owner')).text(), /Connect the store database/)
})

async function fixture(t, origin = '') {
  const { base, close } = await startNext({ seed: catalog, origin })
  t.after(close)
  async function get(path, type, status = 200) {
    const res = await fetch(base + path, { redirect: 'manual' })
    assert.equal(res.status, status, path)
    if (type) assert.match(res.headers.get('content-type') || '', type, path)
    return res
  }
  return { base, get }
}

// Inspect the raw response without running any client scripts.
function attributes(tag) {
  const pairs = tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)
  return Object.fromEntries(Array.from(pairs, ([, key, a, b, c]) => [key.toLowerCase(), a ?? b ?? c]))
}

function tags(html, name) {
  return Array.from(html.matchAll(new RegExp('<' + name + '\\b[^>]*>', 'gi')), ([tag]) =>
    attributes(tag),
  )
}

function checkStructuredData(html) {
  let page
  for (const [, tag, text] of html.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script\s*>/gi)) {
    const { type } = attributes(tag)
    if (type !== 'application/ld+json' && type !== 'application/json') continue
    const data = JSON.parse(text)
    if (type === 'application/ld+json') {
      assert.equal(data['@context'], 'https://schema.org')
      page = data['@graph'].find((node) => node['@type'] === 'WebPage')
    }
  }
  assert.ok(page?.mainEntity, 'Missing schema.org WebPage entity')
  return page
}

test('storefront HTML contains the localized menu, canonical links and share metadata before JavaScript', async (t) => {
  const { base, get } = await fixture(t)
  const titles = []
  for (const [path, lang, dir, item] of [
    ['/', 'en', 'ltr', 'Thyme pastry'],
    ['/ar', 'ar', 'rtl', 'فطيرة الزعتر'],
  ]) {
    const response = await get(path, /^text\/html/i)
    const policy = response.headers.get('content-security-policy') || ''
    assert.match(policy, /img-src[^;]*https:\/\/\*\.public\.blob\.vercel-storage\.com/)
    const html = await response.text()
    assert.doesNotMatch(html, /href=["']\/owner["']/i)
    const [root] = tags(html, 'html')
    assert.equal(root.lang, lang)
    assert.equal(root.dir, dir)
    const title = html.match(/<title\b[^>]*>([^<]+)<\/title>/i)?.[1].trim()
    assert.ok(title)
    assert.ok(html.indexOf('<title') < html.indexOf('</head>'), 'Initial head must include title')
    titles.push(title)

    const links = tags(html, 'link')
    assert.deepEqual(
      links.filter((link) => link.rel === 'canonical').map((link) => new URL(link.href).href),
      [base + path],
    )
    for (const [locale, target] of [
      ['en', '/'],
      ['ar', '/ar'],
      ['x-default', '/'],
    ]) {
      const alternate = links.find((link) => link.rel === 'alternate' && link.hreflang === locale)
      assert.ok(alternate?.href, 'Missing alternate for ' + locale)
      assert.equal(new URL(alternate.href).href, base + target, 'Alternate for ' + locale)
    }
    const meta = tags(html, 'meta')
    const og = (property) => meta.find((tag) => tag.property === 'og:' + property)?.content
    assert.ok(meta.find((tag) => tag.name === 'description')?.content)
    assert.ok(og('title'))
    assert.equal(new URL(og('url')).href, base + path)
    assert.equal(og('type'), 'website')
    assert.equal(og('image:width'), '1200')
    assert.equal(og('image:height'), '630')
    assert.equal(meta.find((tag) => tag.name === 'twitter:card')?.content, 'summary_large_image')
    assert.equal(meta.find((tag) => tag.name === 'twitter:image')?.content, og('image'))
    assert.match(og('image'), /^https?:\/\//)
    const page = checkStructuredData(html)
    assert.equal(page.inLanguage, lang)
    assert.equal(page.mainEntity['@type'], 'ItemList')
    assert.equal(page.mainEntity.numberOfItems, 2)
    const [first] = page.mainEntity.itemListElement
    assert.equal(first.name, item)
    assert.equal(first.url, base + (lang === 'ar' ? '/ar' : '') + '/menu/' + catalog[0].id)

    const body = html.split(/<body\b[^>]*>/i)[1].replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    const text = body.replace(/<[^>]+>/g, ' ')
    assert.ok(text.includes(item), 'Missing server-rendered menu item in ' + lang)
    assert.doesNotMatch(html, /Hidden rolls|رقاقات مخفية|Archived pie|فطيرة مؤرشفة/)
    assert.doesNotMatch(html, /<em>Order sample<\/em>/)
    if (lang === 'en') {
      assert.match(text, /Tea &amp; Mint/)
      assert.match(text, /&lt;em&gt;Order sample&lt;/)
    }
  }
  assert.notEqual(titles[0], titles[1])
})

test('the sitemap includes only public pages and live menu items in both languages', async (t) => {
  const { base, get } = await fixture(t)
  const expected = [base + '/', base + '/ar']
  for (const prefix of ['', '/ar']) {
    for (const p of [...catalog, { id: 'missing-item', hidden: true }]) {
      const path = prefix + '/menu/' + p.id
      if (p.hidden || p.archived) {
        await (await get(path, null, 404)).text()
        continue
      }
      const html = await (await get(path, /^text\/html/i)).text()
      assert.doesNotMatch(html, /href=["']\/owner["']/i)
      expected.push(base + path)
      const links = tags(html, 'link')
      assert.equal(links.find((tag) => tag.rel === 'canonical')?.href, base + path)
      assert.equal(tags(html, 'html')[0].lang, prefix ? 'ar' : 'en')
      const page = checkStructuredData(html)
      const product = page.mainEntity
      assert.equal(page.url, base + path)
      assert.equal(product['@type'], 'Product')
      assert.equal(product.name, prefix ? p.ar : p.name)
      assert.equal(product.offers['@type'], 'Offer')
      assert.equal(product.offers.url, page.url)
      assert.equal(product.image, base + '/assets/' + p.image + '.webp')
      const meta = tags(html, 'meta')
      assert.equal(meta.find((tag) => tag.property === 'og:image')?.content, product.image)
      assert.equal(meta.find((tag) => tag.name === 'twitter:image')?.content, product.image)
      assert.equal(product.offers.price, p.price.toFixed(2))
      assert.equal(product.offers.priceCurrency, 'USD')
      const other = (prefix ? '' : '/ar') + '/menu/' + p.id
      assert.equal(links.find((link) => link.hreflang === (prefix ? 'en' : 'ar'))?.href, base + other)
      assert.doesNotMatch(html, /<em>Order sample<\/em>/)
      if (p === catalog[0]) assert.ok(html.includes(prefix ? p.ar : p.name))
    }
  }
  const xml = await (await get('/sitemap.xml', /^(?:application|text)\/xml/i)).text()
  const locations = Array.from(xml.matchAll(/<loc>\s*(.*?)\s*<\/loc>/gi), (match) => match[1])
  assert.deepEqual(locations.sort(), expected.sort())
  const robots = await (await get('/robots.txt', /^text\/plain/i)).text()
  assert.equal(robots.match(/^sitemap:\s*(\S+)/im)?.[1], base + '/sitemap.xml')
})

test('public links use the configured HTTPS origin behind a reverse proxy', async (t) => {
  const origin = 'https://chantaly.example'
  const { base } = await fixture(t, origin)
  async function proxy(path) {
    const req = httpGet(base + path, {
      headers: { Host: new URL(origin).host, 'User-Agent': 'Twitterbot/1.0' },
    })
    const [res] = await once(req, 'response')
    assert.equal(res.statusCode, 200)
    let body = ''
    res.setEncoding('utf8')
    for await (const chunk of res) body += chunk
    assert.ok(!body.includes(base))
    for (const link of tags(body, 'link').filter((tag) =>
      ['canonical', 'alternate'].includes(tag.rel),
    )) {
      assert.equal(new URL(link.href).origin, origin)
    }
    return body
  }
  const path = '/ar/menu/' + catalog[0].id
  const html = await proxy(path + '?utm_source=check')
  assert.equal(tags(html, 'link').find((tag) => tag.rel === 'canonical').href, origin + path)
  const page = checkStructuredData(html)
  assert.equal(page.url, origin + path)
  assert.ok(page.mainEntity.image.startsWith(origin + '/assets/'))
  assert.equal(
    tags(html, 'meta').find((tag) => tag.property === 'og:image').content,
    page.mainEntity.image,
  )
  assert.ok((await proxy('/sitemap.xml')).includes('<loc>' + origin + path + '</loc>'))
  assert.ok((await proxy('/robots.txt')).includes('Sitemap: ' + origin + '/sitemap.xml'))
})

test('noncanonical public URLs redirect and dashboard and API routes opt out of indexing', async (t) => {
  const { base, get } = await fixture(t)
  for (const [from, to] of [
    ['/index.html', '/'],
    ['/ar/', '/ar'],
  ]) {
    const redirect = await get(from, null, 308)
    assert.equal(new URL(redirect.headers.get('location'), base).href, base + to)
    await redirect.text()
  }
  const owner = await get('/owner', /^text\/html/i)
  assert.match(owner.headers.get('x-robots-tag') || '', /\bnoindex\b/i)
  const robotsMeta = tags(await owner.text(), 'meta').find((tag) => tag.name === 'robots')
  assert.match(robotsMeta?.content || '', /\bnoindex\b/i)
  const products = await get('/api/products', /^application\/json/i)
  assert.match(products.headers.get('x-robots-tag') || '', /\bnoindex\b/i)
  await products.json()
})

test('favicon, touch icon and web manifest routes serve the correct asset types', async (t) => {
  const { get } = await fixture(t)
  const links = tags(await (await get('/')).text(), 'link')
  for (const path of ['/favicon.svg', '/favicon.ico', '/favicon-96x96.png']) {
    assert.ok(links.some((link) => link.rel === 'icon' && link.href === path))
  }
  assert.ok(
    links.some((link) => link.rel === 'apple-touch-icon' && link.href === '/apple-touch-icon.png'),
  )
  assert.ok(links.some((link) => link.rel === 'manifest' && link.href === '/site.webmanifest'))
  const ico = await get('/favicon.ico', /^image\/(?:x-icon|vnd\.microsoft\.icon|ico)/i)
  assert.deepEqual([...new Uint8Array(await ico.arrayBuffer()).slice(0, 4)], [0, 0, 1, 0])
  const svg = await get('/favicon.svg', /^image\/svg\+xml/i)
  assert.match(await svg.text(), /<svg\b/i)
  for (const [path, size] of [
    ['/favicon-96x96.png', 96],
    ['/apple-touch-icon.png', 180],
  ]) {
    const file = await get(path, /^image\/png/i)
    const { format, width, height } = await sharp(Buffer.from(await file.arrayBuffer())).metadata()
    assert.deepEqual([format, width, height], ['png', size, size])
  }
  const manifest = await get('/site.webmanifest', /^application\/(?:manifest\+)?json/i)
  const data = await manifest.json()
  assert.ok(data.name || data.short_name)
  assert.ok(data.icons?.length)
  for (const icon of data.icons) {
    const file = await get(icon.src, /^image\/png/i)
    const { width, height } = await sharp(Buffer.from(await file.arrayBuffer())).metadata()
    assert.equal(icon.sizes, width + 'x' + height)
  }
  const share = await get('/assets/share.jpg', /^image\/jpeg/i)
  const { width, height } = await sharp(Buffer.from(await share.arrayBuffer())).metadata()
  assert.deepEqual([width, height], [1200, 630])
})
