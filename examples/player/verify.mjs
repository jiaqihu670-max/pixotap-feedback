// Run in the standalone player checkout. Parse the candidate without importing or running its code.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const read = (name) => readFileSync(new URL('./' + name, import.meta.url), 'utf8')
const html = read('index.html')
const css = read('app.css')
const start = read('start.js')
const player = read('player.js')
const icons = read('icons.js')
const origin = 'http://127.0.0.1:4178'
const policy = [
  "default-src 'none'",
  "script-src 'self' " + origin + '/pixotap.js',
  "style-src 'self' 'unsafe-inline'",
  'img-src ' + origin + '/pixotap.png',
  'connect-src ' + origin + '/api/feedback',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

assert.match(html, /<!doctype html>[\s\S]+<\/head>[\s\S]+<\/body>\s*<\/html>/i)
assert.ok(html.includes('http-equiv="Content-Security-Policy"') && html.includes('content="' + policy + '"'))
assert.match(html, /class="stage"[^>]*>\s*<div class="player"/)
assert.match(html, /<button\b[^>]*\bdata-pixotap-trigger\b/)
assert.match(html, /<script\b[^>]*data-position="manual"[^>]*data-page="\/player"/)
const approved = [
  './app.css',
  './start.js',
  origin + '/pixotap.js',
  origin + '/pixotap.png',
  origin + '/#review',
]
const links = [...html.matchAll(/\b(?:href|src)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi)]
assert.deepEqual(links.map((m) => m[1].replace(/^["']|["']$/g, '')).sort(), approved.sort())
assert.doesNotMatch(html, /<(?:iframe|base|object|embed)\b|\b(?:srcset|action|formaction|on\w+)\s*=/i)

const scripts = { 'start.js': start, 'player.js': player, 'icons.js': icons }
for (const source of Object.values(scripts)) {
  execFileSync(process.execPath, ['--check', '--input-type=module'], { input: source })
}
assert.match(start, /import\s*\{\s*icon\s*\}\s*from\s*['"]\.\/icons\.js['"]/)
assert.match(start, /import\s*\{\s*player\s*\}\s*from\s*['"]\.\/player\.js['"]/)
assert.match(start, /player\(\s*document\.querySelector\(['"]\.player['"]\)\s*,\s*icon\s*,/)
assert.match(icons, /export\s+(?:const\s+icon|\{\s*icon\s*\})/)
assert.match(player, /export\s+function\s+player\(/)
assert.match(player, /data-pixotap=["']seek["']/)
assert.match(player, /control\(["']play["']/)

// Static checks catch accidental external dependencies. The page also restricts browser requests via CSP.
const sources = { ...scripts, 'index.html': html.replaceAll(origin + '/', '/'), 'app.css': css }
for (const [name, source] of Object.entries(sources)) {
  assert.doesNotMatch(source, /\/\/[^\s/]|(?:data|javascript|mailto|tel):|@import\b|\burl\s*\(/i, name)
}
assert.doesNotMatch(player, /\b(?:import|fetch|WebSocket|XMLHttpRequest|sendBeacon)\b|\b(?:href|src)\s*=/)
const styles = css + '\n' + [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
for (const selector of ['.stage', '.player', '.play', '.wave', '[data-pixotap-trigger]']) {
  assert.ok(styles.includes(selector + ' {'), 'Missing styles for ' + selector)
}
assert.match(styles, /@media\s*\(max-width:\s*680px\)/)
const pairs = { '{': '}', '(': ')', '[': ']' }
const stack = []
for (const char of styles.replace(/\/\*[\s\S]*?\*\/|"[^"]*"|'[^']*'/g, '')) {
  if (pairs[char]) stack.push(pairs[char])
  if ('})]'.includes(char)) assert.equal(stack.pop(), char, 'Unbalanced stylesheet')
}
assert.equal(stack.length, 0, 'Unclosed stylesheet block')
console.log('Player module syntax, controls, layout and local resources verified.')
