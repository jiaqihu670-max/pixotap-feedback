// Run separately, on an isolated machine with a disposable copy of your app.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, realpathSync, lstatSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { check } from './lib/plan.mjs'
import { commandFor, gitPath } from './lib/platform.mjs'

function environment() {
  const { PATH, HOME, USER, SystemRoot, TEMP, TMP, TMPDIR, USERPROFILE, LANG } = process.env
  const windows = {}
  if (process.platform === 'win32') {
    for (const key of [
      'APPDATA',
      'LOCALAPPDATA',
      'ProgramFiles',
      'ProgramFiles(x86)',
      'ProgramData',
      'WINDIR',
      'ComSpec',
      'PATHEXT',
      'HOMEDRIVE',
      'HOMEPATH',
      'USERNAME',
      'PROCESSOR_ARCHITECTURE',
    ])
      windows[key] = process.env[key]
  }
  return {
    ...windows,
    PATH,
    HOME,
    USER,
    SystemRoot,
    TEMP,
    TMP,
    TMPDIR,
    USERPROFILE,
    LANG,
    GIT_TERMINAL_PROMPT: '0',
    CI: '1',
  }
}
function git(cwd, ...args) {
  return execFileSync(commandFor(['git'])[0], args, {
    cwd,
    env: environment(),
    encoding: 'utf8',
    timeout: 60000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}
function command(argv, cwd, input, config) {
  return new Promise((resolve, reject) => {
    const env = environment()
    for (const name of (input && config.passEnv) || []) env[name] = process.env[name]
    const [file, ...args] = commandFor(argv)
    const child = spawn(file, args, {
      windowsHide: true,
      cwd,
      env,
      shell: false,
      // The interactive launcher must not echo raw user comments or agent output to a terminal.
      stdio: config.quiet ? ['pipe', 'ignore', 'ignore'] : ['pipe', 'inherit', 'inherit'],
      timeout: (config.timeoutSeconds || 900) * 1000,
      killSignal: 'SIGKILL',
    })
    child.stdin.on('error', (err) => {
      if (err.code !== 'EPIPE') reject(err)
    })
    child.once('error', reject)
    child.once('close', (code, signal) => {
      if (code === 0) return resolve()
      const stage = input ? 'agent' : 'test'
      reject(new Error('Command did not pass: ' + stage + ' ' + (signal || code)))
    })
    child.stdin.end(input)
  })
}

function uiFile(file) {
  if (typeof file !== 'string') return false
  const parts = file.split('/')
  if (!parts.every((part) => /^[\p{L}\p{N}_-][\p{L}\p{N}\p{M}_. -]*$/u.test(part))) return false
  const name = parts.at(-1)
  return (
    /\.(?:css|scss|html|jsx?|tsx?|vue|svelte|swift|kt|dart|[Ww]pf\.cs|a?xaml(?:\.cs)?)$/u.test(name) ||
    /^(?:PixoTapFeedback|(?:[\p{L}_][\p{L}\p{N}\p{M}_]*)?(?:Activity|Fragment))\.java$/u.test(name)
  )
}
export function validate(config) {
  const url = new URL(config.service)
  check(
    config.service === url.origin &&
      (url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))),
    'Use HTTPS or a local service origin',
  )
  check(['branch', 'fast-forward'].includes(config.mode), 'Set mode to branch or fast-forward')
  check(
    typeof config.repo === 'string' && config.repo && typeof config.base === 'string' && config.base,
    'Specify repo and base branch',
  )
  check(
    Array.isArray(config.files) && config.files.length > 0 && config.files.every(uiFile),
    'List exact, tracked UI files',
  )
  for (const argv of [config.agent, config.test])
    check(
      Array.isArray(argv) && argv.length && argv.every((a) => typeof a === 'string' && a),
      'Provide agent and test argument arrays',
    )
  check(
    !config.passEnv ||
      (Array.isArray(config.passEnv) &&
        config.passEnv.every((k) => /^[A-Z_][A-Z0-9_]*$/.test(k) && !k.startsWith('PIXOTAP_'))),
    'Invalid environment allowlist',
  )
  check(
    config.timeoutSeconds === undefined ||
      (Number.isInteger(config.timeoutSeconds) && config.timeoutSeconds > 0 && config.timeoutSeconds <= 3600),
  )
}

