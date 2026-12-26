import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { service } from '../server.mjs'

const secret = randomUUID()
const runnerToken = randomUUID()
const codex = { project: 'Owner dashboard', instance: randomUUID(), files: ['Example.swift'] }
const report = () => ({
  id: randomUUID(),
  page: '/app',
  version: '1',
  viewport: { width: 800, height: 600 },
  notes: [{ target: 'title', text: 'Increase the text size', rect: [0.1, 0.3, 0.2, 0.1] }],
})
const author = { 'X-PixoTap': 'author' }
const bearer = (token) => ({ ...author, authorization: 'Bearer ' + token })
const owner = bearer(secret)
const runner = bearer(runnerToken)

async function setup(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-author-'))
  const { server } = service({ dir, adminToken: secret, runnerToken, codex, ...options })
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    rmSync(dir, { recursive: true, force: true })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const call = (path, headers, body) =>
    fetch(url + '/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined,
    })
  const issue = async () => {
    const response = await call('admin/ticket', owner, null)
    assert.equal(response.status, 200)
    const { ticket } = await response.json()
    assert.match(ticket, /^[a-f0-9]{64}$/)
    return ticket
  }
  return { call, issue, url }
}

test('feedback senders can submit without seeing the project, reading the inbox or approving work', async (t) => {
  const { call, url } = await setup(t)
  assert.equal((await call('feedback', {}, report())).status, 201)
  const state = await (await call('admin/state', owner)).json()
  assert.equal(state.pending.length, 1)
  const approval = { revision: state.revision, action: 'approve', ids: [state.pending[0].id] }
  for (const headers of [author, runner, bearer(randomUUID())]) {
    assert.deepEqual(await (await call('config', headers)).json(), {
      demo: false,
      login: true,
      url,
      requireApproval: true,
      instance: codex.instance,
      codex: null,
    })
    assert.equal((await call('admin/state', headers)).status, 401)
    assert.equal((await call('admin/decide', headers, approval)).status, 401)
    assert.equal((await call('admin/ticket', headers, {})).status, 401)
  }
  assert.deepEqual(await (await call('runner/claim', runner, {})).json(), { job: null })
  assert.deepEqual((await (await call('config', owner)).json()).codex, codex)
})

test('local author tickets are single-use, sessions can review and approve but cannot mint tickets or run jobs', async (t) => {
  const { call, issue, url } = await setup(t)
  const ticket = await issue()
  const redeem = () => call('author/redeem', { ...author, origin: url }, { ticket })
  assert.equal((await call('admin/state', bearer(ticket))).status, 401)
  assert.equal((await call('author/redeem', author, { ticket: secret })).status, 401)
  assert.equal((await call('author/redeem', {}, { ticket })).status, 403)
  const results = await Promise.all([redeem(), redeem()])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 401])
  const { token } = await results.find((r) => r.ok).json()
  assert.match(token, /^[a-f0-9]{64}$/)
  assert.notEqual(token, ticket)
  const session = bearer(token)
  assert.deepEqual((await (await call('config', session)).json()).codex, codex)
  assert.equal((await call('admin/ticket', session, {})).status, 403)
  assert.equal((await call('runner/claim', session, {})).status, 401)
  assert.equal((await call('feedback', {}, report())).status, 201)
  const { revision, pending } = await (await call('admin/state', session)).json()
  assert.equal(
    (await call('admin/decide', session, { revision, action: 'approve', ids: [pending[0].id] })).status,
    200,
  )
  assert.ok((await (await call('runner/claim', runner, {})).json()).job)
  assert.equal((await call('admin/logout', session, null)).status, 200)
  assert.equal((await call('admin/state', session)).status, 401)
  assert.equal((await (await call('config', session)).json()).codex, null)
  assert.equal((await call('admin/state', owner)).status, 200)
})

test('local authorization rejects cross-origin or proxied requests, hosted mode keeps manual sign-in', async (t) => {
  const { call, issue } = await setup(t)
  const ticket = await issue()
  for (const extra of [
    { origin: 'https://app.example' },
    { forwarded: 'for=127.0.0.1' },
    { 'X-Forwarded-Proto': 'https' },
  ]) {
    assert.equal((await call('config', { ...owner, ...extra })).status, 403)
    assert.equal((await call('admin/ticket', { ...owner, ...extra }, {})).status, 403)
    assert.equal((await call('author/redeem', { ...author, ...extra }, { ticket })).status, 403)
    assert.equal((await call('admin/state', { ...owner, ...extra })).status, 403)
  }
  const hosted = await setup(t, { codex: null, publicUrl: 'https://feedback.example' })
  assert.equal((await hosted.call('admin/ticket', owner, {})).status, 403)
  assert.equal((await hosted.call('author/redeem', author, { ticket })).status, 403)
  assert.equal((await hosted.call('admin/state', { ...owner, 'X-Forwarded-Proto': 'https' })).status, 200)
})

test('author tickets and tab sessions expire on the server', async (t) => {
  const { call, issue } = await setup(t)
  const now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const ticket = await issue()
  Date.now.mock.mockImplementation(() => now + 60_000)
  assert.equal((await call('author/redeem', author, { ticket })).status, 401)
  const { token } = await (await call('author/redeem', author, { ticket: await issue() })).json()
  assert.equal((await call('admin/state', bearer(token))).status, 200)
  Date.now.mock.mockImplementation(() => now + 60_000 + 8 * 60 * 60_000)
  assert.equal((await call('admin/state', bearer(token))).status, 401)
})

test('embedding the service programmatically cannot accidentally create an open dashboard', () => {
  assert.throws(() => service({}), /author key/)
  assert.throws(() => service({ runnerToken, codex }), /author key/)
  assert.throws(() => service({ runnerToken, codex, playerDemo: true }), /author key/)
  assert.throws(() => service({ adminToken: '' }), /author key/)
})
