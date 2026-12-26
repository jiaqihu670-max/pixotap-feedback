// node test/guide.browser.mjs [https://.../pixotap-feedback/]
// Install Playwright + Chromium, or set PLAYWRIGHT_PATH and CHROME_CHANNEL=chrome.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { download, languages, promptFor, repository, version } from '../docs/install.js'
import { messages } from '../docs/languages.js'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright')
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined, headless: true })
let server

// Serve the same files at both the project path and a dedicated hostname’s root.
async function localGuide() {
  const assets = new Map()
  const base = '/pixotap-feedback/'
  for (const [name, mime] of [
    ['index.html', 'text/html; charset=utf-8'],
    ['pixotap.png', 'image/png'],
    ['setup.css', 'text/css; charset=utf-8'],
    ['setup.js', 'text/javascript; charset=utf-8'],
    ['install.js', 'text/javascript; charset=utf-8'],
    ['languages.js', 'text/javascript; charset=utf-8'],
  ]) {
    assets.set(base + name, [mime, readFileSync(new URL('../docs/' + name, import.meta.url))])
  }
  assets.set(base, assets.get(base + 'index.html'))
  for (const [key, value] of [...assets]) assets.set('/' + key.slice(base.length), value)
  server = createServer((request, response) => {
    const asset = assets.get(request.url.split('?')[0])
    if (!asset || request.method !== 'GET') return response.writeHead(404).end()
    response.writeHead(200, { 'Content-Type': asset[0] }).end(asset[1])
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port + base
}

async function check(url, locale, lang, width) {
  const page = await browser.newPage({
    locale,
    viewport: { width, height: width <= 390 ? 660 : 860 },
    reducedMotion: 'reduce',
    hasTouch: width <= 390,
    isMobile: width <= 390,
  })
  page.setDefaultTimeout(6000)
  page.setDefaultNavigationTimeout(30000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  // Keep the demo isolated and avoid touching the developer's system clipboard.
  await page.route('**/*', (route) => {
    const request = route.request()
    if (request.method() === 'GET' && !['fetch', 'xhr'].includes(request.resourceType()))
      return route.continue()
    errors.push(request.method() + ' ' + request.url())
    return route.abort()
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        async writeText(text) {
          window.copiedPrompt = text
        },
      },
    })
  })
  const at = (selector) => page.locator(selector)
  const ready = () => page.waitForFunction(() => document.querySelector('#locale-text')?.textContent.trim())
  async function fits(step) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(overflow <= 1, lang + ' ' + width + 'px ' + step + ' overflows by ' + overflow + 'px')
  }
  const text = messages[lang]
  const prompt = promptFor(lang)
  await page.goto(url)
  await ready()
  assert.equal(await at('html').getAttribute('lang'), lang)
  assert.equal(await at('.intro [data-t="first"]').textContent(), text.first)
  assert.equal(await at('#language').inputValue(), 'auto')
  assert.deepEqual(
    await at('#language option').evaluateAll((options) => options.map((option) => option.value).sort()),
    ['auto', ...Object.keys(languages)].sort(),
  )
  assert.ok(await at('#overview').isVisible())
  assert.ok(await at('#install').isHidden())
  assert.equal(await at('#toggle').getAttribute('aria-label'), text.play)
  await fits('overview')
  await at('[data-show="1"]').click()
  await at('.walkthrough[data-step="1"] .review').waitFor()
  assert.equal(await at('#approve span').textContent(), text.approve)
  await fits('review')
  assert.equal(
    await page.evaluate(
      () =>
        document.querySelector('.review').getBoundingClientRect().top >=
        document.querySelector('.caption').getBoundingClientRect().bottom,
    ),
    true,
    lang + ' demo caption',
  )
  await at('#approve').click()
  await at('.walkthrough[data-step="2"] .success').waitFor()
  await fits('success')

  await at('.intro .primary').click()
  await at('#ai').waitFor()
  assert.equal(new URL(page.url()).hash, '#install')
  assert.ok(await at('#overview').isHidden())
  assert.equal(await at('#prompt').textContent(), prompt)
  assert.equal(await at('#ai .download').getAttribute('href'), download)
  await fits('AI')
  await at('#copy-prompt').click()
  assert.equal(await page.evaluate(() => window.copiedPrompt), prompt)
  assert.equal(await at('#copy-prompt span').textContent(), text.copied)

  await at('#methods [href="#install/manual"]').click()
  await at('#manual').waitFor()
  assert.equal(new URL(page.url()).hash, '#install/manual')
  assert.ok(await at('#ai').isHidden())
  assert.equal(await at('#manual .download').getAttribute('href'), download)
  assert.equal(await at('[data-t="manualOne"]').textContent(), text.manualOne)
  assert.match(await at('#manual').textContent(), /node connect\.mjs .*--open/)
  for (const doc of ['CONNECT', 'API', 'RUNNER']) {
    const href = await at('[data-doc="' + doc + '"]').getAttribute('href')
    assert.equal(href, repository + '/blob/v' + version + '/docs/' + doc + '.md')
  }
  await fits('manual')
  await page.goBack()
  await at('#ai').waitFor()
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await at('#copy-prompt').click()
  await at('#copy-help').waitFor()
  assert.equal(await at('#copy-help').textContent(), text.help)
  assert.equal(await page.evaluate(() => window.getSelection().toString()), prompt)
  await fits('copy fallback')

  if (lang === 'en') {
    await at('#language').selectOption('zh-TW')
    assert.equal(await at('#prompt').textContent(), promptFor('zh-TW'))
    await page.reload()
    await ready()
    assert.equal(await at('#language').inputValue(), 'zh-TW')
    assert.equal(await at('html').getAttribute('lang'), 'zh-TW')
    assert.equal(await at('#prompt').textContent(), promptFor('zh-TW'))
    await at('#language').selectOption('auto')
    assert.equal(await at('#prompt').textContent(), prompt)
  }
  await page.goBack()
  await at('#overview').waitFor()
  assert.deepEqual(errors, [])
  await page.close()
  console.log('PASS', locale, lang, width, 'demo, AI prompt, self-hosting and history')
}

