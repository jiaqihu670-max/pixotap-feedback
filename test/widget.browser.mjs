// Browser-only regressions. No network access or real service is required.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright')
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined, headless: true })
const wide = { width: 850, height: 650 }
const narrow = { width: 360, height: 620 }
const page = await browser.newPage({ locale: 'zh-CN', viewport: wide })
const errors = []
const reports = []
let fail = false
page.setDefaultTimeout(4500)
page.on('pageerror', (e) => errors.push(e.message))
const markup = `<!doctype html><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<button data-pixotap="a" style="position:fixed;left:50px;top:225px;width:110px;height:42px">A</button>
<button data-pixotap="b" style="position:fixed;left:175px;top:345px;width:110px;height:42px">B</button>
<script defer src="/pixotap.js"></script>`
function fixture(route) {
  const req = route.request()
  const pathname = new URL(req.url()).pathname
  if (pathname === '/api/feedback') {
    const data = req.postDataJSON()
    reports.push(data)
    return route.fulfill({ status: fail ? 429 : 201, json: { id: data.id } })
  }
  if (['/pixotap.js', '/pixotap.png'].includes(pathname))
    return route.fulfill({
      contentType: pathname.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'image/png',
      body: readFileSync(new URL('../web' + pathname, import.meta.url)),
    })
  const attrs = pathname === '/icon' ? 'data-icon-only="true" data-position="top-left"' : ''
  const footer = pathname === '/mobile'
    ? '<nav style="position:fixed;inset:auto 0 0;height:72px;background:white">Home</nav>'
    : ''
  const body = markup.replace('<script defer', footer + '<script ' + attrs + ' defer')
  return route.fulfill({ contentType: 'text/html; charset=utf-8', body })
}
await page.route('**/*', fixture)
const ui = (s) => page.locator(s)
const click = (s) => ui(s).click()
const field = ui('textarea')
async function open() {
  await page.goto('https://widget.invalid/start?filter=test#private')
  await click('.launch')
  await ui('.layer').waitFor()
}
async function mark(x, y, text) {
  await page.mouse.click(x, y)
  await field.fill(text)
}
async function send() {
  await click('.send')
  await ui('.message').waitFor()
}
async function mobileChecks() {
  for (const [locale, expected, width, height] of [
    ['zh-CN', '反馈', 320, 568],
    ['ja-JP', 'フィードバック', 390, 844],
    ['es-MX', 'Comentarios', 768, 1024],
    ['de-AT', 'Feedback', 844, 390],
  ]) {
    const mobile = await browser.newPage({
      locale, viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
    })
    mobile.setDefaultTimeout(4500)
    mobile.on('pageerror', (e) => errors.push(e.message))
    await mobile.route('**/*', fixture)
    await mobile.goto('https://widget.invalid/mobile')
    const at = (s) => mobile.locator(s)
    const button = at('.launch')
    await mobile.waitForFunction(() => {
      const root = document.querySelector('[data-pixotap-widget]').shadowRoot
      return root.querySelector('.launch').getBoundingClientRect().bottom <= innerHeight - 72
    })
    assert.equal(await button.textContent(), expected)
    assert.match(await button.getAttribute('aria-label'), /^PixoTap · /)
    const rect = await button.boundingBox()
    assert.ok(rect.x > 0 && rect.y > 0 && rect.height >= 44 && rect.x + rect.width <= width)
    assert.ok(await at('.launch img').evaluate((img) => img.naturalWidth > 0 && img.alt === ''))
    await button.tap()
    assert.ok((await at('.toolbar .close').boundingBox()).height >= 44)
    // A tap that opens the editor must not become a second click on an editor action.
    await mobile.evaluate(() => {
      window.addEventListener('touchend', (e) => { window.tapConsumed = e.defaultPrevented }, { once: true })
    })
    await mobile.touchscreen.tap(65, 240)
    await at('textarea').waitFor()
    assert.ok(await mobile.evaluate(() => window.tapConsumed))
    await at('.remove').tap()
    await at('.toolbar').waitFor()
    const session = await mobile.context().newCDPSession(mobile)
    const touch = (type, x, y) => session.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    })
    await touch('touchStart', 55, 224)
    await touch('touchMove', 150, 270)
    await at('.box.hover').waitFor()
    await touch('touchEnd')
    const text = 'Please enlarge the button'
    await at('textarea').fill(text)
    const form = await at('.form').boundingBox()
    assert.ok(form.x >= 0 && form.y >= 0 && form.x + form.width <= width && form.y + form.height <= height)
    assert.ok(await at('.form').evaluate((el) => el.scrollWidth === el.clientWidth))
    await at('.send').tap()
    await at('.message').waitFor()
    const note = reports.at(-1).notes[0]
    assert.equal(note.text, text)
    assert.equal(note.target, 'a')
    assert.ok(Math.abs(note.rect[2] * width - 95) < 1)
    assert.equal(await button.isVisible(), true)
    await mobile.close()
  }
}
try {
  await open()
  await mark(102, 243, '中文入力')
  const handled = await field.evaluate((el) => {
    const event = new KeyboardEvent('keydown', {
      key: 'Escape',
      isComposing: true,
      bubbles: true,
      cancelable: true,
      composed: true,
    })
    el.dispatchEvent(event)
    return event.defaultPrevented
  })
  assert.equal(handled, false)
  assert.equal(await field.inputValue(), '中文入力')
  await page.keyboard.press('Escape')
  assert.equal(await field.count(), 0)
  assert.equal(reports.length, 0)
  console.log('PASS IME Escape preserves the draft, normal Escape cancels')

  await open()
  await mark(102, 243, '第一处')
  await click('.more')
  await page.setViewportSize(narrow)
  await page.mouse.click(231, 368)
  assert.equal(await field.count(), 0)
  assert.equal(await ui('.box').first().isVisible(), false)
  assert.match(await ui('.toolbar span').textContent(), /窗口已变化/)
  await page.setViewportSize(wide)
  await mark(231, 368, '第二处')
  await send()
  assert.deepEqual(
    reports.at(-1).notes.map((n) => n.text),
    ['第一处', '第二处'],
  )
  assert.equal(reports.at(-1).viewport.width, wide.width)
  console.log('PASS mixed viewports blocked, original view restored and two notes sent')

  await open()
  await page.setViewportSize(narrow)
  await mark(102, 243, '键盘弹出期间仍可发送')
  await page.setViewportSize({ ...narrow, height: 350 })
  assert.equal(await field.inputValue(), '键盘弹出期间仍可发送')
  fail = true
  await click('.send')
  await ui('.error').waitFor()
  assert.equal(await field.inputValue(), '键盘弹出期间仍可发送')
  await page.setViewportSize(narrow)
  fail = false
  await send()
  assert.deepEqual(reports.at(-1), reports.at(-2))
  assert.deepEqual(reports.at(-1).viewport, { ...narrow, scrollX: 0, scrollY: 0 })
  console.log('PASS first pin sets dimensions, simulated keyboard, 429 and retry keep the draft and id')

  await open()
  await mark(102, 243, '原页')
  await click('.more')
  await page.evaluate(() => history.pushState({}, '', '/other'))
  await page.mouse.click(231, 368)
  assert.equal(await field.count(), 0)
  await click('.toolbar button:first-of-type')
  assert.equal(await field.inputValue(), '原页')
  await send()
  assert.equal(reports.at(-1).page, '/start')
  assert.equal(reports.at(-1).notes.length, 1)
  assert.doesNotMatch(JSON.stringify(reports), /filter=test|#private/)
  assert.deepEqual(errors, [])
  console.log('PASS SPA navigation blocks new pins without stranding the old report')

  await page.setViewportSize(wide)
  await page.goto('https://widget.invalid/icon')
  const launch = ui('.launch')
  assert.equal(await launch.textContent(), '')
  assert.match(await launch.getAttribute('aria-label'), /反馈/)
  assert.ok((await launch.boundingBox()).x < 50)
  await launch.focus()
  await page.keyboard.press('Enter')
  await ui('.toolbar').waitFor()
  await page.keyboard.press('Escape')
  assert.ok(await launch.evaluate((el) => el.getRootNode().activeElement === el))
  console.log('PASS optional icon-only button retains its name, position and keyboard focus')

  for (const shortcut of ['Control+Enter', 'Meta+Enter']) {
    await page.goto('https://widget.invalid/desktop')
    await page.addStyleTag({ content: ':root{--pixotap-offset-y:70px;--pixotap-offset-x:35px}button{width:3px!important}' })
    assert.equal(await launch.textContent(), '反馈')
    const r = await launch.boundingBox()
    assert.equal(wide.height - r.y - r.height, 90)
    assert.equal(wide.width - r.x - r.width, 55)
    assert.ok(r.width >= 70)
    await launch.click()
    await mark(51, 244, shortcut)
    await field.press(shortcut)
    await ui('.message').waitFor()
    assert.equal(reports.at(-1).notes[0].text, shortcut)
  }
  console.log('PASS labeled button, host styling isolation, custom offsets and Ctrl/Command submission')
  await mobileChecks()
  assert.deepEqual(errors, [])
  console.log('PASS phone, tablet and landscape touch drawing, translated labels, fixed toolbar avoidance and send')
} finally {
  await browser.close()
}
