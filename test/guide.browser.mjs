// node test/guide.browser.mjs [https://.../pixotap-feedback/]
// Install Playwright + Chromium, or set PLAYWRIGHT_PATH and CHROME_CHANNEL=chrome.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { download, languages, promptFor, repository, version } from '../docs/install.js'
import { messages } from '../docs/languages.js'

const engines = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright')
const engine = process.env.GUIDE_BROWSER || 'chromium'
const browser = await engines[engine].launch({
  channel: engine === 'chromium' ? process.env.CHROME_CHANNEL || undefined : undefined,
  headless: true,
})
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
    isMobile: width <= 390 && engine !== 'firefox',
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
  if (lang === 'zh-CN') {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.clock.install()
  }
  await page.goto(url)
  await ready()
  // Waiting must never move the user past an action, even with motion enabled.
  if (lang === 'zh-CN') await page.clock.fastForward('00:30')
  assert.equal(await at('html').getAttribute('lang'), lang)
  assert.equal(await at('.intro [data-t="first"]').textContent(), text.first)
  assert.equal(await at('#language').inputValue(), 'auto')
  assert.deepEqual(
    await at('#language option').evaluateAll((options) => options.map((option) => option.value).sort()),
    ['auto', ...Object.keys(languages)].sort(),
  )
  assert.ok(await at('#overview').isVisible())
  assert.ok(await at('#install').isHidden())
  assert.equal(await at('#toggle').count(), 0)
  assert.ok(await at('#previous').isDisabled())
  assert.equal(await at('#feedback span').textContent(), text.feedback)
  const action = async (selector) => (width <= 390 ? at(selector).tap() : at(selector).click())
  const scene = async (n) => {
    await at('.walkthrough[data-step="' + n + '"]').waitFor()
    assert.equal(await at('#current-step').textContent(), String(n + 1))
    assert.equal(await at('[data-show="' + n + '"]').getAttribute('aria-pressed'), 'true')
    assert.equal(
      await at('#action').textContent(),
      [text.discover, text.select, text.write, text.review, text.applied][n],
    )
    assert.equal(await at('#perspective').textContent(), n < 3 ? text.user : n === 3 ? text.owner : text.ai)
    assert.equal(await at('#next span').textContent(), n === 4 ? text.again : text.next)
    assert.equal(await at('#approve').isVisible(), n === 3)
    assert.equal(await at('#feedback').isVisible(), n === 0)
    await fits('demo ' + n)
    const within = await page.evaluate(() => {
      const root = document.querySelector('.scene').getBoundingClientRect()
      const action = document.querySelector('#action').getBoundingClientRect()
      return [...document.querySelectorAll('.stage > :not([hidden])')].every((node) => {
        const r = node.getBoundingClientRect()
        return (
          r.top >= action.bottom && r.left >= root.left && r.right <= root.right && r.bottom <= root.bottom
        )
      })
    })
    assert.ok(within, lang + ' ' + n + ' scene boundaries')
  }
  await scene(0)
  const original = await at('.target .play').boundingBox()
  assert.equal(original.width, 28)
  await action('#feedback')
  if (lang === 'zh-CN') await page.clock.fastForward('00:30')
  await scene(1)
  if (width >= 1024) {
    const bounds = await at('#select-play').boundingBox()
    const x = bounds.x + bounds.width / 2,
      y = bounds.y + bounds.height / 2
    await page.mouse.move(x - 32, y - 33)
    await page.mouse.down()
    await page.mouse.move(x + 32, y + 33, { steps: 6 })
    assert.ok((await at('#demo-box').boundingBox()).width > 60)
    await page.mouse.up()
  } else await action('#select-play')
  await scene(2)
  assert.equal(await at('#demo-note').inputValue(), text.note)
  const custom = '▶ ' + text.note + ' <b>20</b>'
  await at('#demo-note').fill(custom)
  await action('#send')
  await scene(3)
  assert.equal(await at('#submitted').textContent(), custom)
  assert.equal(await at('#submitted b').count(), 0)
  assert.equal(await at('#approve span').textContent(), text.approve)
  await action('#previous')
  await scene(2)
  assert.equal(await at('#demo-note').inputValue(), custom)
  await at('#demo-note').press('Enter')
  await scene(3)
  await action('#approve')
  await scene(4)
  assert.equal((await at('.target .play').boundingBox()).width, original.width * 2)
  assert.ok(await at('.success').isVisible())
  for (let n = 0; n < 5; n++) {
    await action('#next')
    await scene(n)
  }
  await at('#next').press('ArrowLeft')
  await scene(3)
  await action('[data-show="2"]')
  assert.equal(await at('#demo-note').inputValue(), text.note)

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
  await action('[data-os="windows"]')
  assert.match(await at('#setup-command').textContent(), /--setup/)
  assert.ok((await at('#open-command').textContent()).includes('C:\\Dev\\My App'))
  await action('[data-os="unix"]')
  assert.ok((await at('#setup-command').textContent()).includes('--entry index.html'))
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