async function checkDirectLinks(base) {
  const page = await browser.newPage({
    locale: 'de-DE',
    viewport: { width: 320, height: 640 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(5500)
  for (const hash of ['#install', '#install/manual', '#overview']) {
    await page.goto('about:blank')
    await page.goto(base + hash)
    await page.locator('#locale-text').waitFor()
    await page
      .locator(hash === '#install' ? '#copy-prompt' : hash === '#install/manual' ? '#manual' : '#overview')
      .waitFor()
    assert.equal(await page.evaluate(() => scrollY), 0, hash + ' must keep the navigation in view')
    if (hash === '#install/manual') {
      await page.locator('#methods a').first().click()
      await page.locator('#copy-prompt').waitFor()
      assert.equal(await page.evaluate(() => scrollY), 0)
    }
  }
  await page.close()
  console.log('PASS deep links and navigation at ' + new URL(base).pathname)
}

try {
  const url = process.argv[2] || (await localGuide())
  await checkDirectLinks(url)
  if (server) await checkDirectLinks(new URL('/', url).href)
  for (const [locale, lang, width] of [
    ['zh-CN', 'zh-CN', 1360],
    ['zh-HK', 'zh-TW', 375],
    ['en-GB', 'en', 390],
    ['ja-JP', 'ja', 320],
    ['ko-KR', 'ko', 768],
    ['es-MX', 'es', 360],
    ['de-AT', 'de', 320],
    ['fr-CA', 'fr', 390],
    ['pt-BR', 'pt', 1024],
  ]) {
    await check(url, locale, lang, width)
  }
} finally {
  await browser.close()
  server?.close()
  server?.closeAllConnections()
}
