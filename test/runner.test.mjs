import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { execute, runOnce, validate } from '../runner.mjs'
import { service } from '../server.mjs'

const agent = [
  process.execPath,
  '-e',
  `
  const fs = require('node:fs')
  const input = fs.readFileSync(0,'utf8')
  if (!input.includes('play') || !input.includes('larger')) process.exit(2)
  fs.writeFileSync('player.css', '.play { width: 82px; }\\n')
  fs.writeFileSync('other.txt', 'unrelated changes must stay in the temporary clone')
  fs.writeFileSync('new-file.txt','also unrelated')
`,
]
const testPlayer = [
  process.execPath,
  '-e',
  `
  const fs = require('node:fs')
  if (fs.readFileSync('other.txt','utf8') !== 'keep' || fs.existsSync('new-file.txt') ||
      !fs.readFileSync('player.css','utf8').includes('82px')) process.exit(1)
`,
]
const task = () => ({ id: randomUUID(), markdown: 'Please make play larger' })
function project(t) {
  const root = mkdtempSync(join(tmpdir(), 'pt-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const repo = join(root, 'my app')
  mkdirSync(repo)
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
  git('init', '-q', '-b', 'main')
  writeFileSync(join(repo, 'player.css'), '.play { width: 62px; }\n')
  writeFileSync(join(repo, 'other.txt'), 'keep')
  git('add', '.')
  git('-c', 'user.name=Tests', '-c', 'user.email=tests@localhost', 'commit', '-qm', 'Initial app')
  return {
    git,
    root,
    config: {
      repo,
      base: 'main',
      mode: 'branch',
      files: ['player.css'],
      agent,
      test: testPlayer,
      service: 'http://127.0.0.1:4178',
    },
  }
}

test('only approved UI file contents enter a new branch, base stays unchanged', async (t) => {
  const { git, config } = project(t)
  const job = task()
  const result = await execute(config, job)
  assert.equal(result.status, 'branch')
  assert.match(git('show', 'HEAD:player.css'), /62px/)
  assert.match(git('show', 'pixotap/' + job.id + ':player.css'), /82px/)
  assert.equal(git('diff', '--name-only', 'main', 'pixotap/' + job.id), 'player.css')
  assert.equal(git('status', '--porcelain'), '')
})
test('failed test, dirty branch and unsafe path cannot land changes', async (t) => {
  const { git, config } = project(t)
  const before = git('rev-parse', 'HEAD')
  assert.throws(() => validate({ ...config, files: ['../app.css'] }))
  assert.throws(() => validate({ ...config, passEnv: ['PIXOTAP_ADMIN_TOKEN'] }))
  await assert.rejects(
    execute({ ...config, mode: 'fast-forward', test: [process.execPath, '-e', 'process.exit(1)'] }, task()),
    /did not pass/,
  )
  assert.equal(git('branch', '--list', 'pixotap/*'), '')
  writeFileSync(join(config.repo, 'other.txt'), 'unsaved work')
  await assert.rejects(execute(config, task()), /clean/)
  assert.equal(git('rev-parse', 'HEAD'), before)
  assert.equal(readFileSync(join(config.repo, 'other.txt'), 'utf8'), 'unsaved work')
})
test('automatic queue to runner to tested local fast-forward, once only', async (t) => {
  const { git, root, config } = project(t)
  const runnerToken = randomUUID()
  const { server, store } = service({
    dir: join(root, 'db'),
    adminToken: randomUUID(),
    runnerToken,
    delay: 1000,
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  config.mode = 'fast-forward'
  config.service = 'http://127.0.0.1:' + server.address().port
  store.toggle(true)
  store.submit({
    id: randomUUID(),
    page: '/player',
    viewport: { width: 380, height: 720 },
    notes: [{ target: 'play', text: 'make the play control larger', rect: [0.2, 0.2, 0.1, 0.1] }],
  })
  assert.equal(await runOnce(config, runnerToken), null)
  store.clock = () => Date.now() + 2000
  store.tick()
  const result = await runOnce(config, runnerToken)
  assert.equal(result.status, 'applied')
  assert.equal(store.state().history[0].status, 'applied')
  assert.match(git('show', 'main:player.css'), /82px/)
  assert.equal(await runOnce(config, runnerToken), null)
})

test('transient completion failures never repeat the claim or run the agent again', async (t) => {
  const { git, root, config } = project(t)
  const runnerToken = randomUUID()
  const { server, store } = service({ dir: join(root, 'db'), adminToken: randomUUID(), runnerToken })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  config.service = 'http://127.0.0.1:' + server.address().port
  store.submit({
    id: randomUUID(),
    page: '/player',
    viewport: { width: 390, height: 780 },
    notes: [{ target: 'play', text: 'make play larger', rect: [0.3, 0.1, 0.2, 0.2] }],
  })
  const { revision, pending } = store.state()
  const id = store.decide({ action: 'approve', ids: [pending[0].id], revision })
  const original = globalThis.fetch
  let claims = 0
  const reports = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/claim')) claims++
    if (url.endsWith('/complete')) {
      reports.push(options.body)
      if (reports.length === 1) return new Response('', { status: 503 })
      if (reports.length === 2) {
        const saved = await original(url, options)
        assert.equal(saved.status, 200)
        await saved.text()
        throw new TypeError('connection closed after commit')
      }
    }
    return original(url, options)
  })
  const result = await runOnce(config, runnerToken)
  assert.equal(result.status, 'branch')
  assert.equal(claims, 1)
  assert.equal(reports.length, 3)
  assert.equal(new Set(reports).size, 1)
  assert.equal(store.batch(id).result, result.result)
  assert.equal(store.batch(id).status, 'branch')
  assert.equal(git('rev-list', '--count', 'main..pixotap/' + id), '1')
  assert.equal(store.claim(), null)
})
