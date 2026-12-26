// Project setup for coding assistants. Only explicit local CLI arguments can select a repo or commands.
import { execFileSync, spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { basename, join, sep } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { checkLogin, configuration, launch } from './codex.mjs'
import { authorKey, privateDirectory } from './lib/author.mjs'
import { check } from './lib/plan.mjs'
import { validate } from './runner.mjs'

const root = import.meta.dirname
const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const write = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 })
const parse = (value) => value && JSON.parse(value)
const options = {
  repo: { type: 'string' },
  entry: { type: 'string' },
  files: { type: 'string' },
  test: { type: 'string' },
  agent: { type: 'string' },
  open: { type: 'boolean' },
  stop: { type: 'boolean' },
  serve: { type: 'string' },
}

function privateHome(home) {
  const base = join(root, '.codex-local', 'connections')
  check(
    home === join(base, basename(home)) && /^[a-f0-9]{24}$/.test(basename(home)),
    'Unexpected connection directory',
  )
  privateDirectory(join(root, '.codex-local'), true)
  privateDirectory(base, true)
  privateDirectory(home)
}

const authorHeaders = (token) => ({ 'X-PixoTap': 'author', Authorization: 'Bearer ' + token })

async function newOrigin() {
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  await new Promise((done) => probe.close(done))
  return 'http://127.0.0.1:' + port
}
async function online(record, token) {
  check(/^http:\/\/127\.0\.0\.1:\d+$/.test(record.service), 'Expected a local feedback service')
  const config = async (headers) => {
    const res = await fetch(record.service + '/api/config', {
      headers,
      signal: AbortSignal.timeout(1500),
      redirect: 'error',
    })
    check(res.ok, 'Unexpected service on the configured port')
    return res.json()
  }
  // Probe without credentials before sending anything to a previously allocated port.
  let info
  try {
    info = await config()
  } catch (e) {
    if (e.cause?.code === 'ECONNREFUSED' || e.cause?.code === 'ECONNRESET') return false
    throw e
  }
  check(
    info.login === true && info.codex === null && info.instance === record.instance,
    'Wrong service or unprotected worker. Stop the previous worker before connecting.',
  )
  const verified = await config(authorHeaders(token))
  check(verified.codex?.instance === record.instance, 'Worker rejected this author.key')
  return true
}

function running(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    if (err.code === 'ESRCH') return false
    throw err
  }
}

