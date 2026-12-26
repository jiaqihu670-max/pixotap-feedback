// Optional browser regressions: node test/review.browser.mjs
// Install Playwright + Chromium, or set PLAYWRIGHT_PATH and CHROME_CHANNEL=chrome.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { languages, promptFor } from '../docs/install.js'
import { translations } from '../web/author-languages.js'
import { service } from '../server.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright')
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined, headless: true })
const root = mkdtempSync(join(tmpdir(), 'pixotap-review-'))
const fixtureKey = randomUUID()
let seedAuthor
const errors = [],
  payloads = []
let instance,
  page,
  port = 0

async function closeFixture() {
  if (!instance) return
  const { server } = instance
  await new Promise((resolve) => {
    server.close(resolve)
    // Chrome can leave a speculative connection open across restarts.
    server.closeAllConnections()
  })
}

// Reuse the ephemeral port and database to keep confirmation dialogs open across restarts.
async function restart({
  runner = false,
  demo = false,
  adminToken,
  codex,
  requireApproval = false,
  dataDir,
} = {}) {
  await closeFixture()
  seedAuthor = !demo && !adminToken
  instance = service({
    dir: join(
      root,
      dataDir ??
        (codex && adminToken ? 'protected' : codex ? 'agent' : demo ? 'demo' : adminToken ? 'auth' : 'real'),
    ),
    demo,
    codex,
    requireApproval,
    runnerToken: runner ? randomUUID() : undefined,
    adminToken: seedAuthor ? fixtureKey : adminToken,
  })
  instance.server.listen(port, '127.0.0.1')
  await once(instance.server, 'listening')
  port = instance.server.address().port
}

const submit = (target, text) =>
  instance.store.submit({
    id: randomUUID(),
    page: '/player',
    viewport: { width: 380, height: 720 },
    notes: [{ target, text, rect: [0.1, 0.2, 0.3, 0.4] }],
  })
const state = () => instance.store.state()
const origin = () => 'http://127.0.0.1:' + port

async function openReview(width = 1200, hash = 'review', locale = 'zh-CN', hasTouch = false) {
  if (page) await page.close()
  page = await browser.newPage({ viewport: { width, height: 830 }, locale, hasTouch })
  if (seedAuthor) {
    await page.addInitScript(
      ({ origin, key }) => {
        if (location.origin === origin) sessionStorage.setItem('pt-author', key)
      },
      { origin: origin(), key: fixtureKey },
    )
  }
  page.on('pageerror', (e) => errors.push(e))
  page.on('request', (r) => {
    if (r.url().endsWith('/decide') || r.url().endsWith('/mode')) payloads.push(r.postDataJSON())
  })
  page.setDefaultTimeout(10000)
  await page.goto(origin() + '/#' + hash)
}

const locate = (s) => page.locator(s)
const click = (s) => locate(s).click()
const item = (i) => locate('#app .proposal').nth(i)
const selection = () => locate('#app input[name=group]').evaluateAll((a) => a.map((b) => b.checked))
const draft = (i) => item(i).locator('.change').innerText()
async function edit(i, text) {
  await item(i).locator('.edit').click()
  await locate('dialog textarea').fill(text)
  await click('#save')
}
async function approve() {
  await click('#approve')
  await click('#agree')
}

async function summaryAndDecisions() {
  // Exercise approval-only mode without starting a worker or touching a repository.
  await restart({
    runner: true,
    codex: {
      agentLabel: '编程助手',
      project: 'Example',
      files: ['player.css'],
      mode: 'branch',
      base: 'main',
    },
  })
  submit('play', '放大播放按钮')
  submit('seek', '进度条太浅了')
  submit('play', '播放按钮太小了')
  submit('cover', '隐藏封面')
  await openReview(390)
  await locate('#review-summary p').waitFor()
  assert.match(await locate('#review-summary p').innerText(), /4 份反馈.*3 项方案/)
  assert.match(await locate('.summary-topics span').first().innerText(), /2 份.*play/)
  assert.match(await locate('.review p').innerText(), /编程助手/)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await click('#review-summary summary')
  await page.reload()
  await locate('#review-summary summary').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('pt-hide-summary')), 'true')
  assert.equal(await locate('#review-summary p').isVisible(), false)
  await item(0).locator('.originals summary').click()
  assert.equal(await item(0).locator('.originals li:visible').count(), 2)
  const [first, second, last] = state().pending
  assert.deepEqual(await selection(), [true, true, true])
  await item(0).locator('[data-decision=approve]').click()
  assert.equal(await locate('#agree').innerText(), '批准并交给编程助手')
  await click('#agree')
  await locate('dialog').getByText('等待编程助手', { exact: true }).waitFor()
  assert.deepEqual(payloads.at(-1).ids, [first.id])
  assert.deepEqual(
    state().pending.map((g) => g.id),
    [second.id, last.id],
  )
  await click('dialog .plain')
  await item(1).locator('[data-decision=reject]').click()
  await click('#agree')
  await page.waitForFunction(() => document.querySelectorAll('#app .proposal').length === 1)
  assert.deepEqual(payloads.at(-1).ids, [last.id])
  assert.deepEqual(
    state().pending.map((g) => g.id),
    [second.id],
  )
  assert.equal(await locate('#review-summary p').isVisible(), false)
  await click('#review-summary summary')
  assert.match(await locate('#review-summary p').innerText(), /1 份反馈.*1 项方案/)
  console.log('PASS grouped summary, hidden preference, original notes, individual approval and deferral')
}

