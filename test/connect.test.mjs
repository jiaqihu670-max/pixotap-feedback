import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tempDirectory } from './temp.mjs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { service } from '../server.mjs'
import { kitFiles } from '../lib/kit.mjs'

const run = (cwd, cmd, ...args) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: process.platform === 'win32' ? 60000 : 20000,
  }).trim()
function fixture(t, cleanup) {
  const dir = tempDirectory('pt-connect-')
  if (cleanup) t.after(cleanup)
  return dir
}
async function getKit(t, dir) {
  const { server } = service({ dir: join(dir, 'inbox'), demo: true })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((done) => server.close(done)))
  const origin = 'http://127.0.0.1:' + server.address().port
  const guide = await (await fetch(origin + '/connect.md')).text()
  assert.match(guide, /\/feedback-kit\.tar\.gz/)
  for (const suffix of ['Wpf.cs', 'java', 'swift']) {
    const path = 'native/PixoTapFeedback.' + suffix
    const source = await fetch(origin + '/' + path)
    assert.equal(source.status, 200)
    assert.ok(kitFiles.includes(path))
    assert.equal(await source.text(), readFileSync(new URL('../' + path, import.meta.url), 'utf8'))
  }
  assert.equal((await fetch(origin + '/native/author.key')).status, 404)
  const res = await fetch(origin + '/feedback-kit.tar.gz')
  assert.equal(res.status, 200)
  const bundle = join(dir, 'feedback.tar.gz')
  writeFileSync(bundle, Buffer.from(await res.arrayBuffer()))
  const names = run(dir, 'tar', '-tzf', bundle).split(/\r?\n/)
  assert.deepEqual(names.sort(), [...kitFiles].sort())
  assert.ok(!names.some((name) => /sqlite|\.env|\.codex-local|runner\.local|^\.git\//.test(name)))
  const kit = join(dir, 'tools')
  mkdirSync(kit)
  run(kit, 'tar', '-xzf', bundle)
  return kit
}

test('manual CLI requires an owner by default, leaves demo alone and never bootstraps a network secret', async (t) => {
  const dir = fixture(t)
  const main = fileURLToPath(new URL('../server.mjs', import.meta.url))
  const env = { PATH: process.env.PATH, PORT: '0', HOST: '127.0.0.1' }
  if (process.platform === 'win32') {
    // Preserve the Windows runtime search paths while isolating app credentials.
    for (const k of [
      'SystemRoot',
      'WINDIR',
      'ProgramFiles',
      'ProgramFiles(x86)',
      'ProgramData',
      'ComSpec',
      'PSModulePath',
      'USERPROFILE',
      'HOMEDRIVE',
      'HOMEPATH',
      'APPDATA',
      'LOCALAPPDATA',
      'TEMP',
      'TMP',
    ])
      env[k] = process.env[k]
  }
  async function launch(options, verify, ...args) {
    const child = spawn(process.execPath, [main, ...args], {
      cwd: dir,
      env: { ...env, ...options },
      timeout: process.platform === 'win32' ? 65000 : 8000,
    })
    let reason = ''
    child.stderr.on('data', (chunk) => {
      const status = /private Windows permissions \(([A-Z0-9_]+)\)/.exec(String(chunk))
      if (status) reason = ', ACL check=' + status[1]
    })
    const closed = once(child, 'close')
    const ready = args.includes('--demo')
      ? 'Local author access enabled'
      : options.PIXOTAP_ADMIN_TOKEN
        ? '/pixotap.js'
        : 'author.key'
    let output = ''
    try {
      for await (const chunk of child.stdout) {
        output += chunk
        if (!output.includes(ready)) continue
        const [origin] = output.match(/http:\/\/127\.0\.0\.1:\d+/)
        await verify(origin)
        break
      }
    } finally {
      child.kill()
      await closed
    }
    assert.ok(
      output.includes(ready),
      'CLI did not become ready, exit=' + child.exitCode + ', signal=' + child.signalCode + reason,
    )
    return output
  }
  for (const options of [{}, { PIXOTAP_DATA: 'local inbox' }]) {
    const key = join(dir, options.PIXOTAP_DATA || '.data', 'author.key')
    const output = await launch(options, async (origin) => {
      const headers = { 'X-PixoTap': 'author' }
      const state = () => fetch(origin + '/api/admin/state', { headers })
      assert.equal((await state()).status, 401)
      headers.Authorization = 'Bearer ' + readFileSync(key, 'utf8')
      assert.equal((await state()).status, 200)
    })
    assert.ok(output.includes('author.key'))
    assert.ok(!output.includes(readFileSync(key, 'utf8')))
  }
  await launch(
    {},
    async (origin) => {
      assert.equal((await (await fetch(origin + '/api/config')).json()).login, false)
    },
    '--demo',
  )
  assert.ok(!existsSync(join(dir, '.demo', 'author.key')))
  const configured = randomUUID()
  const fromEnv = await launch(
    { PIXOTAP_DATA: 'explicit', PIXOTAP_ADMIN_TOKEN: configured },
    async (origin) => {
      const headers = { 'X-PixoTap': 'author', Authorization: 'Bearer ' + configured }
      assert.equal((await fetch(origin + '/api/admin/state', { headers })).status, 200)
    },
  )
  assert.ok(!fromEnv.includes(configured))
  assert.ok(!existsSync(join(dir, 'explicit', 'author.key')))
  for (const options of [{ PIXOTAP_URL: 'https://feedback.example.org' }, { HOST: 'localhost' }]) {
    assert.throws(
      () =>
        execFileSync(process.execPath, [main], {
          cwd: dir,
          env: { ...env, PIXOTAP_DATA: 'network', ...options },
          stdio: 'pipe',
          timeout: 3000,
        }),
      /Network mode/,
    )
    assert.ok(!existsSync(join(dir, 'network', 'author.key')))
  }
})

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
  // A Windows PowerShell UTF-8 file preserves JSON quotes, spaces and Unicode.
  const setupFile = join(dir, '接入 settings.json')
  writeFileSync(setupFile, '\uFEFF' + JSON.stringify({ entry: 'index.html', agent, test: check }))
  const connection = JSON.parse(cli('--setup', setupFile))
  stop = () => {
    try {
      cli('--stop')
    } catch {
      /* already stopped */
    }
  }
  const { service: origin, authorKeyFile, configuration } = connection
  assert.equal(authorKeyFile, join(dirname(configuration), 'author.key'))
  const token = readFileSync(authorKeyFile, 'utf8')
  assert.match(token, /^[a-f0-9]{64}$/)
  if (process.platform !== 'win32') {
    assert.equal(statSync(authorKeyFile).mode & 0o777, 0o600)
    assert.equal(statSync(dirname(configuration)).mode & 0o777, 0o700)
  }
  assert.ok(!JSON.stringify(connection).includes(token))
  assert.ok(!readFileSync(configuration, 'utf8').includes(token))
  assert.equal(
    JSON.parse(
      cli('--entry', 'index.html', '--agent', JSON.stringify(agent), '--test', JSON.stringify(check)),
    ).service,
    origin,
  )
  const installed = readFileSync(join(repo, 'index.html'), 'utf8')
  assert.ok(!installed.includes(token))
  assert.equal(installed.match(/\/pixotap\.js/g).length, 1)
  // A reference to the expected service in a comment must not hide a different active service.
  const other = installed.replace(origin, 'https://other.example').replace('<!-- ', '<!-- ' + origin + '/')
  writeFileSync(join(repo, 'index.html'), other)
  assert.throws(() => cli(), /another service/)
  assert.equal(readFileSync(join(repo, 'index.html'), 'utf8'), other)
  assert.equal((await fetch(origin + '/api/config')).status, 200, 'the existing worker stays available')
  writeFileSync(join(repo, 'index.html'), installed)
  const call = (path, body, key = token) =>
    fetch(origin + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-PixoTap': 'author',
        Connection: 'close',
        ...(key && { Authorization: 'Bearer ' + key }),
      },
      body: JSON.stringify(body),
    })
  const state = () => call('admin/state').then((r) => r.json())
  const guest = await (await call('config', undefined, null)).json()
  assert.equal(guest.login, true)
  assert.equal(guest.codex, null)
  assert.equal(guest.instance, (await (await call('config')).json()).codex.instance)
  assert.equal((await call('admin/state', undefined, null)).status, 401)
  assert.equal((await call('admin/state', undefined, randomUUID())).status, 401)
  // A configured service must also authenticate its author for CLI operations.
  try {
    writeFileSync(authorKeyFile, '0'.repeat(64))
    assert.throws(() => cli(), /rejected this author.key/)
    assert.throws(() => cli('--stop'), /rejected this author.key/)
  } finally {
    writeFileSync(authorKeyFile, token)
  }
  for (const text of ['Save button too small', 'Make Save larger']) {
    const res = await call(
      'feedback',
      {
        id: randomUUID(),
        page: '/notes',
        viewport: { width: 800, height: 600 },
        notes: [{ target: 'save', rect: [0, 0, 0.1, 0.1], text }],
      },
      null,
    )
    assert.equal(res.status, 201)
  }
  const s = await state()
  assert.equal(s.pending.length, 1)
  assert.equal(s.summary.reports, 2)
  assert.equal(s.history.length, 0)
  const approval = { action: 'approve', revision: s.revision, ids: [s.pending[0].id] }
  assert.equal((await call('admin/decide', approval, null)).status, 401)
  assert.equal((await call('admin/ticket', {}, null)).status, 401)
  assert.equal((await call('admin/mode', { automatic: true, confirm: 'auto', runner: true })).status, 409)
  assert.equal(git('branch', '--list', 'pixotap/*'), '')
  assert.equal((await call('admin/decide', approval)).status, 200)
  let job
  for (let i = 0; i < (process.platform === 'win32' ? 300 : 100); i++) {
    job = (await state()).history[0]
    if (!['ready', 'running'].includes(job.status)) break
    await wait(100)
  }
  assert.equal(job.status, 'branch', job.result)
  assert.match(git('show', 'pixotap/' + job.id + ':index.html'), /20px/)
  assert.equal(git('rev-parse', 'HEAD'), before)
  cli('--stop')
  assert.equal(JSON.parse(cli()).service, origin)
  assert.equal(readFileSync(authorKeyFile, 'utf8'), token)
  assert.equal((await state()).history[0].id, job.id)
  assert.equal(git('branch', '--list', 'pixotap/*').split('\n').length, 1)
  cli('--stop')
  // A restart (including --open) is not permission to inject loopback URLs into another branch.
  const entry = join(repo, 'index.html')
  const offline = async () =>
    assert.rejects(
      fetch(origin + '/api/config', {
        signal: AbortSignal.timeout(process.platform === 'win32' ? 6000 : 1500),
      }),
      /fetch failed/,
    )
  git('switch', '-qc', 'production')
  git('restore', '--', 'index.html')
  const clean = readFileSync(entry, 'utf8')
  assert.throws(() => cli(), /widget is missing/)
  assert.equal(readFileSync(entry, 'utf8'), clean)
  assert.equal(git('status', '--porcelain'), '')
  await offline()
  writeFileSync(entry, other)
  assert.throws(() => cli(), /another service/)
  assert.equal(readFileSync(entry, 'utf8'), other)
  await offline()
  git('restore', '--', 'index.html')
  git('switch', '-q', 'main')
  writeFileSync(entry, installed)
  // Simulate a disk error after startup. The detached worker must not survive the failed command.
  const pidfile = join(dirname(configuration), 'worker.pid')
  rmSync(pidfile, { force: true })
  mkdirSync(pidfile)
  try {
    assert.throws(() => cli(), /EISDIR|EPERM|EACCES/)
    await offline()
  } finally {
    rmSync(pidfile, { recursive: true, force: true })
  }
  assert.equal(JSON.parse(cli()).service, origin)
  assert.equal((await state()).history[0].id, job.id)
  cli('--stop')
  if (process.platform !== 'win32') {
    const backup = authorKeyFile + '.saved'
    renameSync(authorKeyFile, backup)
    symlinkSync(backup, authorKeyFile)
    assert.throws(() => cli(), /author.key/)
    rmSync(authorKeyFile)
    linkSync(backup, authorKeyFile)
    assert.throws(() => cli(), /author.key/)
    rmSync(authorKeyFile)
    renameSync(backup, authorKeyFile)
    chmodSync(authorKeyFile, 0o644)
    assert.throws(() => cli(), /author.key/)
    chmodSync(authorKeyFile, 0o600)
  }
})