async function openDashboard(service, token) {
  const opener = { darwin: '/usr/bin/open', linux: '/usr/bin/xdg-open' }[process.platform]
  check(opener && existsSync(opener), 'Open the dashboard manually on this platform')
  const response = await fetch(service + '/api/admin/ticket', {
    method: 'POST',
    headers: { ...authorHeaders(token), 'Content-Type': 'application/json' },
    body: '{}',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  check(response.ok, 'Could not open an author session')
  const { ticket } = await response.json()
  check(typeof ticket === 'string' && /^[0-9a-f]{64}$/.test(ticket), 'Invalid author ticket')
  try {
    execFileSync(opener, [service + '/#authorize=' + ticket], { stdio: 'ignore', timeout: 10000 })
  } catch {
    // The original process error includes the arguments, including the sign-in ticket.
    throw new Error('Could not launch the default browser')
  }
}
function widget(dir, entry, service, option) {
  if (!entry) return
  const html = join(dir, entry)
  check(
    realpathSync(html) === html && html.startsWith(dir + sep) && !entry.split('/').includes('..'),
    'Choose a regular HTML entry in the application',
  )
  execFileSync(
    process.execPath,
    [
      join(root, 'install-widget.mjs'),
      html,
      '--service',
      service,
      '--require-service',
      ...(option ? [option] : []),
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  )
}

function settings(home, record) {
  const session = configuration(home, record)
  session.config.service = record.service
  if (record.agent) session.config.agent = record.agent
  validate(session.config)
  session.dir = join(home, 'data')
  session.codex.project = basename(record.project)
  session.codex.instance = record.instance
  session.codex.agentLabel = record.agent ? '编程助手' : 'Codex'
  return session
}
async function prepare(project, home, values) {
  const entry = values.entry
  const files = parse(values.files) || (entry ? [entry] : [])
  const test = parse(values.test)
  const agent = parse(values.agent)
  const service = await newOrigin()
  const base = 'pixotap-base-' + randomUUID().slice(0, 12)
  const repo = join(home, 'checkout')
  const record = {
    project,
    repo,
    base,
    entry,
    files,
    test,
    mode: 'branch',
    service,
    agent,
    instance: randomUUID(),
  }
  validate({ ...record, agent: agent || ['codex'] })
  if (!agent) checkLogin()
  check(!entry || files.includes(entry), 'Include --entry in the explicit --files list')
  git(project, 'ls-files', '--error-unmatch', '--', ...files)
  check(
    !git(project, 'status', '--porcelain', '--', ...files),
    'UI files have pending changes. Preserve them and choose a clean approved Git baseline.',
  )
  const head = git(project, 'rev-parse', 'HEAD')
  const branch = git(project, 'branch', '--show-current')
  widget(project, entry, service, '--dry-run')
  // The runner needs a clean, dedicated checkout. Local jobs publish branches in this same Git repository.
  git(project, 'worktree', 'add', '--quiet', '-b', base, '--', repo, head)
  try {
    widget(repo, entry, service)
    if (entry && git(repo, 'status', '--porcelain', '--', entry)) {
      git(repo, 'add', '--', entry)
      git(
        repo,
        '-c',
        'user.name=PixoTap Feedback',
        '-c',
        'user.email=pixotap@localhost',
        'commit',
        '-qm',
        'Connect local feedback widget',
        '--',
        entry,
      )
    }
    settings(home, record)
    // Only the first connection may modify the application. A subsequent --open
    // can be run after switching branches or replacing the local widget for production.
    check(
      git(project, 'rev-parse', 'HEAD') === head &&
        git(project, 'branch', '--show-current') === branch &&
        !git(project, 'status', '--porcelain', '--', ...files),
      'The project changed during setup. Review the current branch and retry.',
    )
    const file = join(home, 'project.json')
    writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
    try {
      widget(project, entry, service)
    } catch (err) {
      unlinkSync(file)
      throw err
    }
    return record
  } catch (err) {
    // Only the checkout and branch created by this invocation are eligible for rollback.
    git(project, 'worktree', 'remove', '--force', '--', repo)
    git(project, 'branch', '-D', base)
    throw err
  }
}
async function main() {
  process.umask(0o077)
  const { values } = parseArgs({ options })
  check(!(values.open && values.stop), 'Choose --open or --stop')
  if (values.serve) {
    const home = values.serve
    privateHome(home)
    const record = read(join(home, 'project.json'))
    return launch({ ...settings(home, record), adminToken: authorKey(join(home, 'author.key')) })
  }
  check(values.repo, 'Expected --repo PATH. First launch also needs --test JSON and --entry or --files.')
  const project = realpathSync(values.repo)
  check(realpathSync(git(project, 'rev-parse', '--show-toplevel')) === project, 'Choose a Git project root')
  check(
    root !== project && !root.startsWith(project + sep),
    'Keep the feedback kit outside the app repository',
  )
  const key = createHash('sha256').update(project).digest('hex').slice(0, 24)
  const home = join(root, '.codex-local', 'connections', key)
  const file = join(home, 'project.json')
  const pidfile = join(home, 'worker.pid')
  if (values.stop) check(existsSync(file), 'No local connection for this project')
  privateHome(home)
  const record = existsSync(file) ? read(file) : await prepare(project, home, values)
  check(record.project === project, 'Unexpected project configuration')
  const authorKeyFile = join(home, 'author.key')
  const token = authorKey(authorKeyFile, true)
  const active = await online(record, token)
  if (values.stop) {
    if (active) {
      const pid = read(pidfile)
      check(Number.isSafeInteger(pid) && pid > 1, 'Invalid local worker pid')
      const state = await fetch(record.service + '/api/admin/state', {
        headers: authorHeaders(token),
        redirect: 'error',
      }).then((r) => r.json())
      check(
        !state.history.some((b) => ['ready', 'running'].includes(b.status)),
        'Wait for approved tasks to finish before stopping',
      )
      process.kill(pid, 'SIGTERM')
      // Once shutdown begins, the listener may disappear between the two authentication requests.
      for (let i = 0; i < 40 && running(pid); i++) await wait(100)
      check(!running(pid), 'Worker is still stopping')
    }
    return console.log('Stopped', record.service)
  }
  for (const opt of ['entry', 'files', 'test', 'agent']) {
    if (values[opt] !== undefined)
      check(
        JSON.stringify(record[opt]) === JSON.stringify(opt === 'entry' ? values[opt] : parse(values[opt])),
        'Project already configured with a different ' + opt + '. Review ' + file,
      )
  }
  // Validate the current checkout before spawning a worker. Never reinstall on restart.
  widget(project, record.entry, record.service, '--check-installed')
  let child
  try {
    if (!active) {
      if (!record.agent) checkLogin()
      settings(home, record)
      const log = openSync(join(home, 'worker.log'), 'a', 0o600)
      try {
        child = spawn(process.execPath, [import.meta.filename, '--serve', home], {
          detached: true,
          cwd: root,
          stdio: ['ignore', log, log],
        })
        await once(child, 'spawn')
        child.unref()
      } finally {
        closeSync(log)
      }
      for (let i = 0; i < 80 && child.exitCode === null && !(await online(record, token)); i++)
        await wait(100)
      check(
        child.exitCode === null && (await online(record, token)),
        'Worker did not start. Check ' + join(home, 'worker.log'),
      )
      write(pidfile, child.pid)
    }
    if (values.open) await openDashboard(record.service, token)
  } catch (error) {
    // The previously active service may belong to an existing author session.
    // Stop only a worker spawned by this invocation, using its graceful shutdown.
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM')
      for (let i = 0; i < 40 && running(child.pid); i++) await wait(100)
    }
    throw error
  }
  console.log(
    JSON.stringify(
      {
        project,
        service: record.service,
        dashboard: record.service + '/#review',
        widget: record.service + '/pixotap.js',
        mode: 'author-approval',
        assistant: record.agent ? 'custom' : 'Codex',
        base: record.base,
        files: record.files,
        configuration: file,
        authorKeyFile,
      },
      null,
      2,
    ),
  )
}
main().catch((err) => {
  console.error(err.message)
  process.exitCode = 1
})
