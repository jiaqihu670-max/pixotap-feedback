import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { configuration, initPlayer, localConfiguration } from '../codex.mjs'
import { service } from '../server.mjs'
import { runOnce } from '../runner.mjs'

function workspace(t) {
  const home = mkdtempSync(join(tmpdir(), 'pt-codex-test-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  return home
}

test('custom Codex CLI keeps author access in the kit only, independently of the built-in demo', (t) => {
  const dir = workspace(t)
  const home = join(dir, 'kit', '.codex-local')
  const project = initPlayer(join(dir, 'target'))
  const session = localConfiguration(home, project)
  assert.equal(session.authorKeyFile, join(session.dir, 'author.key'))
  assert.ok(session.authorKeyFile.startsWith(home))
  assert.match(session.adminToken, /^[a-f0-9]{64}$/)
  assert.equal(localConfiguration(home, project).adminToken, session.adminToken)
  assert.ok(!JSON.stringify(session.config).includes(session.adminToken))
  assert.ok(!JSON.stringify(session.codex).includes(session.adminToken))
  assert.ok(!existsSync(join(project.repo, 'author.key')))
  const demo = localConfiguration(home)
  assert.equal(demo.adminToken, undefined)
  assert.ok(!existsSync(join(demo.dir, 'author.key')))
})

test('local Codex service rejects automation, waits for author, tests and persists the approved change', async (t) => {
  const home = workspace(t)
  const { config, codex, dir } = configuration(home)
  const { repo } = config
  assert.deepEqual(config.agent.slice(0, 4), ['codex', 'exec', '--sandbox', 'workspace-write'])
  assert.equal(config.agent.at(-1), '-')
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
  const initial = git('rev-parse', 'HEAD')
  assert.equal(git('remote'), '')
  const runnerToken = randomUUID()
  const adminToken = randomUUID()
  const { server, store } = service({ dir, adminToken, runnerToken, codex })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  config.service = 'http://127.0.0.1:' + server.address().port
  const call = (path, body) =>
    fetch(config.service + '/api/' + path, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + adminToken,
        'X-PixoTap': 'author',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  assert.equal((await call('admin/mode', { automatic: true, confirm: 'auto', runner: true })).status, 409)
  assert.equal(
    (
      await call('feedback', {
        id: randomUUID(),
        page: '/player',
        viewport: { width: 800, height: 500 },
        notes: [{ target: 'play', text: 'make the play button larger', rect: [0.4, 0.5, 0.1, 0.1] }],
      })
    ).status,
    201,
  )
  // Use an offline deterministic replacement only for the model call in this unit test.
  config.agent = [
    process.execPath,
    '-e',
    `const fs=require('node:fs')
  if (!fs.readFileSync(0,'utf8').includes('76px')) process.exit(2)
  fs.appendFileSync('app.css','\\n.play { width: 76px; height: 76px; }\\n')`,
  ]
  assert.equal(await runOnce(config, runnerToken), null)
  assert.equal(git('rev-parse', 'HEAD'), initial)
  const { pending, revision } = store.state()
  const id = pending[0].id
  assert.equal(
    (await call('admin/decide', { action: 'approve', ids: [id], revision, edits: { [id]: 'Use 76px' } }))
      .status,
    200,
  )
  const held = store.claim()
  assert.equal((await call('admin/retry', { id: held.id })).status, 409)
  store.markInterrupted()
  assert.equal(store.batch(held.id).status, 'failed')
  assert.equal(await runOnce(config, runnerToken), null)
  assert.equal((await call('admin/retry', { id: held.id })).status, 200)
  const result = await runOnce(config, runnerToken)
  assert.equal(result.status, 'applied')
  assert.equal(store.state().history[0].status, 'applied')
  assert.equal(git('diff', '--name-only', initial, 'HEAD'), 'app.css')
  assert.equal(await runOnce(config, runnerToken), null)
  assert.equal(configuration(home).config.repo, repo)
  assert.match(readFileSync(join(repo, 'app.css'), 'utf8'), /width: 76px/)
  const custom = { ...config, mode: 'branch', agent: ['unknown'] }
  const other = configuration(home, custom)
  assert.notEqual(other.dir, dir)
  assert.equal(other.config.agent[0], 'codex')
  assert.equal(other.codex.preview, null)
  assert.notEqual(configuration(home, { ...custom, files: ['app.css'] }).dir, other.dir)
})

test('preview validation fails closed on broken CSS, script syntax or new dependencies', (t) => {
  const {
    repo,
    test: [node, script],
  } = initPlayer(workspace(t))
  const verify = () => execFileSync(node, [script], { cwd: repo, stdio: 'ignore' })
  for (const [file, issue] of [
    ['app.css', '\n.play {'],
    ['player.js', '\nconst = broken'],
    ['app.css', '\n@import "https://example.com/x.css";'],
  ]) {
    const path = join(repo, file)
    const before = readFileSync(path, 'utf8')
    writeFileSync(path, before + issue)
    assert.throws(verify)
    writeFileSync(path, before)
  }
  verify()
})
