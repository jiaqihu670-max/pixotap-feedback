// Insert one external script into a static HTML entry point without running the project.
import { isUtf8 } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import {
  accessSync,
  chmodSync,
  constants,
  lstatSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const positions = ['bottom-right', 'bottom-left', 'top-right', 'top-left', 'left', 'manual']
const usage = `node install-widget.mjs "/path/to/app/index.html" --service http://127.0.0.1:4178 [--position bottom-right] [--dry-run]
  --service   本机 HTTP 或 HTTPS 服务地址，只填写来源，不含路径、密钥或参数。
  --position  ${positions.join(' | ')}，默认右下角。manual 需自行添加触发按钮。
  --require-service  若已有脚本指向其他反馈服务，停止接入。
  --check-installed  只读检查当前入口是否已接入指定服务，缺失或不匹配时返回失败。
  --dry-run   仅预览，不写入文件。已有 PixoTap 脚本时保留原配置。`

function origin(value) {
  const url = URL.parse(value)
  const label = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/i
  if (
    !url ||
    !/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(value) ||
    url.port === '0' ||
    (!url.hostname.startsWith('[') && !url.hostname.split('.').every((part) => label.test(part))) ||
    (url.protocol === 'http:' && !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
  )
    throw new Error('请用 --service 指定本机 HTTP 或 HTTPS 服务地址，例如 http://127.0.0.1:4178')
  return url.origin
}

function hasWidget(tag, expected) {
  const attrs = /\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g
  let src, endpoint, type, noModule
  for (const [, name, double, single, bare] of tag.matchAll(attrs)) {
    const value = (double ?? single ?? bare ?? '').trim()
    if (name.toLowerCase() === 'src') src ??= value
    if (name.toLowerCase() === 'data-endpoint') endpoint ??= value
    if (name.toLowerCase() === 'type') type ??= value.toLowerCase()
    if (name.toLowerCase() === 'nomodule') noModule = true
  }
  const path = src?.split(/[?#]/, 1)[0]
  if (!path || !/(?:^|\/)pixotap\.js$/i.test(path)) return false
  if (
    expected &&
    (path !== expected + '/pixotap.js' || (endpoint && URL.parse(endpoint)?.origin !== expected))
  )
    throw new Error('Existing widget belongs to another service. Keep it intact and check its origin.')
  // The standalone widget reads document.currentScript, unavailable in ES modules.
  if (noModule || (type && !/^(?:text|application)\/(?:x-)?(?:java|ecma)script$/.test(type)))
    throw new Error('PixoTap needs an active classic script. Check type and nomodule on the existing tag.')
  return true
}

// Skip comments and raw text so an HTML example or a JS string cannot become the insertion point.
function insert(html, snippet, expected) {
  const tags = /<!--|<(\/?)([a-z][\w:.-]*)(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi
  const invalid = new Error('请提供有完整 <body> 和 </body> 的静态 HTML 入口。文件未修改。')
  let start, end
  let installed = false
  let templateDepth = 0
  for (let match; (match = tags.exec(html));) {
    if (match[0] === '<!--') {
      const close = html.indexOf('-->', tags.lastIndex)
      if (close === -1) throw invalid
      tags.lastIndex = close + 3
      continue
    }
    const name = match[2].toLowerCase()
    if (name === 'template') {
      if (match[1] && !templateDepth) throw invalid
      templateDepth += match[1] ? -1 : 1
      continue
    }
    if (!templateDepth && name === 'body' && !match[1]) {
      if (start !== undefined) throw invalid
      start = tags.lastIndex
    } else if (!templateDepth && name === 'body') {
      if (start === undefined || end !== undefined) throw invalid
      end = match.index
    }
    if (match[1] || !['script', 'style', 'textarea', 'title', 'iframe', 'noscript', 'xmp'].includes(name))
      continue
    if (!templateDepth && name === 'script' && hasWidget(match[0], expected)) {
      if (!expected) return null
      installed = true
    }
    const close = new RegExp('</' + name + '\\s*>', 'gi')
    close.lastIndex = tags.lastIndex
    if (!close.test(html)) throw invalid
    tags.lastIndex = close.lastIndex
  }
  if (templateDepth) throw invalid
  if (installed) return null
  if (end === undefined) throw invalid
  const body = html.slice(start, end)
  const lineBreak = html.match(/\r\n?|\n/)?.[0]
  const closingIndent = body.match(/[\r\n]([ \t]*)$/)?.[1]
  if (closingIndent === undefined) return html.slice(0, end) + snippet + html.slice(end)
  const indent = body.match(/[\r\n]([ \t]*)\S/)?.[1] ?? closingIndent + (html.includes('\n\t') ? '\t' : '  ')
  const at = end - closingIndent.length
  return html.slice(0, at) + indent + snippet + lineBreak + html.slice(at)
}

function install() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      service: { type: 'string' },
      position: { type: 'string' },
      'dry-run': { type: 'boolean' },
      'require-service': { type: 'boolean' },
      'check-installed': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) return console.log(usage)
  if (positionals.length !== 1 || !/\.html?$/i.test(positionals[0]) || !values.service) throw new Error(usage)
  const file = resolve(positionals[0])
  const base = origin(values.service)
  const position = values.position ?? 'bottom-right'
  if (!positions.includes(position)) throw new Error('可选位置为 ' + positions.join(' | '))
  const attr = values.position ? ` data-position="${position}"` : ''
  const snippet = `<script defer src="${base}/pixotap.js" data-locale="auto"${attr}></script>`
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.nlink !== 1) throw new Error('请直接指定普通 HTML 文件，不能使用链接。')
  const source = readFileSync(file)
  if (!isUtf8(source) || source.includes(0)) throw new Error('只支持 UTF-8 HTML 文件。')
  const checkOnly = values['check-installed']
  const updated = insert(source.toString(), snippet, values['require-service'] || checkOnly ? base : null)
  if (updated === null) return console.log('已存在 pixotap.js，保留原配置，未修改文件。', file)
  if (checkOnly)
    throw new Error(
      'Feedback widget is missing. Switch to the connected branch or explicitly run install-widget.mjs for this entry. No files changed.',
    )
  if (values['dry-run']) console.log('预览，未修改文件。', file)
  else {
    accessSync(file, constants.W_OK)
    const temp = join(dirname(file), '.' + basename(file) + '.' + randomUUID() + '.tmp')
    writeFileSync(temp, updated, { flag: 'wx', mode: 0o600 })
    try {
      chmodSync(temp, stat.mode & 0o777)
      if (lstatSync(file).ino !== stat.ino || !readFileSync(file).equals(source))
        throw new Error('HTML 文件已发生变化，请检查后重试。')
      renameSync(temp, file)
    } catch (error) {
      unlinkSync(temp)
      throw error
    }
    console.log('已在 </body> 前接入 PixoTap Feedback。', file)
  }
  console.log(snippet)
  if (position === 'manual') console.log('manual 模式隐藏悬浮图标，请给自定义按钮添加 data-pixotap-trigger。')
}

try {
  install()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