test('an approval-only server rejects automatic mode even when the remote worker is enabled', async (t) => {
  const dir = fixture(t)
  const adminToken = randomUUID()
  const { server, store } = service({ dir, adminToken, runnerToken: randomUUID(), requireApproval: true })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((done) => server.close(done)))
  const base = 'http://127.0.0.1:' + server.address().port
  assert.equal((await (await fetch(base + '/api/config')).json()).requireApproval, true)
  const res = await fetch(base + '/api/admin/mode', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + adminToken,
      'Content-Type': 'application/json',
      'X-PixoTap': 'author',
    },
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
  t.after(() => new Promise((done) => server.close(done)))
  const result = await fetch('http://127.0.0.1:' + server.address().port + '/install.js')
  assert.match(result.headers.get('content-type'), /^text\/javascript/)
  assert.equal(await result.text(), source('docs/install.js'))
})

test('all public guide languages use the current portable version and the same two routes', async () => {
  const { languages, promptFor, resolveLocale, repository, version } = await import('../docs/install.js')
  const { messages } = await import('../docs/languages.js')
  const { translations } = await import('../web/author-languages.js')
  assert.equal(resolveLocale(['it', 'zh-Hant-HK']), 'zh-TW')
  assert.equal(resolveLocale(['zh-Hans-TW']), 'zh-CN')
  assert.equal(resolveLocale(['it', 'fr-CA']), 'fr')
  assert.equal(resolveLocale(['unknown']), 'en')
  const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8')
  const ids = [...html.matchAll(/data-t="([^"]+)"/g)].map((m) => m[1])
  const prompts = new Set()
  for (const locale of Object.keys(languages)) {
    for (const key of [...ids, ...Object.keys(messages.en)])
      assert.ok(messages[locale][key], locale + ' ' + key)
    if (!['en', 'zh-CN'].includes(locale)) {
      assert.deepEqual(Object.keys(translations[locale]).sort(), Object.keys(translations.fr).sort())
      for (const [key, value] of Object.entries(translations[locale])) {
        assert.ok(value.trim(), locale + ' ' + key)
        const tokens = (s) => s.match(/<[^>]+>|\{branch\}|&(?:lt|gt);/g)
        assert.deepEqual(tokens(value), tokens(key))
      }
    }
    const prompt = promptFor(locale)
    prompts.add(prompt)
    assert.ok(
      prompt.includes(repository) && prompt.includes('v' + version) && prompt.includes('docs/CONNECT.md'),
    )
    assert.doesNotMatch(prompt, /127\.0\.0\.1|localhost|\/Users\/|#authorize|author\.key/)
  }
  assert.equal(prompts.size, Object.keys(languages).length)
  assert.ok(readFileSync(new URL('../README.md', import.meta.url), 'utf8').includes('> ' + promptFor('en')))
})