async function dashboardLocale() {
  const key = randomUUID()
  await restart({
    dataDir: 'locale',
    adminToken: key,
    requireApproval: true,
    runner: true,
    codex: { project: 'Notes', mode: 'branch', files: ['index.html'] },
  })
  submit('save', 'Make the save button larger')
  await openReview(360, 'review', 'en-US')
  await locate('input[name=key]').waitFor()
  assert.equal(await locate('h1').textContent(), 'Author sign-in')
  assert.equal(await locate('#nav a').count(), 0)
  await locate('input[name=key]').fill(key)
  await click('.login button')
  await locate('#approve').waitFor()
  assert.equal(await locate('h1').textContent(), 'Author dashboard')
  assert.match(await locate('#review-summary p').textContent(), /1 report.*1 proposal/)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await click('#approve')
  assert.match(await locate('dialog .explain').textContent(), /index.html.*Nothing is pushed/)
  await click('#cancel')
  await click('nav a[href="#install"]')
  assert.match(await locate('#prompt').textContent(), /docs\/CONNECT.md/)
  assert.equal(await locate('#prompt').getAttribute('lang'), 'en')
  await locate('#language').selectOption('zh-CN')
  assert.match(await locate('#prompt').textContent(), /只有我点批准后/)
  await page.reload()
  await locate('#copy-prompt').waitFor()
  assert.equal(await locate('#language').inputValue(), 'zh-CN')
  await locate('#language').selectOption('')
  await click('a[href="#install/manual"]')
  assert.match(await locate('.guide').textContent(), /feedback service/)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await openReview(390, 'install', 'ja-JP')
  await locate('input[name=key]').fill(key)
  await click('.login button')
  assert.equal(await locate('#prompt').getAttribute('lang'), 'ja')
  assert.equal(await locate('html').getAttribute('lang'), 'ja')
  await page.setViewportSize({ width: 320, height: 780 })
  for (const locale of Object.keys(languages)) {
    await locate('#language').selectOption(locale)
    assert.equal(await locate('#prompt').textContent(), promptFor(locale))
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      locale + ' setup',
    )
    await click('a[href="#install/manual"]')
    await locate('.guide').waitFor()
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      locale + ' self-host at 320px',
    )
    await click('a[href="#review"]')
    await locate('#approve').waitFor()
    const translated = translations[locale]
    if (translated) assert.equal(await locate('h1').textContent(), translated['Author dashboard'])
    if (!locale.startsWith('zh')) assert.doesNotMatch(await draft(0), /增大尺寸|请核对/)
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      locale + ' review',
    )
    await click('#approve')
    await locate('#cancel').waitFor()
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      locale + ' modal',
    )
    await click('#cancel')
    await click('a[href="#install"]')
    await locate('#copy-prompt').waitFor()
  }
  console.log('PASS nine dashboard languages, sign-in, approval, setup and persistent selection')
}

