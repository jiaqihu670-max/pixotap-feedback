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
<button data-pixotap="a" style="position:fixed;left:50px;top:225px;width:110px;height:42px">A</button>
<button data-pixotap="b" style="position:fixed;left:175px;top:345px;width:110px;height:42px">B</button>
<script defer src="/pixotap.js"></script>`
await page.route('**/*', (route) => {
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
  return route.fulfill({ contentType: 'text/html; charset=utf-8', body: markup })
})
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
} finally {
  await browser.close()
}