function assertBase(repo, branch, base) {
  check(
    git(repo, 'branch', '--show-current') === branch &&
      git(repo, 'rev-parse', 'HEAD') === base &&
      !git(repo, 'status', '--porcelain'),
    'The base branch must be clean and unchanged',
  )
}
function plainFile(repo, path) {
  const f = join(repo, path)
  check(
    realpathSync(f) === f && lstatSync(f).isFile() && lstatSync(f).size <= 1048576,
    'Expected a regular UI file up to 1 MiB',
  )
  return f
}
function clone(repo, path, base) {
  git(repo, 'clone', '--no-local', '--depth=1', '--single-branch', '--no-tags', '--quiet', '--', repo, path)
  git(path, 'remote', 'remove', 'origin')
  check(git(path, 'rev-parse', 'HEAD') === base, 'Branch changed during checkout')
}
export async function execute(config, job) {
  validate(config)
  check(/^[0-9a-f-]{36}$/.test(job.id) && typeof job.markdown === 'string', 'Invalid job')
  const repo = realpathSync(config.repo)
  const base = git(repo, 'rev-parse', 'HEAD')
  assertBase(repo, config.base, base)
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'pixotap-')))
  const work = join(dir, 'agent'),
    candidate = join(dir, 'candidate'),
    verify = join(dir, 'verify')
  const branch = 'pixotap/' + job.id
  try {
    clone(repo, work, base)
    for (const file of config.files) {
      git(work, 'ls-files', '--error-unmatch', '--', file)
      plainFile(work, file)
    }
    // Never interpolate a note into an executable name, arguments, a path or shell source.
    await command(
      config.agent,
      work,
      'Allowed UI files only: ' + JSON.stringify(config.files) + '. Do not commit.\n\n' + job.markdown,
      config,
    )
    // Treat the entire edited checkout (including its .git directory) as untrusted.
    // Only file contents on the local allowlist enter the candidate.
    clone(repo, candidate, base)
    for (const file of config.files) {
      writeFileSync(plainFile(candidate, file), readFileSync(plainFile(work, file)))
    }
    git(candidate, 'add', '--', ...config.files)
    check(git(candidate, 'diff', '--cached', '--name-only'), 'No allowed files changed')
    git(candidate, 'diff', '--cached', '--check')
    git(
      candidate,
      '-c',
      'user.name=PixoTap Feedback',
      '-c',
      'user.email=pixotap@localhost',
      'commit',
      '-qm',
      'Apply PixoTap feedback ' + job.id,
    )
    const commit = git(candidate, 'rev-parse', 'HEAD')
    clone(candidate, verify, commit)
    await command(config.test, verify, '', config)
    assertBase(repo, config.base, base)
    // Import only the checked commit, without pushing or contacting a remote.
    git(repo, 'fetch', '--no-tags', '--no-write-fetch-head', candidate, commit + ':refs/heads/' + branch)
    check(git(repo, 'rev-parse', 'refs/heads/' + branch) === commit, 'Cannot verify local branch')
    if (config.mode === 'branch') return { status: 'branch', result: branch + ' · ' + commit }
    assertBase(repo, config.base, base)
    git(repo, 'merge', '--ff-only', commit)
    return { status: 'applied', result: config.base + ' · ' + commit }
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 4 })
  }
}
export async function runOnce(config, token) {
  validate(config)
  check(token && token.length >= 32, 'Set PIXOTAP_RUNNER_TOKEN')
  const request = async (path, data) => {
    const res = await fetch(config.service + '/api/runner/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(data),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
    check(res.ok, 'Runner endpoint returned ' + res.status, res.status)
    return res.json()
  }
  const { job } = await request('claim', {})
  if (!job) return null
  let result
  try {
    result = await execute(config, job)
  } catch (err) {
    console.error('Job failed:', job.id, err.message)
    const issue = err.message
    result = {
      status: 'failed',
      result: issue.startsWith('No allowed files changed')
        ? '允许修改的文件没有变化。请检查方案是否已实现，或补充控件和预期效果。'
        : issue.startsWith('Command did not pass: test')
          ? '项目测试未通过，未更新本地分支。请核对测试命令和改动范围。'
          : issue.startsWith('Command did not pass: agent')
            ? '编程助手未正常完成。请检查登录状态、网络和运行时限。'
            : '请检查工作副本、分支和文件范围。重新排队前先确认本批次是否已经落地。',
    }
  }
  // Only repeat the exact same receipt, never a claim, Git operation or model run.
  const receipt = { id: job.id, lease: job.lease, ...result }
  for (let attempt = 0; ; attempt++) {
    try {
      await request('complete', receipt)
      return result
    } catch (err) {
      const transient =
        err.status >= 500 ||
        [408, 429].includes(err.status) ||
        err instanceof TypeError ||
        err.name === 'TimeoutError'
      if (!transient || attempt >= 2) throw err
      await wait(300 * 3 ** attempt)
    }
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const config = JSON.parse(
    readFileSync(process.argv[2] || 'runner.local.json', 'utf8').replace(/^\uFEFF/, ''),
  )
  if (Array.isArray(config.files)) config.files = config.files.map((file) => gitPath(file))
  validate(config)
  const once = process.argv.includes('--once')
  const token = process.env.PIXOTAP_RUNNER_TOKEN
  check(token && token.length >= 32, 'Set PIXOTAP_RUNNER_TOKEN')
  do {
    try {
      const result = await runOnce(config, token)
      if (result) console.log(result)
      if (once && result?.status === 'failed') process.exitCode = 1
    } catch (err) {
      console.error('Runner:', err.message)
      if (once) process.exitCode = 1
    }
    if (!once) await wait(10000)
  } while (!once)
}
