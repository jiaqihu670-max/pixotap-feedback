import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { Store } from './lib/store.mjs'
import { check } from './lib/plan.mjs'
import { integrationKit } from './lib/kit.mjs'

const assets = new Map(
  [
    ['/', 'text/html'],
    ['/app.css', 'text/css'],
    ['/app.js', 'text/javascript'],
    ['/author-languages.js', 'text/javascript'],
    ['/proposals.js', 'text/javascript'],
    ['/install.js', 'text/javascript', 'docs/install.js'],
    ['/icons.js', 'text/javascript'],
    ['/player.js', 'text/javascript'],
    ['/pixotap.js', 'text/javascript'],
    ['/pixotap.png', 'image/png'],
    // Public integration material only. Never serve arbitrary repository paths.
    ['/connect.md', 'text/plain', 'docs/CONNECT.md'],
    ['/docs/API.md', 'text/plain', 'docs/API.md'],
    ['/docs/RUNNER.md', 'text/plain', 'docs/RUNNER.md'],
    ['/native/PixoTapFeedback.swift', 'text/plain', 'native/PixoTapFeedback.swift'],
    ['/native/PixoTapFeedback.Wpf.cs', 'text/plain', 'native/PixoTapFeedback.Wpf.cs'],
    ['/native/PixoTapFeedback.java', 'text/plain', 'native/PixoTapFeedback.java'],
  ].map(([path, type, source]) => [
    path,
    {
      type: type === 'image/png' ? type : type + '; charset=utf-8',
      data: readFileSync(new URL(source || './web' + (path === '/' ? '/index.html' : path), import.meta.url)),
    },
  ]),
)

async function readBody(req) {
  check(req.headers['content-type']?.split(';')[0] === 'application/json', 'Expected JSON', 415)
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    check(size <= 65536, 'Body too large', 413)
    chunks.push(chunk)
  }
  let parsed
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    check(false, 'Invalid JSON')
  }
  check(parsed && typeof parsed === 'object' && !Array.isArray(parsed))
  return parsed
}
function matches(req, token) {
  const wanted = Buffer.from('Bearer ' + token)
  const actual = Buffer.from(req.headers.authorization || '')
  return !!token && actual.length === wanted.length && timingSafeEqual(actual, wanted)
}
// Per-service, in-memory only. Evict oldest entries even if the opener never returns.
function temporaryCredentials(lifetime) {
  const entries = new Map()
  const valid = (key) => entries.get(key) > Date.now()
  return {
    issue() {
      for (const key of entries.keys()) if (!valid(key)) entries.delete(key)
      if (entries.size >= 64) entries.delete(entries.keys().next().value)
      const key = randomBytes(32).toString('hex')
      entries.set(key, Date.now() + lifetime)
      return key
    },
    valid,
    revoke: (key) => entries.delete(key),
  }
}
function originFor(value) {
  const url = new URL(value)
  check(
    url.origin === value && /^https?:$/.test(url.protocol),
    'Use origins without paths or trailing slashes',
  )
  return value
}

