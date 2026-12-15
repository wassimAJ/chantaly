import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, existsSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createApp } from '../server/index.js'

const dir = mkdtempSync(join(tmpdir(), 'chantaly-e2e-'))
const server = createApp({ dir, development: true })
const password = randomUUID()
const errors = []
const output = 'test-results'
mkdirSync(output, { recursive: true })
let browser
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const installed = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || (existsSync(installed) ? installed : undefined),
  })
  const shop = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' })
  const staff = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    reducedMotion: 'reduce',
  })
  let page
  for (const view of [shop, staff]) {
    view.setDefaultTimeout(5000)
    view.on('pageerror', (err) => errors.push(err.message))
    view.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('401')) errors.push(msg.text())
    })
  }
  const click = (selector) => page.locator(selector).first().click()
  const btn = (name) => page.getByRole('button', { name, exact: true }).last().click()
  const fill = (field, value) => page.locator('[name="' + field + '"]').fill(value)
  const snap = async (file) => {
    await page.evaluate(() => document.fonts.ready)
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    await page.screenshot({ path: join(output, file + '.jpg'), quality: 86 })
  }
  const closed = () => page.locator('dialog').waitFor({ state: 'detached' })
  const openOrder = (name) => page.locator('.owner-row').filter({ hasText: name }).click()
  const contact = async (name, phone) => {
    await fill('name', name)
    await fill('phone', phone)
    await fill('address', 'Street 4, building 7, floor 1')
  }

  page = staff
  await page.goto(url + '/owner')
  await page.locator('[name=confirm]').waitFor()
  await snap('first-run')
  await fill('password', password)
  await fill('confirm', password)
  await btn('Create password')
  await page.locator('.owner').waitFor()
  assert.equal(await page.locator('.owner-row').count(), 0)
  console.log('Owner created on isolated loopback instance with no orders')
  page = shop
  await page.goto(url)
  await page.locator('.food-info').first().waitFor()
  assert.equal(await page.locator('.food').count(), 10)
  assert.equal(await page.locator('.ribbon .whatsapp').getAttribute('href'), 'https://wa.me/96181516967')
  await snap('shop')
  await click('.when')
  await btn('Today')
  assert.equal(await page.locator('.sch-list button:enabled').count(), 3)
  await btn('Tomorrow')
  await click('.sch-list button:nth-child(3)')
  await btn('Save preferred time')
  await click('.mast nav button:nth-child(3)')
  assert.equal(await page.locator('.food').count(), 3)
  await click('.food-info')
  await page.locator('.item-request textarea').fill('Please pack separately')
  await btn('Increase')
  await click('.detail-actions .primary')
  assert.match(await page.locator('.stack').innerText(), /\$64/)
  await btn('Decrease')
  await btn('Checkout')
  assert.equal(await page.locator('.checkout-request textarea').inputValue(), 'Please pack separately')
  await page.locator('.checkout-request textarea').fill('Sauce on the side')
  await btn('Back')
  assert.equal(await page.locator('.bag-request textarea').inputValue(), 'Sauce on the side')
  await btn('Checkout')
  await contact('Tala Test', '')
  await click('.checkout-bottom button')
  assert.match(await page.locator('.checkout-error').first().innerText(), /phone/)
  await fill('phone', '000 000 123')
  await fill('email', 'bad')
  await click('.checkout-bottom button')
  assert.match(await page.locator('.checkout-error').first().innerText(), /email/)
  await fill('email', '')
  await snap('checkout')
  await click('.checkout-bottom button')
  await page.locator('.success').waitFor()
  assert.match(await page.locator('.success').innerText(), /CH-1001/)
  await click('.success .primary')
  await closed()
  console.log(
    'English checkout, optional email, required phone, box quantity, USD and custom request passed',
  )

  page = staff
  await btn('Refresh')
  await openOrder('Tala Test')
  assert.match(await page.locator('.owner-lines').innerText(), /Sauce on the side/)
  await btn('Confirm order')
  await closed()
  await btn('New phone order')
  await contact('Lea Test', '00 000 000')
  await fill('email', 'lea@example.com')
  await page.locator('select[name=items]').selectOption('b0')
  await btn('Increase Gathering Box')
  await page.locator('.checkout-request textarea').fill('Use two bags')
  await btn('Tomorrow')
  await click('.sch-list button:nth-child(3)')
  await click('.checkout-bottom button')
  await closed()
  assert.equal(await page.locator('.owner-row').count(), 2)
  await snap('dashboard')
  await btn('Kitchen')
  await btn('Next day')
  assert.match(await page.locator('.owner-prep').innerText(), /36 pcs/)
  assert.match(await page.locator('.owner-prep').innerText(), /Use two bags/)
  await snap('kitchen')
  await click('.owner-side nav button')
  await openOrder('Lea Test')
  assert.match(await page.locator('.owner-facts').innerText(), /lea@example.com/)
  await btn('Cancel order')
  await btn('Yes, cancel')
  await closed()
  await btn('Kitchen')
  await btn('Next day')
  assert.match(await page.locator('.owner-prep').innerText(), /12 pcs/)
  await click('.owner-side nav button')
  await openOrder('Tala Test')
  await btn('Edit order or reschedule')
  await btn('Today')
  await btn('Save changes')
  await closed()
  await openOrder('Tala Test')
  await page.getByLabel('Food payment collected on delivery').check()
  await btn('Save changes')
  await closed()
  assert.match(
    await page.locator('.owner-row').filter({ hasText: 'Tala Test' }).innerText(),
    /Collected/,
  )
  console.log('Dashboard, phone entry, prep totals, cancellation, reschedule and collection passed')
  await btn('Menu')
  await btn('Add product')
  await page.locator('fieldset.owner-drawer input[maxlength="80"]').first().fill('Test pie')
  await page.locator('fieldset.owner-drawer input[type=number]').first().fill('4.25')
  await page.locator('fieldset.owner-drawer input[type=file]').setInputFiles('public/assets/i2.webp')
  await click('fieldset.owner-drawer .primary')
  await closed()
  await btn('Edit Test pie')
  await page.locator('fieldset.owner-drawer input[type=number]').first().fill('5.75')
  await btn('Save changes')
  await closed()
  await shop.reload()
  const pie = shop.locator('.food').filter({ hasText: 'Test pie' })
  assert.match(await pie.innerText(), /\$5.75/)
  assert.match(await pie.locator('img').getAttribute('src'), /^\/uploads\//)
  await btn('Edit Test pie')
  await btn('Archive product')
  await closed()
  await btn('Archived')
  assert.match(await page.locator('.owner-table').innerText(), /Test pie/)
  await shop.reload()
  await shop.locator('.food').first().waitFor()
  assert.equal(await pie.count(), 0)
  console.log('Catalog photo upload, price updates and archiving passed')
  page = shop
  await page.setViewportSize({ width: 390, height: 844 })
  await click('.language')
  await snap('arabic')
  await click('.quick')
  await click('.bag-button')
  await click('.stack .primary')
  await contact('تالا سالم', '٠٠٠ ٠٠٠ ١٢١')
  await click('.sch-days button')
  await click('.sch-list button:nth-child(2)')
  await page.locator('.checkout-request textarea').fill('الصلصة على جنب')
  await snap('arabic-checkout')
  await click('.checkout-bottom button')
  await page.locator('.success').waitFor()
  assert.match(await page.locator('.success').innerText(), /CH-1003/)
  page = staff
  await page.reload()
  await page.setViewportSize({ width: 375, height: 810 })
  await openOrder('تالا سالم')
  assert.match(await page.locator('.owner-lines').innerText(), /الصلصة على جنب/)
  await btn('Close')
  await snap('mobile-dashboard')
  await btn('Sign out')
  await page.locator('.owner-auth').waitFor()
  await page.reload()
  await fill('password', password)
  await btn('Sign in')
  await page.locator('.owner-row').first().waitFor()
  assert.equal(await page.locator('.owner-row').count(), 3)
  assert.deepEqual(errors, [])
  console.log('Arabic mobile checkout, sign out, sign in and persistence passed')
} finally {
  if (browser) await browser.close()
  server.close()
  await once(server, 'close')
  rmSync(dir, { recursive: true, force: true })
}
