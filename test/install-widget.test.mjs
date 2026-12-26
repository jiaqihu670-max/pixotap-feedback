import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const installer = fileURLToPath(new URL('../install-widget.mjs', import.meta.url))
const local = 'http://127.0.0.1:4178'
const simple = '<html><body>你好</body></html>'

function fixture(t, html = simple) {
  const dir = mkdtempSync(join(tmpdir(), '测试 应用-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'index.html')
  writeFileSync(file, html)
  function run(...args) {
    const result = spawnSync(process.execPath, [installer, file, '--service', ...args], { encoding: 'utf8' })
    assert.ifError(result.error)
    return result
  }
  return { dir, file, run, read: () => readFileSync(file, 'utf8') }
}

test('static HTML preview and install preserve Chinese paths, permissions and idempotence', (t) => {
  const { dir, file, run, read } = fixture(t)
  chmodSync(file, 0o640)
  const preview = run(local, '--dry-run')
  assert.equal(preview.status, 0, preview.stderr)
  assert.match(preview.stdout, /pixotap\.js/)
  assert.equal(read(), simple)
  assert.equal(run(local + '/').status, 0)
  const installed = simple.replace(
    '</body>',
    `<script defer src="${local}/pixotap.js" data-locale="auto"></script></body>`,
  )
  assert.equal(read(), installed)
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o640)
  const { ino } = statSync(file)
  for (const service of [local, 'https://feedback.example.org']) {
    assert.equal(run(service, '--position', 'top-left').status, 0)
    assert.equal(read(), installed)
    assert.equal(statSync(file).ino, ino)
  }
  assert.deepEqual(readdirSync(dir), ['index.html'])
})

test('Vite entry keeps BOM, CRLF, indentation, module and comments intact', (t) => {
  const html = [
    '\uFEFF<!doctype html>',
    '<html>',
    '\t<head><title>App</title></head>',
    '\t<body>',
    '\t\t<div id="root"></div>',
    '\t\t<script type="module" src="/src/main.tsx"></script>',
    '\t\t<!-- <script src="pixotap.js"></script> -->',
    '\t\t<script>const sample = "</body>"</script>',
    '\t\t<textarea></body></textarea>',
    '\t</body>',
    '</html>',
    '<!-- </body> -->',
    '',
  ].join('\r\n')
  const { run, read } = fixture(t, html)
  const result = run('https://feedback.example.org/', '--position', 'top-left')
  assert.equal(result.status, 0, result.stderr)
  const snippet =
    '<script defer src="https://feedback.example.org/pixotap.js" data-locale="auto" data-position="top-left"></script>'
  assert.equal(read(), html.replace('\t</body>', '\t\t' + snippet + '\r\n\t</body>'))
})

test('handwritten widget configurations are left untouched', (t) => {
  for (const tag of [
    "<SCRIPT defer DATA-POSITION='manual' SRC = '/vendor/pixotap.js?v=1' data-endpoint='https://example.org'></SCRIPT>",
    '<script src=pixotap.js data-locale="en"></script>',
    '<script\n  data-page="/private"\n  src="https://mine.example/pixotap.js#dev"></script>',
  ]) {
    const html = '<html><head>' + tag + '</head><body></body></html>'
    const { run, read } = fixture(t, html)
    const result = run(local)
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /保留原配置/)
    assert.equal(read(), html)
  }
})

test('the connection check uses real script tags and validates the service and endpoint', (t) => {
  const samples = '<!-- <script src="/pixotap.js"></script> --><script>const example = "pixotap.js"</script>'
  const matching = `<script src="${local}/pixotap.js?v=2" data-endpoint="${local}/"></script>`
  for (const [tags, status] of [
    [samples, 0],
    [samples + matching, 0],
    [samples + '<script src="https://other.example/pixotap.js"></script>', 1],
    [matching + '<script src="/pixotap.js"></script>', 1],
    [`<script data-endpoint="https://other.example" src="${local}/pixotap.js"></script>`, 1],
  ]) {
    const html = simple.replace('</body>', tags + '</body>')
    const { run, read } = fixture(t, html)
    const result = run(local, '--require-service')
    assert.equal(result.status, status, result.stderr)
    if (tags === samples) assert.ok(read().includes(`src="${local}/pixotap.js"`))
    else assert.equal(read(), html)
    if (status) assert.match(result.stderr, /another service/)
  }
})

test('manual entry tells the developer how to trigger it', (t) => {
  const { run, read } = fixture(t)
  const result = run('http://localhost:4178', '--position', 'manual')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /data-pixotap-trigger/)
  assert.match(read(), /data-position="manual"/)
})

test('invalid services and unknown options do not touch the target', (t) => {
  const { run, read } = fixture(t)
  for (const args of [
    ['http://feedback.example.org'],
    ['https://token@example.org'],
    ['https://example.org/path'],
    ['https://example.org?key=abc'],
    ['https://example.org/#part'],
    ['file:///tmp/app'],
    ['https://x"'],
    [local, '--position', 'bottom-right" bad="1'],
    [local, '--unknown'],
    [],
  ]) {
    const result = run(...args)
    assert.equal(result.status, 1, args.join(' '))
    assert.ok(result.stderr)
    assert.equal(read(), simple)
  }
})

test('ambiguous HTML, incompatible encodings and symlinks are never replaced', (t) => {
  for (const html of [
    '<body><!-- </body> -->',
    '<body><script>const example = "</body>"</script>',
    '<body>one</body><body>two</body>',
    Buffer.from(simple, 'utf16le'),
  ]) {
    const { run, file } = fixture(t, html)
    assert.equal(run(local).status, 1)
    assert.deepEqual(readFileSync(file), Buffer.from(html))
  }
  if (process.platform === 'win32') return
  const { dir, file, read } = fixture(t)
  const symlink = join(dir, 'link.html')
  symlinkSync(file, symlink)
  assert.equal(spawnSync(process.execPath, [installer, symlink, '--service', local]).status, 1)
  assert.equal(read(), simple)
})

test('read-only widget checks refuse missing or foreign scripts without changing an entry', (t) => {
  for (const [snippet, status] of [
    ['', 1],
    [`<script defer src="${local}/pixotap.js"></script>`, 0],
    [`<script type="text/javascript" src="${local}/pixotap.js" data-locale="fr"></script>`, 0],
    ['<script src="https://production.example/pixotap.js"></script>', 1],
    [`<script type="module" src="${local}/pixotap.js"></script>`, 1],
    [`<script nomodule src="${local}/pixotap.js"></script>`, 1],
    [`<script type="text/plain" src="${local}/pixotap.js"></script>`, 1],
  ]) {
    const html = simple.replace('</body>', snippet + '</body>')
    const { run, read, file } = fixture(t, html)
    const before = statSync(file).ino
    assert.equal(run(local, '--check-installed').status, status, snippet)
    assert.equal(read(), html)
    assert.equal(statSync(file).ino, before)
  }
})

test('inert template scripts cannot make an unconnected page appear connected', (t) => {
  const template = `<template><template><script src="${local}/pixotap.js"></script></template></template>`
  const html = simple.replace('</body>', template + '</body>')
  const { run, read } = fixture(t, html)
  assert.equal(run(local, '--check-installed').status, 1)
  assert.equal(read(), html)
  assert.equal(run(local, '--require-service').status, 0)
  assert.ok(read().includes(template + '<script defer'))
  assert.equal(run(local, '--check-installed').status, 0)
})