async function touchDashboard() {
  const key = randomUUID()
  await restart({
    dataDir: 'touch',
    adminToken: key,
    requireApproval: true,
    runner: true,
    codex: { project: 'Notes', mode: 'branch', files: ['index.html'] },
  })
  submit('play', 'Make the play button larger')
  submit('save', 'Make the save button larger')
  await openReview(320, 'review', 'de-DE', true)
  await locate('input[name=key]').fill(key)
  await locate('.login button').tap()
  await locate('#approve').waitFor()
  const summary = locate('#review-summary summary')
  assert.equal(await summary.evaluate((el) => el.scrollWidth <= el.clientWidth), true, 'summary fits')
  await summary.tap()
  await item(0).locator('h3').tap()
  assert.deepEqual(await selection(), [false, true])
  await locate('#language').selectOption('fr')
  await page.setViewportSize({ width: 390, height: 664 })
  const first = item(0)
  const tools = await first.locator('.proposal-tools').boundingBox()
  const original = await first.locator('.originals summary').boundingBox()
  assert.ok(original.y >= tools.y + tools.height - 1, 'full row for the original comment on narrow screens')
  await page.setViewportSize({ width: 667, height: 320 })
  await item(1).locator('.edit').tap()
  await locate('dialog textarea').waitFor()
  assert.equal(
    await locate('#save').evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
    }),
    true,
    'save is reachable in landscape',
  )
  await locate('#save').tap()
  await page.setViewportSize({ width: 768, height: 1024 })
  await locate('#approve').tap()
  await locate('#agree').tap()
  await locate('#download').waitFor()
  assert.equal(payloads.at(-1).ids.length, 1)
  await locate('dialog .plain').tap()
  await page.setViewportSize({ width: 320, height: 640 })
  await locate('[data-tab=history]').tap()
  await locate('.history').tap()
  await locate('#download').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await locate('dialog .plain').tap()
  await locate('#exit').tap()
  await locate('input[name=key]').waitFor()
  console.log('PASS touch sign-in, multi-proposal selection, landscape editing, tablet approval and history')
}

async function activationAndDraftRecovery() {
  const key = randomUUID()
  await restart({ adminToken: key, requireApproval: true, dataDir: 'recovery' })
  submit('start', 'Please make the start button larger')
  await openReview(390, 'review', 'en-US')
  async function signIn() {
    await locate('input[name=key]').fill(key)
    await click('.login button')
    await locate('#approve').waitFor()
  }
  await signIn()
  const authorText = 'Increase only the start button to 54px'
  await edit(0, authorText)
  await item(0).locator('input[name=group]').uncheck()
  // The cached tab must not display feedback or lose its drafts during a temporary outage.
  await page.route('**/api/admin/state', (route) => route.abort(), { times: 1 })
  await page.reload()
  await locate('#retry-signin').waitFor()
  assert.equal(await locate('#nav a, .proposal, #approve').count(), 0)
  assert.ok(!(await locate('body').textContent()).includes(authorText))
  await locate('#language').selectOption('fr')
  await click('#retry-signin')
  await locate('#approve').waitFor()
  assert.equal(await draft(0), authorText)
  assert.deepEqual(await selection(), [false])
  await page.route('**/api/admin/state', (route) => route.fulfill({ status: 403, body: 'Forbidden' }), {
    times: 1,
  })
  await page.reload()
  await locate('input[name=key]').waitFor()
  assert.ok(await page.evaluate(() => !sessionStorage['pt-author'] && !sessionStorage['pt-review-v1']))
  await signIn()
  assert.notEqual(await draft(0), authorText)
  console.log('PASS transient reconnect keeps private drafts hidden, forbidden response clears them')

  // Even the sessionStorage getter may throw in a restricted browser.
  await page.addInitScript(() =>
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('Storage unavailable', 'SecurityError')
      },
    }),
  )
  await page.reload()
  await signIn()
  await edit(0, authorText)
  await locate('#language').selectOption('en')
  assert.equal(await draft(0), authorText)
  await approve()
  await locate('dialog[data-batch]').waitFor()
  assert.equal(await locate('dialog .change').innerText(), authorText)
  await click('dialog .plain')
  await click('[data-tab=history]')
  assert.equal(await locate('.history strong').innerText(), 'start · Increase size')
  await locate('#language').selectOption('fr')
  assert.equal(await locate('.history strong').innerText(), 'start · Agrandir')
  await click('.history')
  await locate('dialog[data-batch]').waitFor()
  assert.equal(await locate('dialog .proposal h3').innerText(), 'start · Agrandir')
  assert.equal(await locate('dialog .change').innerText(), authorText)
  await click('dialog .plain')
  await click('#exit')
  await locate('input[name=key]').waitFor()
  assert.equal(await locate('#nav a, .history, .proposal').count(), 0)
  console.log('PASS storage-disabled sign-in and logout, localized history keeps author edits intact')
}

