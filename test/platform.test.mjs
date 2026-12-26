import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, win32 } from 'node:path'
import { browserCommand, gitPath, windowsCommand } from '../lib/platform.mjs'
import { localAuthor } from '../lib/author.mjs'
import { validate } from '../runner.mjs'

const prefix = 'C:\\Users\\开发者\\My Tools'
const argument = '中文 "quotes" & exit | %PATH%'

test('Windows finds native apps outside the checkout and never evaluates an argument as a command', () => {
  const file = win32.join(prefix, 'codex.exe')
  const exists = (path) => path === file
  assert.deepEqual(windowsCommand(['codex', argument], '.;bin;"' + prefix + '"', exists), [file, argument])
  assert.deepEqual(windowsCommand([file, argument], '', exists), [file, argument])
  assert.deepEqual(windowsCommand(['node', '--test'], '', exists), [process.execPath, '--test'])
  assert.throws(() => windowsCommand(['codex'], ';.;bin', () => true), /not found/)
  assert.throws(() => windowsCommand(['.\\bin\\codex'], prefix, exists), /absolute path/)
})

test('npm-installed Windows CLIs use known JS entrypoints without invoking .cmd or PowerShell', () => {
  for (const [name, js] of [
    ['codex', '@openai/codex/bin/codex.js'],
    ['npm', 'npm/bin/npm-cli.js'],
    ['npx', 'npm/bin/npx-cli.js'],
  ]) {
    const cli = win32.join(prefix, 'node_modules', js)
    for (const dir of [prefix, win32.join(prefix, 'node_modules/.bin')]) {
      const shim = win32.join(dir, name + '.cmd')
      const exists = (path) => path === shim || path === cli
      for (const program of [name, name + '.cmd', shim]) {
        assert.deepEqual(windowsCommand([program, argument], dir, exists), [process.execPath, cli, argument])
      }
      assert.throws(() => windowsCommand([name], dir, (path) => path === shim), /wrapper/)
    }
  }
  assert.throws(() => windowsCommand(['unsafe.cmd'], prefix, () => true), /wrapper/)
})

test('Windows opens the ticket from stdin with a fixed system browser command', () => {
  const root = process.env.SystemRoot
  try {
    process.env.SystemRoot = 'C:\\Windows'
    const [file, ...args] = browserCommand('win32')
    assert.equal(file, 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe')
    assert.deepEqual(args.slice(0, 3), ['-NoProfile', '-NonInteractive', '-Command'])
    assert.match(args.at(-1), /Start-Process.*Console.*ReadToEnd/)
    assert.doesNotMatch(args.at(-1), /authorize|http:|Invoke-Expression/)
  } finally {
    if (root === undefined) delete process.env.SystemRoot
    else process.env.SystemRoot = root
  }
})

test('Windows XAML views and their code-behind are explicit UI files, never arbitrary source trees', () => {
  const config = {
    base: 'main',
    repo: prefix,
    service: 'https://example.test',
    mode: 'branch',
    agent: ['codex'],
    test: ['dotnet', 'test'],
  }
  const path = gitPath('Views\\主页.xaml', 'win32')
  assert.equal(path, 'Views/主页.xaml')
  assert.equal(gitPath('Views\\主页.xaml', 'darwin'), 'Views\\主页.xaml')
  const files = [path, 'Views/Home.xaml.cs', 'App.axaml', 'App.axaml.cs', 'PixoTapFeedback.Wpf.cs']
  validate({ ...config, files })
  for (const file of ['../Home.xaml', 'C:/Home.xaml', 'App.cs', 'Views/*.xaml', 'Views/Home.xaml.exe'])
    assert.throws(() => validate({ ...config, files: [file] }), /tracked UI files/)
})

test('Android Java allows exact component, activity and fragment names only', () => {
  const config = {
    base: 'main',
    repo: prefix,
    service: 'https://example.test',
    mode: 'branch',
    agent: ['codex'],
    test: ['gradle', 'test'],
  }
  const root = 'app/src/main/java/com/example/'
  const check = (...names) => validate({ ...config, files: names.map((name) => root + name) })
  check('PixoTapFeedback.java', 'MainActivity.java', '用户Fragment.java', 'Activity.java')
  for (const name of [
    'OtherPixoTapFeedback.java',
    'PixotapFeedback.java',
    'Other.java',
    'Appactivity.java',
    'MainActivity.Java',
    'MainFragment.java.bak',
    '*.java',
    '../MainActivity.java',
    'Home/../AppFragment.java',
  ])
    assert.throws(() => check(name), /tracked UI files/)
})

test('PowerShell setup files only accept approved CLI options and argument arrays', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-json-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, '配置 options.json')
  for (const options of [{ serve: 'elsewhere' }, { agent: 'invalid' }, { mode: 'fast-forward' }]) {
    writeFileSync(path, '\uFEFF' + JSON.stringify(options))
    assert.throws(
      () =>
        execFileSync(process.execPath, [join(import.meta.dirname, '..', 'connect.mjs'), '--setup', path], {
          stdio: 'pipe',
          cwd: dir,
        }),
      /Unknown option|Invalid agent/,
    )
  }
})

test(
  'Windows owner directory refuses a shared DACL before reusing author credentials',
  { skip: process.platform !== 'win32' },
  (t) => {
    const root = mkdtempSync(join(tmpdir(), 'pt-acl-'))
    t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 4 }))
    const dir = join(root, '本机 & private')
    const { adminToken, authorKeyFile } = localAuthor(dir)
    assert.equal(localAuthor(dir).adminToken, adminToken)
    execFileSync('icacls.exe', [authorKeyFile, '/grant', '*S-1-1-0:R'], { stdio: 'pipe' })
    assert.throws(() => localAuthor(dir), /private Windows permissions/)
    assert.equal(readFileSync(authorKeyFile, 'utf8'), adminToken)
  },
)
