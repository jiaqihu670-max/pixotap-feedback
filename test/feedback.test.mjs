import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { Store } from '../lib/store.mjs'
import { service } from '../server.mjs'
import { validateReport } from '../lib/plan.mjs'

const note = (text = '放大一点', target = 'play') => ({ target, text, rect: [0.2, 0.3, 0.1, 0.1] })
const report = (...notes) => ({
  id: randomUUID(),
  page: '/player',
  version: '1.2.3',
  viewport: { width: 375, height: 812 },
  notes: notes.length ? notes : [note()],
})
const dataDir = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-data-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
function setup(t, options = {}) {
  const db = new Store(dataDir(t), options)
  t.after(() => db.close())
  return db
}
function decision(db, action = 'approve') {
  const { pending, revision } = db.state()
  return { action, revision, ids: pending.map((g) => g.id) }
}

test('default author gate, grouping, selective approval, exact evidence and dismissal', (t) => {
  const db = setup(t)
  const first = report(note('按键太小'), note('进度条太浅', 'seek'))
  db.submit(first)
  db.submit(report(note('larger please')))
  db.tick()
  const state = db.state()
  assert.equal(state.automatic, false)
  assert.equal(state.pending.length, 2)
  assert.equal(state.pending[0].reports, 2)
  assert.equal(db.claim(), null)
  assert.deepEqual(readdirSync(db.files), [])
  const selected = state.pending[0].id
  const id = db.decide({ ...decision(db), ids: [selected], edits: { [selected]: '将播放键直径增至 80px' } })
  const file = readFileSync(join(db.files, 'pixotap-' + id + '.md'), 'utf8')
  assert.equal(db.batch(id).markdown, file)
  for (const text of ['按键太小', 'larger please', '80px', first.id, '1.2.3', '[0.2,0.3,0.1,0.1]'])
    assert.ok(file.includes(text))
  assert.doesNotMatch(file, /进度条太浅/)
  const rejected = db.decide(decision(db, 'reject'))
  assert.equal(db.batch(rejected).markdown, null)
  assert.equal(readdirSync(db.files).length, 1)
  assert.equal(db.state().pending.length, 0)
})
test('summaries preserve a specific font request without losing the original comments', (t) => {
  const db = setup(t)
  db.submit(report(note('保存笔记的文字太小了', 'save')))
  db.submit(report(note('把保存笔记字号放大到 20px', 'save')))
  const { summary, pending } = db.state()
  assert.equal(summary.groups, 1)
  assert.match(summary.highlights[0].summary, /增大字号/)
  assert.match(pending[0].change, /20px/)
  assert.equal(pending[0].notes.length, 2)
})
test('a local digest ranks by reports, distinguishes repeats from conflicts and keeps every proposal', (t) => {
  const db = setup(t, { demo: true })
  assert.equal(db.state().summary.notes, 0)
  assert.deepEqual(db.state().summary.highlights, [])
  db.submit(report(note('请加上键盘快捷键', 'menu'), note('封面小一点', 'art'), note('按钮太小了')))
  db.submit(report(note('把播放按钮放大一点'), note('把封面放大', 'art')))
  db.submit(report(note('Make the button bigger'), note('进度条太浅', 'seek')))
  const { pending, summary, revision } = db.state()
  assert.deepEqual(
    pending.map((g) => g.target),
    ['play', 'art', 'menu', 'seek'],
  )
  assert.equal(summary.reports, 3)
  assert.equal(summary.notes, 7)
  assert.equal(summary.groups, 4)
  assert.equal(summary.conflicts, 1)
  assert.equal(summary.merged, 2)
  assert.match(summary.text, /3 份反馈.*7 条意见.*2 条相似意见.*4 项方案.*1 项/)
  assert.deepEqual(
    summary.highlights.map((h) => h.id),
    pending.slice(0, 3).map((g) => g.id),
  )
  assert.equal(summary.highlights[0].reports, 3)
  assert.equal(summary.highlights[0].notes, 3)
  assert.equal(summary.highlights[0].quote, '按钮太小了')
  assert.match(summary.highlights[0].change, /82 px/)
  assert.equal(summary.highlights[1].conflict, true)
  assert.match(summary.highlights[1].change, /封面小一点.*把封面放大/)
  assert.deepEqual(readdirSync(db.files), [])
  assert.deepEqual(db.state().summary, summary)
  const id = db.decide({ action: 'approve', revision, ids: [pending[3].id] })
  assert.match(db.batch(id).markdown, /进度条太浅/)
  assert.equal(db.state().summary.groups, 3)
  assert.equal(db.state().summary.notes, 6)
})
test('generic requests on one control stay separate unless they have matching text', (t) => {
  const db = setup(t)
  const text = '增加键盘快捷键'
  db.submit(report(note('请' + text + '！'), note('增加导出功能'), note('Add offline mode')))
  db.submit(report(note(text), note('Please add   offline mode.'), note('履歴を保存する')))
  const { pending, summary } = db.state()
  assert.equal(summary.merged, 2)
  assert.equal(summary.groups, 4)
  assert.match(pending[0].summary, /键盘快捷键/)
  assert.match(pending[1].summary, /Add offline mode/)
  assert.match(pending[3].summary, /履歴を保存する/)
  assert.ok(!pending[0].change.includes('导出'))
  const id = db.decide({ ...decision(db), ids: [pending[0].id] })
  assert.match(db.batch(id).markdown, /请增加键盘快捷键！/)
  assert.doesNotMatch(db.batch(id).markdown, /导出|offline|履歴/)
})
test('distinct failure symptoms and visibility subjects remain independently reviewable', (t) => {
  const db = setup(t)
  db.submit(report(note('点击没反应'), note('点击闪退'), note('显示歌词'), note('显示队列')))
  db.submit(report(note('点击无响应'), note('隐藏歌词')))
  const { pending, summary } = db.state()
  assert.equal(summary.groups, 4)
  assert.equal(summary.merged, 1)
  assert.equal(summary.conflicts, 1)
  assert.match(pending[0].summary, /点击没反应/)
  assert.match(pending[1].change, /显示歌词.*隐藏歌词/)
  assert.match(pending[2].summary, /闪退/)
  assert.match(pending[3].summary, /队列/)
})
test('a conflict counts matching opinions once per direction and excludes the automatic queue', (t) => {
  const db = setup(t)
  db.submit(report(note('播放按钮太小'), note('放大播放按钮'), note('缩小播放按钮')))
  db.toggle(true)
  db.submit(report(note('提高对比度', 'seek')))
  const { summary, upcoming } = db.state()
  assert.equal(upcoming.length, 1)
  assert.equal(summary.reports, 1)
  assert.equal(summary.notes, 3)
  assert.equal(summary.merged, 1)
  assert.equal(summary.conflicts, 1)
  assert.equal(summary.groups, 1)
  assert.match(summary.highlights[0].summary, /尺寸有分歧/)
  assert.throws(() => db.decide(decision(db)), { status: 409 })
  assert.deepEqual(readdirSync(db.files), [])
})
test('stale approvals cannot include new feedback, retries do not duplicate notes', (t) => {
  const db = setup(t)
  const item = report()
  db.submit(item)
  const before = decision(db)
  assert.equal(db.submit(item).duplicate, true)
  assert.throws(() => db.submit({ ...item, notes: [note('different')] }), { status: 409 })
  db.submit(report())
  assert.throws(() => db.decide(before), { status: 409 })
  assert.equal(db.state().pending[0].notes.length, 2)
  db.decide(decision(db))
  assert.throws(() => db.decide(before), { status: 409 })
})
test('auto applies to subsequent reports only, is durable across restart, and can be disabled', (t) => {
  const dir = dataDir(t)
  let now = 5000
  const options = { clock: () => now, delay: 3000, runner: true }
  const db = new Store(dir, options)
  db.submit(report(note('change the title', 'title')))
  db.toggle(true)
  db.submit(report())
  db.submit(report(note('too small')))
  db.close()
  const reopened = new Store(dir, options)
  t.after(() => reopened.close())
  now += 2900
  reopened.tick()
  assert.equal(reopened.claim(), null)
  now += 100
  reopened.tick()
  const state = reopened.state()
  assert.equal(state.history.length, 1)
  assert.equal(state.pending[0].target, 'title')
  const job = reopened.claim()
  assert.ok(job.markdown.includes('Automatic'))
  assert.ok(job.markdown.includes('too small'))
  assert.ok(!job.markdown.includes('change the title'))
  assert.equal(reopened.claim(), null)
  reopened.submit(report())
  reopened.toggle(false)
  now += 6000
  reopened.tick()
  assert.equal(reopened.state().pending.length, 2)
  assert.equal(reopened.claim(), null)
})
test('opposite directions require a decision, unambiguous demo changes still apply', (t) => {
  let now = 0
  const db = setup(t, { demo: true, clock: () => now, delay: 1000 })
  db.toggle(true)
  db.submit(report(note('太小'), note('太大'), note('提高对比度', 'seek')))
  now = 1001
  db.tick()
  assert.deepEqual(db.player, { contrast: 1 })
  assert.equal(db.state().pending[0].conflict, true)
  assert.throws(() => db.decide(decision(db)), { status: 409 })
  const key = db.state().pending[0].id
  db.decide({ ...decision(db), edits: { [key]: 'Follow the system text size preference.' } })
  assert.deepEqual(db.player, { contrast: 1 })
})
test('the two annotations in the Chinese quick start apply both player presets', (t) => {
  const db = setup(t, { demo: true })
  db.submit(report(note('把播放按钮放大一点'), note('提高进度条对比度', 'seek')))
  const id = db.decide(decision(db))
  assert.equal(db.batch(id).status, 'applied')
  assert.deepEqual(db.player, { play: 82, contrast: 1 })
  db.submit(report(note('降低进度条的对比度', 'seek'), note('提高对比度', 'seek')))
  assert.equal(db.state().pending.length, 1)
  assert.equal(db.state().pending[0].conflict, true)
})
test('automatic batches respect opposing feedback still awaiting review across windows', (t) => {
  let now = 0
  const db = setup(t, { runner: true, clock: () => now, delay: 1000 })
  db.submit(report(note('缩小播放按钮')))
  db.toggle(true)
  db.submit(report(note('放大播放按钮'), note('提高进度条对比度', 'seek')))
  assert.equal(db.state().upcoming[0].conflict, true)
  now += 1000
  db.tick()
  const task = db.claim()
  assert.match(task.markdown, /提高进度条对比度/)
  assert.doesNotMatch(task.markdown, /播放按钮/)
  assert.equal(db.state().pending[0].conflict, true)
  db.submit(report(note('再放大一点')))
  now += 1000
  db.tick()
  assert.equal(db.claim(), null)
  assert.equal(db.state().pending[0].notes.length, 3)
  db.decide(decision(db, 'reject'))
  db.submit(report(note('放大播放按钮')))
  now += 1000
  db.tick()
  assert.match(db.claim().markdown, /放大播放按钮/)
})
test('matching opinions do not dispatch or block earlier manual feedback', (t) => {
  const db = setup(t, { runner: true, delay: 0 })
  db.submit(report(note('太小了')))
  db.toggle(true)
  db.submit(report(note('放大播放按钮')))
  db.tick()
  assert.doesNotMatch(db.claim().markdown, /太小了/)
  assert.equal(db.state().pending[0].notes[0].text, '太小了')
})
test('requeued tasks reject stale completion and record a single successful result', (t) => {
  const db = setup(t, { runner: true })
  db.submit(report())
  const id = db.decide(decision(db))
  const first = db.claim()
  db.retry(id)
  const second = db.claim()
  assert.throws(() => db.complete({ ...first, status: 'applied', result: 'late' }), { status: 409 })
  db.complete({ ...second, status: 'branch', result: 'done' })
  db.complete({ ...second, status: 'branch', result: 'done' })
  assert.throws(() => db.complete({ ...first, status: 'branch', result: 'done' }), { status: 409 })
  assert.throws(() => db.complete({ ...second, status: 'branch', result: 'different' }), { status: 409 })
  assert.throws(() => db.complete({ ...second, status: 'applied', result: 'done' }), { status: 409 })
  assert.equal(db.batch(id).result, 'done')
  assert.throws(() => db.retry(id), { status: 409 })
})
test('older ready, running and failed tasks remain visible alongside the latest 100 batches', (t) => {
  const db = setup(t, { runner: true })
  function add(action) {
    db.submit(report())
    return db.decide(decision(db, action))
  }
  const failed = add('approve')
  db.complete({ ...db.claim(), status: 'failed', result: 'test failure' })
  const running = add('approve')
  db.claim()
  const ready = add('approve')
  const old = add('reject')
  for (let i = 0; i < 100; i++) add('reject')
  const { history } = db.state()
  assert.equal(history.length, 103)
  assert.ok(!history.some((row) => row.id === old))
  assert.deepEqual(
    history.slice(-3).map((row) => row.id),
    [ready, running, failed],
  )
})
test('rejects invalid bounds, overlong and empty messages and excessive notes', () => {
  for (const n of [
    note('  '),
    note('a'.repeat(1201)),
    { ...note(), rect: [0.9, 0, 0.8, 0.5] },
    { ...note(), rect: [0, 0, 0, 0.1] },
    null,
  ]) {
    assert.throws(() => validateReport(report(n)), { status: 400 })
  }
  assert.throws(() => validateReport(report(...Array(9).fill(note()))), { status: 400 })
  assert.throws(() => validateReport({ ...report(), page: '/profile?token=private' }), { status: 400 })
  const clean = validateReport({ ...report({ ...note(), html: 'private' }), cookies: 'private' })
  assert.ok(!JSON.stringify(clean).includes('private'))
})
test('public capture, author and runner endpoints are separated', async (t) => {
  const adminToken = randomUUID()
  const runnerToken = randomUUID()
  const { server } = service({
    dir: dataDir(t),
    adminToken,
    runnerToken,
    publicUrl: 'https://inbox.example',
    allowed: ['https://app.example'],
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const call = (path, headers = {}, body) =>
    fetch(base + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...headers },
      body: body && JSON.stringify(body),
    })
  const author = { 'X-PixoTap': 'author', authorization: 'Bearer ' + adminToken }
  const runner = { authorization: 'Bearer ' + runnerToken }
  const origin = 'https://app.example'
  const preflight = await fetch(base + '/api/feedback', { method: 'OPTIONS', headers: { origin } })
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin)
  assert.equal((await call('feedback', { origin: 'https://unknown.example' }, report())).status, 403)
  assert.equal((await call('feedback', { origin }, report())).status, 201)
  assert.equal((await call('admin/state', { 'X-PixoTap': 'author' })).status, 401)
  assert.equal((await call('admin/state', { ...author, origin })).status, 403)
  assert.equal((await call('admin/state', { ...author, ...runner })).status, 401)
  assert.equal((await call('admin/mode', author, { automatic: true })).status, 400)
  const staleMode = await call('admin/mode', author, { automatic: true, confirm: 'auto', runner: false })
  assert.equal(staleMode.status, 409)
  const state = await (await call('admin/state', author)).json()
  assert.equal(state.automatic, false)
  assert.equal(state.pending.length, 1)
  assert.equal((await call('runner/claim', author, {})).status, 401)
  assert.deepEqual(await (await call('runner/claim', runner, {})).json(), { job: null })
  assert.equal(
    (
      await call('admin/decide', author, {
        action: 'approve',
        revision: state.revision,
        ids: state.pending.map((g) => g.id),
      })
    ).status,
    200,
  )
  assert.ok((await (await call('runner/claim', runner, {})).json()).job.markdown)
  assert.equal((await fetch(base + '/.data/feedback.sqlite')).status, 404)
})
test('network listener needs credentials, forwarded local requests are denied', async (t) => {
  assert.throws(() => service({ host: '0.0.0.0' }), /Network mode/)
  const { server } = service({ dir: dataDir(t), adminToken: randomUUID(), rate: 1 })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const headers = { 'X-PixoTap': 'author', 'X-Forwarded-For': '10.0.0.1' }
  assert.equal((await fetch(base + '/api/admin/state', { headers })).status, 403)
  const options = {
    method: 'POST',
    body: JSON.stringify(report()),
    headers: { 'Content-Type': 'application/json' },
  }
  assert.equal((await fetch(base + '/api/feedback', options)).status, 201)
  assert.equal((await fetch(base + '/api/feedback', options)).status, 429)
})