async function protectedDashboard() {
  const adminToken = randomUUID()
  await restart({
    adminToken,
    runner: true,
    codex: { project: 'OwnerOnly', mode: 'branch', files: ['private.swift'], instance: randomUUID() },
  })
  submit('play', '不要向访客展示的建议')
  async function request(path, token, body) {
    return fetch(origin() + '/api/admin/' + path, {
      headers: {
        'Content-Type': 'application/json',
        'X-PixoTap': 'author',
        Authorization: 'Bearer ' + token,
      },
      method: body ? 'POST' : 'GET',
      body: body && JSON.stringify(body),
    })
  }
  const ticket = async () => {
    const response = await request('ticket', adminToken, {})
    assert.equal(response.status, 200)
    return (await response.json()).ticket
  }
  async function assertLocked() {
    await locate('input[name=key]').waitFor()
    assert.equal(await locate('#nav a, #exit, #approve, .proposal, dialog > *').count(), 0)
    assert.doesNotMatch(await locate('body').textContent(), /工作台|OwnerOnly|不要向访客展示|未提交草稿/)
    assert.ok(await page.evaluate(() => !sessionStorage['pt-author'] && !sessionStorage['pt-review-v1']))
    assert.equal(page.url(), origin() + '/#review')
  }
  await openReview()
  await assertLocked()
  const once = await ticket()
  await openReview(1200, 'authorize=' + once)
  await locate('#approve').waitFor()
  assert.equal(page.url(), origin() + '/#review')
  assert.match(await locate('.review p').innerText(), /OwnerOnly/)
  const token = await page.evaluate(() => sessionStorage.getItem('pt-author'))
  assert.ok(token && token !== adminToken && token !== once)
  assert.equal(await page.evaluate(() => localStorage.getItem('pt-author')), null)
  await page.reload()
  await locate('#approve').waitFor()
  await edit(0, '未提交草稿')
  const logout = page.waitForResponse(origin() + '/api/admin/logout')
  await click('#exit')
  await assertLocked()
  assert.equal((await logout).status(), 200)
  assert.equal((await request('state', token)).status, 401)
  await openReview(390, 'authorize=' + once)
  await assertLocked()
  await page.goto(origin() + '/#authorize=' + (await ticket()))
  await locate('#approve').waitFor()
  assert.equal(page.url(), origin() + '/#review')
  const current = await page.evaluate(() => sessionStorage.getItem('pt-author'))
  await edit(0, '未提交草稿')
  await click('#approve')
  await locate('#agree').waitFor()
  assert.equal((await request('logout', current, {})).status, 200)
  await assertLocked()
  await page.goto(origin() + '/#install')
  assert.equal(await locate('#nav a, #approve, .setup-actions').count(), 0)
  assert.equal(state().history.length, 0)
  console.log(
    'PASS anonymous visitor, one-time author ticket, clean URL, replay denial, sign-out and revoked dialog',
  )
}

