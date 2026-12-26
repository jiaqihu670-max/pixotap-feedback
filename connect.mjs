// Project setup for coding assistants. Only explicit local CLI arguments can select a repo or commands.
import { execFileSync, spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { basename, join, sep } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { checkLogin, configuration, launch } from './codex.mjs'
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
  stop: { type: 'boolean' },
  serve: { type: 'string' },
}

async function newOrigin() {
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  await new Promise((done) => probe.close(done))
  return 'http://127.0.0.1:' + port
}
async function online(record) {
  try {
    const res = await fetch(record.service + '/api/config', {
      signal: AbortSignal.timeout(1000),
      redirect: 'error',
    })
    return (await res.json()).codex?.instance === record.instance
  } catch {
    return false
  }
}
function widget(dir, entry, service, dry = false) {
  if (!entry) return
  const html = join(dir, entry)
  check(
    realpathSync(html) === html && html.startsWith(dir + sep) && !entry.split('/').includes('..'),
    'Choose a regular HTML entry in the application',
  )
  const source = readFileSync(html, 'utf8')
  if (/pixotap\.js/i.test(source))
    check(
      source.includes(service + '/pixotap.js'),
      'Existing widget belongs to another service. Keep it intact and check its origin.',
    )
  execFileSync(
    process.execPath,
    [join(root, 'install-widget.mjs'), html, '--service', service, ...(dry ? ['--dry-run'] : [])],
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
  widget(project, entry, service, true)
  // The runner needs a clean, dedicated checkout. Local jobs publish branches in this same Git repository.
  git(project, 'worktree', 'add', '--quiet', '-b', base, '--', repo, 'HEAD')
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
    write(join(home, 'project.json'), record)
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
  if (values.serve) {
    const home = realpathSync(values.serve)
    const record = read(join(home, 'project.json'))
    return launch(settings(home, record))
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
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const record = existsSync(file) ? read(file) : await prepare(project, home, values)
  check(record.project === project, 'Unexpected project configuration')
  const active = await online(record)
  if (values.stop) {
    if (active) {
      const pid = read(pidfile)
      check(Number.isSafeInteger(pid) && pid > 1, 'Invalid local worker pid')
      const state = await fetch(record.service + '/api/admin/state', {
        headers: { 'X-PixoTap': 'author' },
        redirect: 'error',
      }).then((r) => r.json())
      check(
        !state.history.some((b) => ['ready', 'running'].includes(b.status)),
        'Wait for approved tasks to finish before stopping',
      )
      process.kill(pid, 'SIGTERM')
      for (let i = 0; i < 40 && (await online(record)); i++) await wait(100)
      check(!(await online(record)), 'Worker is still stopping')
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
  if (!active) {
    if (!record.agent) checkLogin()
    settings(home, record)
    const log = openSync(join(home, 'worker.log'), 'a', 0o600)
    const child = spawn(process.execPath, [import.meta.filename, '--serve', home], {
      detached: true,
      cwd: root,
      stdio: ['ignore', log, log],
    })
    closeSync(log)
    child.unref()
    for (let i = 0; i < 80 && child.exitCode === null && !(await online(record)); i++) await wait(100)
    check(
      child.exitCode === null && (await online(record)),
      'Worker did not start. Check ' + join(home, 'worker.log'),
    )
    write(pidfile, child.pid)
  }
  widget(project, record.entry, record.service)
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