export function service({
  demo = false,
  playerDemo = false,
  dir = demo ? '.demo' : '.data',
  host = '127.0.0.1',
  publicUrl,
  adminToken,
  runnerToken,
  codex = null,
  requireApproval = false,
  allowed = [],
  delay = demo ? 10000 : 60000,
  rate = 40,
} = {}) {
  const local = host === '127.0.0.1' && !publicUrl
  check(!codex || (local && !demo && !!runnerToken), 'The built-in Codex worker is local only')
  check(
    local || (publicUrl && adminToken && !demo),
    'Network mode needs PIXOTAP_URL and PIXOTAP_ADMIN_TOKEN. The demo is local only.',
  )
  if (publicUrl)
    check(originFor(publicUrl).startsWith('https://'), 'Use an HTTPS public URL behind a TLS proxy')
  check(
    (local && (demo || (playerDemo && codex?.preview))) || !!adminToken,
    'An author key is required outside the bundled local demos',
  )
  if (adminToken)
    check(
      typeof adminToken === 'string' && adminToken.length >= 32,
      'Admin secret needs at least 32 characters',
    )
  if (runnerToken)
    check(
      !demo && runnerToken.length >= 32 && runnerToken !== adminToken,
      'Use a distinct runner secret of at least 32 characters, outside demo mode',
    )
  check(Number.isInteger(delay) && delay >= 1000 && delay <= 86400000, 'Invalid batch interval')
  const origins = new Set(allowed.map(originFor))
  const store = new Store(dir, { demo, delay, runner: !!runnerToken })
  const manual = Boolean(codex || requireApproval)
  if (manual) store.toggle(false)
  const allowTickets = Boolean(local && codex && adminToken)
  const tickets = temporaryCredentials(60_000)
  const sessions = temporaryCredentials(8 * 60 * 60_000)
  const clients = new Map()
  const reset = setInterval(() => clients.clear(), 60000).unref()
  const timer = setInterval(() => {
    try {
      store.tick()
    } catch (e) {
      console.error('Batch processing failed:', e.code)
    }
  }, 1000).unref()
  const server = createServer(async (req, res) => {
    const json = (value, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(value))
    }
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
      )
      const path = req.url.split('?')[0]
      const method = req.method
      const origin = req.headers.origin
      const base = publicUrl || 'http://127.0.0.1:' + server.address().port
      const own = new URL(base).host
      if (local)
        check(
          req.headers.host === own || req.headers.host === 'localhost:' + server.address().port,
          'Use the local server address',
          403,
        )
      const same = !origin || origin === (local ? 'http://' + req.headers.host : base)
      if (method === 'GET' && path === '/feedback-kit.tar.gz') {
        const kit = integrationKit()
        res.writeHead(200, {
          'Content-Type': 'application/gzip',
          'Content-Disposition': 'attachment; filename="pixotap-feedback-kit.tar.gz"',
        })
        return res.end(kit)
      }
      if (method === 'GET' && assets.has(path)) {
        const { type, data } = assets.get(path)
        if (path.startsWith('/pixotap.')) res.setHeader('Access-Control-Allow-Origin', '*')
        res.writeHead(200, { 'Content-Type': type })
        res.end(data)
        return
      }
      if (path === '/api/feedback') {
        const devOrigin = local && !demo && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || '')
        check(same || origins.has(origin) || devOrigin, 'Origin not allowed', 403)
        if (origin) {
          res.setHeader('Vary', 'Origin')
          res.setHeader('Access-Control-Allow-Origin', origin)
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
        }
        if (method === 'OPTIONS') return res.writeHead(204).end()
        check(method === 'POST', 'POST only', 405)
        const ip = req.socket.remoteAddress
        const count = (clients.get(ip) || 0) + 1
        check(count <= rate, 'Please try again in a minute', 429)
        clients.set(ip, count)
        return json(store.submit(await readBody(req)), 201)
      }
      check(same, 'Cross-origin request denied', 403)
      if (local && path.startsWith('/api/'))
        check(
          req.socket.remoteAddress === '127.0.0.1' &&
            !Object.keys(req.headers).some((name) =>
              /^(?:forwarded$|x-forwarded-|via$|x-real-ip$)/.test(name),
            ),
          'Local access only',
          403,
        )
      const owner = matches(req, adminToken)
      const session = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
      const authorized = () => !adminToken || owner || (allowTickets && sessions.valid(session))
      if (path === '/api/config' && method === 'GET')
        return json({
          demo,
          login: !!adminToken,
          url: base,
          instance: codex?.instance,
          codex: authorized() ? codex : null,
          requireApproval: manual,
        })
      if (path.startsWith('/api/runner/')) {
        check(matches(req, runnerToken), 'Runner access denied', 401)
        check(method === 'POST', 'POST only', 405)
        const body = await readBody(req)
        if (path === '/api/runner/claim') return json({ job: store.claim() })
        if (path === '/api/runner/complete') {
          store.complete(body)
          return json({ ok: true })
        }
        check(false, 'Not found', 404)
      }
      const redeem = path === '/api/author/redeem'
      check(redeem || path.startsWith('/api/admin/'), 'Not found', 404)
      check(req.headers['x-pixotap'] === 'author', 'Author request required', 403)
      if (redeem) {
        check(allowTickets, 'Local author sign-in only', 403)
        check(method === 'POST', 'POST only', 405)
        const { ticket } = await readBody(req)
        // Check and consume synchronously. Only one of two racing requests can succeed.
        check(tickets.valid(ticket) && tickets.revoke(ticket), '登录凭证已失效，请从应用重新打开', 401)
        return json({ token: sessions.issue() })
      }
      check(authorized(), '作者密钥不正确或登录已过期', 401)
      if (path === '/api/admin/ticket') {
        check(allowTickets && owner, 'Local author key required', 403)
        check(method === 'POST', 'POST only', 405)
        return json({ ticket: tickets.issue() })
      }
      if (path === '/api/admin/logout') {
        check(method === 'POST', 'POST only', 405)
        sessions.revoke(session)
        return json({ ok: true })
      }
      if (method === 'GET' && path === '/api/admin/state')
        return json({ ...store.state(), runner: !!runnerToken })
      if (method === 'GET' && /^\/api\/admin\/batch\/[a-f0-9-]{36}$/.test(path))
        return json(store.batch(path.split('/').pop()))
      check(method === 'POST', 'POST only', 405)
      const body = await readBody(req)
      check(authorized(), '登录已过期', 401)
      if (path === '/api/admin/decide') return json({ id: store.decide(body) })
      if (path === '/api/admin/mode') {
        check(!manual || body.automatic === false, '此服务仅执行作者明确批准的方案', 409)
        check(body.automatic !== true || body.confirm === 'auto', 'Confirm automation explicitly')
        store.toggle(body.automatic, body.runner)
      } else if (path === '/api/admin/retry') store.retry(body.id, !codex)
      else if (demo && path === '/api/admin/reset-player') store.set('player', {})
      else check(false, 'Not found', 404)
      return json({ ok: true })
    } catch (e) {
      if (!e.status) console.error('Request failed:', e.code || e.name)
      json({ error: e.status ? e.message : 'Server error' }, e.status || 500)
    }
  })
  server.on('close', () => {
    clearInterval(timer)
    clearInterval(reset)
    store.close()
  })
  return { server, store, host }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.umask(0o077)
  const env = process.env
  const demo = process.argv.includes('--demo')
  const addressHost = env.HOST || '127.0.0.1'
  const data = env.PIXOTAP_DATA || '.data'
  const local = !demo && addressHost === '127.0.0.1' && !env.PIXOTAP_URL && !env.PIXOTAP_ADMIN_TOKEN
  const author = local ? (await import('./lib/author.mjs')).localAuthor(data) : null
  const { server, host } = service(
    demo
      ? { demo }
      : {
          dir: data,
          host: addressHost,
          publicUrl: env.PIXOTAP_URL,
          adminToken: author?.adminToken || env.PIXOTAP_ADMIN_TOKEN,
          runnerToken: env.PIXOTAP_RUNNER_TOKEN,
          requireApproval: env.PIXOTAP_REQUIRE_APPROVAL === '1',
          allowed: (env.PIXOTAP_ORIGINS || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          delay: Number(env.PIXOTAP_BATCH_SECONDS || 60) * 1000,
        },
  )
  server.listen(Number(env.PORT || (demo ? 4177 : 4178)), host, () => {
    const address = (!demo && env.PIXOTAP_URL) || 'http://' + host + ':' + server.address().port
    console.log('PixoTap Feedback' + (demo ? ' · demo' : '') + '  ' + address)
    if (!demo) console.log('<script defer src="' + address + '/pixotap.js"></script>')
    if (author) console.log('作者密钥文件（仅本机）', author.authorKeyFile)
    if (demo) console.log('Local author access enabled. Do not expose this port through a proxy or tunnel.')
  })
}
