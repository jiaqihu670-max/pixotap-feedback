// Local, author-approved Codex session. No persistent runner secret or public listener.
import { execFileSync } from 'node:child_process'
import { randomBytes, createHash } from 'node:crypto'
import { once } from 'node:events'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  mkdtempSync,
  rmSync,
} from 'node:fs'
import { createServer } from 'node:http'
import { basename, join, resolve, sep } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { service } from './server.mjs'
import { runOnce, validate } from './runner.mjs'
import { localAuthor, privateDirectory } from './lib/author.mjs'
import { check } from './lib/plan.mjs'
import { commandFor, gitPath } from './lib/platform.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const origin = 'http://127.0.0.1:4178'
const preview = 'http://127.0.0.1:4191/'
const agent = [
  'codex',
  'exec',
  '--sandbox',
  'workspace-write',
  '--ephemeral',
  '--ignore-user-config',
  '--no-read-memories',
  '--no-subagents',
  '--web-search',
  'disabled',
  '-',
]
const git = (cwd, ...args) =>
  execFileSync(commandFor(['git'])[0], args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()

// Initialize exactly once. Reopening the launcher never overwrites the user's approved changes.
export function initPlayer(home) {
  const repo = join(home, 'player')
  if (!existsSync(repo)) {
    mkdirSync(home, { recursive: true, mode: 0o700 })
    const seed = mkdtempSync(join(home, 'init-'))
    try {
      for (const name of ['app.css', 'player.js', 'icons.js', 'index.html', 'start.js', 'verify.mjs']) {
        const source = ['app.css', 'player.js', 'icons.js'].includes(name) ? 'web' : 'examples/player'
        copyFileSync(join(root, source, name), join(seed, name))
      }
      execFileSync(process.execPath, ['verify.mjs'], { cwd: seed })
      git(seed, 'init', '-q', '-b', 'local-preview')
      git(seed, 'add', '.')
      git(
        seed,
        '-c',
        'user.name=PixoTap Feedback',
        '-c',
        'user.email=pixotap@localhost',
        'commit',
        '-qm',
        'Start local player preview',
      )
      renameSync(seed, repo)
    } finally {
      rmSync(seed, { recursive: true, force: true })
    }
  }
  return {
    repo,
    base: 'local-preview',
    mode: 'fast-forward',
    files: ['app.css', 'player.js'],
    test: [process.execPath, 'verify.mjs'],
  }
}

export function configuration(home, project) {
  const selected = project || initPlayer(home)
  const { base, mode, test, timeoutSeconds } = selected
  const files = Array.isArray(selected.files) ? selected.files.map((file) => gitPath(file)) : selected.files
  const repo = realpathSync.native(selected.repo)
  const config = { repo, base, mode, files, test, timeoutSeconds, service: origin, agent, quiet: true }
  validate(config)
  check(
    realpathSync.native(git(repo, 'rev-parse', '--show-toplevel')) === repo,
    'Choose a Git repository root',
  )
  check(
    git(repo, 'branch', '--show-current') === base && !git(repo, 'status', '--porcelain'),
    'Check out the configured branch with a clean working tree',
  )
  git(repo, 'ls-files', '--error-unmatch', '--', ...files)
  // Keep approvals separate even if the next launch points at another checkout or policy.
  const id = createHash('sha256')
    .update(JSON.stringify([repo, base, mode, files, test]))
    .digest('hex')
    .slice(0, 24)
  const codex = {
    project: project ? basename(repo) : 'Forest Radio',
    base,
    mode,
    files,
    preview: project ? null : preview,
  }
  return { config, codex, dir: join(home, project ? id : 'player-data') }
}

export function playerServer(repo) {
  const types = new Map([
    ['/index.html', 'text/html'],
    ['/app.css', 'text/css'],
    ['/player.js', 'text/javascript'],
    ['/icons.js', 'text/javascript'],
    ['/start.js', 'text/javascript'],
  ])
  return createServer((req, res) => {
    if (req.headers.host !== new URL(preview).host || req.method !== 'GET') return res.writeHead(403).end()
    const path = req.url.split('?')[0]
    const name = path === '/' ? '/index.html' : path
    if (!types.has(name)) return res.writeHead(404).end()
    try {
      const file = join(repo, name.slice(1))
      check(realpathSync(file) === file)
      const body = readFileSync(file)
      res.writeHead(200, {
        'Content-Type': types.get(name) + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
      })
      res.end(body)
    } catch {
      res.writeHead(503).end()
    }
  })
}

async function listen(server, port) {
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
}

export function checkLogin() {
  try {
    const [file, ...args] = commandFor(['codex', 'login', 'status'])
    execFileSync(file, args, { stdio: 'ignore', timeout: 15000, windowsHide: true })
  } catch {
    throw new Error('请安装 Codex CLI 并执行 codex login，然后重新启动。')
  }
}
export async function launch({ config, codex, dir, adminToken, stopRequested }) {
  const endpoint = new URL(config.service)
  check(endpoint.hostname === '127.0.0.1' && endpoint.protocol === 'http:' && endpoint.port, 'Local use only')
  const runnerToken = randomBytes(32).toString('hex')
  const { server, store } = service({
    dir,
    codex,
    runnerToken,
    adminToken,
    playerDemo: codex.preview === preview,
  })
  const player = codex.preview ? playerServer(config.repo) : null
  let stop = false
  const shutdown = () => {
    stop = true
  }
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
  try {
    if (player) await listen(player, 4191)
    await listen(server, Number(endpoint.port))
    store.markInterrupted()
    console.log(
      '作者工作台',
      config.service + '/#review',
      '· 批准后交给' + (codex.agentLabel || 'Codex') + '，按 Control+C 停止。',
    )
    console.log('本地项目', config.repo, '·', config.base, '·', config.mode)
    if (player) console.log('播放器', preview)
    while (!stop && !stopRequested?.()) {
      try {
        const result = await runOnce(config, runnerToken)
        if (result) console.log(result.status, result.result)
      } catch (err) {
        console.error('运行器未完成任务，请核对处理记录。', err.message)
      }
      if (!stop) await sleep(1200)
    }
  } finally {
    server.close()
    player?.close()
  }
}
export function localConfiguration(home, project) {
  if (!project && process.platform === 'win32') privateDirectory(home, true)
  const session = configuration(home, project)
  if (!project) return session // bundled demo only
  const repo = session.config.repo
  check(home !== repo && !home.startsWith(repo + sep), 'Keep the feedback kit outside the target checkout')
  privateDirectory(home, true)
  return { ...session, ...localAuthor(session.dir) }
}

async function main() {
  process.umask(0o077)
  const project = process.argv[2]
    ? JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''))
    : null
  checkLogin()
  const session = localConfiguration(join(root, '.codex-local'), project)
  if (session.authorKeyFile) console.log('作者密钥文件（仅本机）', session.authorKeyFile)
  await launch(session)
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((err) => {
    console.error(err.message)
    process.exitCode = 1
  })
}