async function widgetPositions() {
  // Only the host page is a fixture. The script, icon and UI come from the live test service.
  await page.route(origin() + '/widget/*', (route) => {
    const position = new URL(route.request().url()).pathname.split('/').pop()
    return route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html lang="zh-CN"><body>
        <button data-pixotap-trigger aria-label="自定义反馈按钮">
          <svg width="40" height="40"><circle cx="20" cy="20" r="12"/></svg>
        </button>
        <script src="/pixotap.js" data-position="${position}"></script>
      </body></html>`,
    })
  })
  await page.goto(origin() + '/widget/manual')
  const launch = locate('.launch')
  const trigger = locate('[data-pixotap-trigger]')
  await launch.waitFor({ state: 'attached' })
  assert.equal(await launch.isVisible(), false)
  for (const exit of ['close', 'escape']) {
    await trigger.locator('circle').click()
    await locate('.toolbar').waitFor()
    assert.equal(await launch.isVisible(), false)
    if (exit === 'close') await click('.toolbar .close')
    else await page.keyboard.press('Escape')
    await locate('.toolbar').waitFor({ state: 'detached' })
    assert.equal(await launch.isVisible(), false)
    assert.equal(await trigger.evaluate((el) => document.activeElement === el), true)
  }
  console.log('PASS custom trigger reopens after close and Escape without restoring the default icon')

  for (const corner of ['top-left', 'top-right', 'bottom-left', 'bottom-right']) {
    await page.goto(origin() + '/widget/' + corner)
    await launch.waitFor()
    const { width, height } = page.viewportSize()
    const rect = await launch.boundingBox()
    const gapX = corner.endsWith('left') ? rect.x : width - rect.x - rect.width
    const gapY = corner.startsWith('top') ? rect.y : height - rect.y - rect.height
    assert.ok(gapX >= 0 && gapX < 50 && gapY >= 0 && gapY < 50, corner)
    await launch.click()
    await click('.toolbar .close')
    await launch.waitFor()
  }
  console.log('PASS built-in trigger opens and returns in all four corners')
}

try {
  await restart()
  submit('play', '把播放按钮放大一点')
  submit('seek', '提高进度条对比度')
  await openReview()
  await locate('#approve').waitFor()
  assert.deepEqual(await selection(), [true, true])
  await edit(0, '仅调整手动草稿 <a> & /play')
  await edit(1, '另外一份未选中草稿')
  await item(1).locator('input').uncheck()
  await click('[data-tab=history]')
  await click('[data-tab=pending]')
  await click('nav a[href="#install"]')
  await locate('#copy-prompt').waitFor()
  assert.equal(await locate('pre').count(), 0)
  const prompt = await locate('#prompt').textContent()
  assert.ok(prompt.includes('https://github.com/jiaqihu670-max/pixotap-feedback'))
  assert.ok(prompt.includes('docs/CONNECT.md'))
  assert.doesNotMatch(prompt, /localhost|127\.0\.0\.1|随附源码/)
  assert.match(await locate('.setup-actions a').getAttribute('href'), /github\.com.*releases.*\.zip$/)
  assert.ok(prompt.includes('只有我点批准后'))
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.copiedPrompt = text
        },
      },
    }),
  )
  await click('#copy-prompt')
  await page.waitForFunction(() => window.copiedPrompt)
  assert.equal(await page.evaluate(() => window.copiedPrompt), prompt)
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw Error('denied')
    }
  })
  await click('#copy-prompt')
  assert.equal(await locate('dialog textarea').inputValue(), prompt)
  await click('dialog .plain')
  await page.evaluate(() => delete navigator.clipboard)
  await click('a[href="#install/manual"]')
  await locate('.guide').waitFor()
  assert.match(await locate('.guide').innerText(), /data-pixotap-trigger/)
  await click('.install-switch a[href="#install"]')
  await locate('#copy-prompt').waitFor()
  console.log('PASS copyable AI prompt, clipboard fallback and optional manual integration')
  await click('nav a[href="#review"]')
  await page.reload()
  await locate('#approve').waitFor()
  assert.deepEqual(await selection(), [true, false])
  assert.equal(await draft(0), '仅调整手动草稿 <a> & /play')
  await item(1).locator('.edit').click()
  await click('#restore')
  await click('dialog .plain')
  assert.equal(await draft(1), '另外一份未选中草稿')
  console.log('PASS tabs, navigation, refresh, escaped text, cancel')
  await edit(1, '另外一份未选中草稿')
  submit('art', '封面太小了')
  await click('#reload')
  await locate('#reload').waitFor({ state: 'hidden' })
  assert.deepEqual(await selection(), [true, false, false])
  assert.equal(await draft(0), '仅调整手动草稿 <a> & /play')
  console.log('PASS polling prompt + manual refresh')
  await click('#approve')
  submit('like', '收藏按钮太小了')
  const conflict = page.waitForResponse((r) => r.url().endsWith('/decide') && r.status() === 409)
  await click('#agree')
  await conflict
  await item(3).waitFor()
  assert.deepEqual(await selection(), [true, false, false, false])
  assert.equal(await draft(0), '仅调整手动草稿 <a> & /play')
  assert.deepEqual(Object.values(payloads.at(-1).edits), ['仅调整手动草稿 <a> & /play'])
  console.log('PASS unrelated 409, only selected edits sent')
  await click('#approve')
  submit('play', '缩小播放按钮')
  await click('#agree')
  await locate('.review-hint').waitFor()
  assert.deepEqual(await selection(), [false, false, false, false])
  assert.equal(await draft(0), '仅调整手动草稿 <a> & /play')
  assert.equal(state().pending[0].conflict, true)
  await item(0).locator('input').check()
  await click('#approve')
  assert.equal(await locate('dialog').isVisible(), false)
  assert.match(await locate('#toast').textContent(), /先核对/)
  assert.equal(state().history.length, 0)
  await edit(0, '采用折中的尺寸 70px')
  await approve()
  await locate('#download').waitFor()
  assert.match(await locate('dialog pre').textContent(), /采用折中的尺寸 70px/)
  assert.doesNotMatch(await locate('dialog pre').textContent(), /另外一份未选中/)
  await click('dialog .plain')
  assert.deepEqual(await selection(), [false, false, false])
  assert.equal(await draft(0), '另外一份未选中草稿')
  console.log('PASS conflict blocks stale draft before re-review, partial approval retains unchecked draft')
  submit('play', '放大播放按钮')
  await item(3).waitFor()
  assert.doesNotMatch(await draft(3), /采用折中/)
  assert.deepEqual(await selection(), [false, false, false, false])
  await item(0).locator('input').check()
  await click('#reject')
  await click('#agree')
  await page.waitForFunction(() => document.querySelectorAll('#app .proposal').length === 3)
  assert.deepEqual(payloads.at(-1).edits, {})
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem('pt-review-v1').includes('未选中草稿')),
    false,
  )
  console.log('PASS completed id not reused, rejected draft cleared')
  await item(0).locator('input').check()
  await edit(0, '准备切换运行器')
  await click('#approve')
  await restart({ runner: true })
  await click('#agree')
  await locate('#delivery').waitFor()
  assert.deepEqual(await selection(), [false, false, false])
  assert.equal(await draft(0), '准备切换运行器')
  assert.equal(state().history.length, 2)
  await click('#mode')
  await restart()
  await click('#agree')
  await page.waitForFunction(() => document.querySelector('#delivery')?.textContent.includes('仅生成文件'))
  assert.equal(payloads.at(-1).runner, true)
  assert.equal(state().automatic, false)
  await click('#mode')
  await click('#agree')
  await locate('[aria-checked="true"]').waitFor()
  await click('#mode')
  await click('#agree')
  await locate('[aria-checked="false"]').waitFor()
  assert.equal(await draft(0), '准备切换运行器')
  console.log('PASS server restart, stale review/automation dialogs, toggle')

  // Advance the real queue directly. No agent, repository or credentials are required.
  await restart({ runner: true })
  await page.reload()
  await locate('#delivery').waitFor()
  await item(0).locator('input').check()
  await approve()
  await locate('dialog').getByText('待运行器领取', { exact: true }).waitFor()
  const job = instance.store.claim()
  assert.match(job.markdown, /准备切换运行器/)
  await locate('dialog').getByText('执行中', { exact: true }).waitFor()
  instance.store.complete({ ...job, status: 'branch', result: 'pixotap/' + job.id })
  await locate('dialog .result').waitFor()
  assert.equal(await locate('dialog .result').innerText(), 'pixotap/' + job.id)
  await click('dialog .plain')
  assert.deepEqual(errors, [])
  console.log('PASS open batch follows queue progress through branch creation')

  await restart({ demo: true })
  await openReview(390)
  await locate('.empty').waitFor()
  submit('play', '放大播放按钮')
  await locate('#approve').waitFor()
  assert.deepEqual(await selection(), [true])
  assert.equal(await locate('.impact').innerText(), '演示可直接应用')
  await edit(0, '不要随便改')
  assert.equal(await locate('.impact').innerText(), '仅生成任务文件')
  await locate('.edit').click()
  await click('#restore')
  await click('#save')
  assert.equal(await locate('.impact').innerText(), '演示可直接应用')
  await approve()
  await locate('#download').waitFor()
  assert.equal(state().player.play, 82)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  console.log('PASS mobile initial empty first selection, edit/restore, demo apply')
  const auth = randomUUID()
  await restart({ adminToken: auth, runner: true, requireApproval: true })
  submit('play', '放大播放按钮')
  await openReview()
  await locate('input[name=key]').fill(auth)
  await click('.login button')
  await locate('#approve').waitFor()
  assert.equal(await locate('#mode, [data-tab=upcoming]').count(), 0)
  assert.match(await locate('.review p').innerText(), /只有你批准的方案/)
  await edit(0, '退出清理测试')
  await click('#exit')
  await locate('input[name=key]').waitFor()
  assert.equal(await page.evaluate(() => sessionStorage.getItem('pt-review-v1')), null)
  console.log('PASS approval-only hosted service hides automation, sign out clears drafts')
  await summaryAndDecisions()
  await widgetPositions()
  await protectedDashboard()
  await dashboardLocale()
  await touchDashboard()
  await activationAndDraftRecovery()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await closeFixture()
  rmSync(root, { recursive: true, force: true })
}