test('adding a runner never dispatches an older file-only approval', (t) => {
  const dir = dataDir(t)
  const db = new Store(dir)
  db.submit(report())
  const id = db.decide(decision(db))
  assert.equal(db.batch(id).status, 'file')
  db.close()
  const next = new Store(dir, { runner: true })
  t.after(() => next.close())
  assert.equal(next.claim(), null)
  next.submit(report())
  next.decide(decision(next))
  assert.ok(next.claim())
})
test('changing runner availability pauses automation and returns unbatched notes for review', (t) => {
  for (const runner of [false, true]) {
    const dir = dataDir(t)
    const db = new Store(dir, { runner, delay: 0 })
    db.toggle(true)
    db.submit(report())
    db.close()
    const next = new Store(dir, { runner: !runner, delay: 0 })
    t.after(() => next.close())
    next.tick()
    assert.equal(next.state().automatic, false)
    assert.equal(next.state().pending.length, 1)
    assert.equal(next.state().due, null)
    assert.equal(next.state().history.length, 0)
    assert.equal(next.claim(), null)
  }
})
test('stale review and automation dialogs cannot authorize a newly enabled runner', (t) => {
  const dir = dataDir(t)
  const db = new Store(dir)
  db.submit(report())
  const previous = decision(db)
  db.close()
  const next = new Store(dir, { runner: true })
  t.after(() => next.close())
  assert.throws(() => next.decide(previous), { status: 409 })
  assert.throws(() => next.toggle(true, false), { status: 409 })
  assert.equal(next.state().automatic, false)
  assert.equal(next.claim(), null)
  next.toggle(true, true)
  assert.equal(next.state().automatic, true)
})
test('legacy queues without a runner setting can continue file delivery only', (t) => {
  for (const runner of [false, true]) {
    const dir = dataDir(t)
    const db = new Store(dir)
    db.toggle(true)
    db.submit(report())
    db.db.exec("DELETE FROM settings WHERE key='runnerEnabled'")
    db.close()
    const next = new Store(dir, { runner, delay: 0 })
    t.after(() => next.close())
    next.tick()
    assert.equal(next.state().automatic, !runner)
    assert.equal(next.state().pending.length, runner ? 1 : 0)
    assert.equal(next.state().history[0]?.status, runner ? undefined : 'file')
    assert.equal(next.claim(), null)
  }
})
