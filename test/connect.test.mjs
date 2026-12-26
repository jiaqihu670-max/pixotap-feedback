import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { service } from '../server.mjs'
import { kitFiles } from '../lib/kit.mjs'

const run = (cwd, cmd, ...args) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20000 }).trim()
function fixture(t, cleanup) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-connect-'))
  t.after(() => {
    cleanup?.()
    rmSync(dir, { recursive: true, force: true })
  })
  return dir
}
async function getKit(t, dir) {
  const { server } = service({ dir: join(dir, 'inbox'), demo: true })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const origin = 'http://127.0.0.1:' + server.address().port
  const guide = await (await fetch(origin + '/connect.md')).text()
  assert.match(guide, /\/feedback-kit\.tar\.gz/)
  const res = await fetch(origin + '/feedback-kit.tar.gz')
  assert.equal(res.status, 200)
  const bundle = join(dir, 'feedback.tar.gz')
  writeFileSync(bundle, Buffer.from(await res.arrayBuffer()))
  const names = run(dir, 'tar', '-tzf', bundle).split('\n')
  assert.deepEqual(names.sort(), [...kitFiles].sort())
  assert.ok(!names.some((name) => /sqlite|\.env|\.codex-local|runner\.local|^\.git\//.test(name)))
  const kit = join(dir, 'tools')
  mkdirSync(kit)
  run(kit, 'tar', '-xzf', bundle)
  return kit
}

test('downloaded kit provisions a real isolated Git worktree, receives and merges reports and runs only after approval', async (t) => {
  let stop
  const dir = fixture(t, () => stop?.())
  const kit = await getKit(t, dir)
  const repo = join(dir, '项目 甲')
  mkdirSync(repo)
  const git = (...args) => run(repo, 'git', ...args)
  git('init', '-qb', 'main')
  writeFileSync(
    join(repo, 'index.html'),
    '<html><body><!-- pixotap.js --><button data-pixotap="save">Save</button></body></html>\n',
  )
  git('add', 'index.html')
  git('-c', 'user.name=Test', '-c', 'user.email=example@localhost', 'commit', '-qm', 'fixture')
  const before = git('rev-parse', 'HEAD')
  const agent = [
    process.execPath,
    '-e',
    `const fs=require('node:fs')
 if(!fs.readFileSync(0,'utf8').includes('Save'))process.exit(2)
 const old=fs.readFileSync('index.html','utf8')
 fs.writeFileSync('index.html',old.replace('<button','<button style="font-size:20px"'))`,
  ]
  const check = [
    process.execPath,
    '-e',
    `const html=require('node:fs').readFileSync('index.html','utf8')
 if(!html.includes('font-size:20px')||!html.includes('/pixotap.js'))process.exit(2)`,
  ]
  const cli = (...args) => run(dir, process.execPath, join(kit, 'connect.mjs'), '--repo', repo, ...args)
  const connection = JSON.parse(
    cli('--entry', 'index.html', '--agent', JSON.stringify(agent), '--test', JSON.stringify(check)),
  )
  stop = () => {
    try {
      cli('--stop')
    } catch {
      /* already stopped */
    }
  }
  const { service: origin } = connection
  assert.equal(JSON.parse(cli()).service, origin)
  const installed = readFileSync(join(repo, 'index.html'), 'utf8')
  assert.equal(installed.match(/\/pixotap\.js/g).length, 1)
  // A reference to the expected service in a comment must not hide a different active service.
  const other = installed.replace(origin, 'https://other.example').replace('<!-- ', '<!-- ' + origin + '/')
  writeFileSync(join(repo, 'index.html'), other)
  assert.throws(() => cli(), /another service/)
  assert.equal(readFileSync(join(repo, 'index.html'), 'utf8'), other)
  writeFileSync(join(repo, 'index.html'), installed)
  const call = (path, body) =>
    fetch(origin + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-PixoTap': 'author', Connection: 'close' },
      body: JSON.stringify(body),
    })
  const state = () => call('admin/state').then((r) => r.json())
  for (const text of ['Save button too small', 'Make Save larger']) {
    const res = await call('feedback', {
      id: randomUUID(),
      page: '/notes',
      viewport: { width: 800, height: 600 },
      notes: [{ target: 'save', rect: [0, 0, 0.1, 0.1], text }],
    })
    assert.equal(res.status, 201)
  }
  const s = await state()
  assert.equal(s.pending.length, 1)
  assert.equal(s.summary.reports, 2)
  assert.equal(s.history.length, 0)
  assert.equal((await call('admin/mode', { automatic: true, confirm: 'auto', runner: true })).status, 409)
  assert.equal(git('branch', '--list', 'pixotap/*'), '')
  assert.equal(
    (await call('admin/decide', { action: 'approve', revision: s.revision, ids: [s.pending[0].id] })).status,
    200,
  )
  let job
  for (let i = 0; i < 100; i++) {
    job = (await state()).history[0]
    if (!['ready', 'running'].includes(job.status)) break
    await wait(100)
  }
  assert.equal(job.status, 'branch', job.result)
  assert.match(git('show', 'pixotap/' + job.id + ':index.html'), /20px/)
  assert.equal(git('rev-parse', 'HEAD'), before)
  cli('--stop')
  assert.equal(JSON.parse(cli()).service, origin)
  assert.equal((await state()).history[0].id, job.id)
  assert.equal(git('branch', '--list', 'pixotap/*').split('\n').length, 1)
  cli('--stop')
})

test('an approval-only server rejects automatic mode even when the remote worker is enabled', async (t) => {
  const dir = fixture(t)
  const { server, store } = service({ dir, runnerToken: randomUUID(), requireApproval: true })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  assert.equal((await (await fetch(base + '/api/config')).json()).requireApproval, true)
  const res = await fetch(base + '/api/admin/mode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-PixoTap': 'author' },
    body: JSON.stringify({ automatic: true, runner: true, confirm: 'auto' }),
  })
  assert.equal(res.status, 409)
  assert.equal(store.state().automatic, false)
})

test('public guide, README and local dashboards distribute one pinned, portable prompt', async (t) => {
  const { download, prompt, repository, version } = await import('../docs/install.js')
  const source = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
  assert.equal(version, JSON.parse(source('package.json')).version)
  assert.ok(
    prompt.includes(repository) && prompt.includes('v' + version) && prompt.includes('docs/CONNECT.md'),
  )
  assert.doesNotMatch(prompt, /127\.0\.0\.1|localhost|随附源码|\/Users\//)
  assert.ok(source('README.zh-CN.md').includes('> ' + prompt))
  assert.ok(source('docs/CONNECT.md').includes(download))
  assert.ok(source('docs/index.html').includes(download))
  assert.deepEqual(
    readFileSync(new URL('../docs/pixotap.png', import.meta.url)),
    readFileSync(new URL('../web/pixotap.png', import.meta.url)),
  )
  const dir = fixture(t)
  const { server } = service({ dir, demo: true })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const result = await fetch('http://127.0.0.1:' + server.address().port + '/install.js')
  assert.match(result.headers.get('content-type'), /^text\/javascript/)
  assert.equal(await result.text(), source('docs/install.js'))
})
