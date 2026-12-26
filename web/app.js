import { prompt as setupPrompt, download } from './install.js'
import { player } from './player.js'
import { icon } from './icons.js'
// The short-lived handoff must leave the URL before the first request or route change.
function takeTicket() {
  if (!location.hash.startsWith('#authorize')) return null
  const ticket = location.hash.slice('#authorize='.length)
  const valid = /^#authorize=[a-f0-9]{64}$/.test(location.hash)
  history.replaceState(null, '', location.pathname + '#review')
  return valid ? ticket : ''
}
let initialTicket = takeTicket()
const $ = (s) => document.querySelector(s)
const app = $('#app'),
  dialog = $('#dialog')
const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const when = (iso) =>
  new Date(iso).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
let state,
  config,
  view,
  deck,
  tab = 'pending',
  timer,
  loading = false,
  dirty = false,
  authorKey = null,
  session = 0,
  request = 0
// Keep only this tab's review choices, never a copy of the raw feedback.
const draftKey = 'pt-review-v1'
let drafts = { groups: {} }
try {
  const saved = JSON.parse(sessionStorage.getItem(draftKey))
  if (saved?.groups) drafts = saved
} catch {
  sessionStorage.removeItem(draftKey)
}
function saveDrafts() {
  try {
    sessionStorage.setItem(draftKey, JSON.stringify(drafts))
  } catch {
    toast('草稿暂时只能保留在本页，请勿重新加载页面。')
  }
}
function reconcileDrafts() {
  const runnerChanged = drafts.runner !== undefined && drafts.runner !== state.runner
  const groups = {}
  for (const g of state.pending) {
    // A control can receive a fresh group with the same id after the previous one was handled.
    const prior = drafts.groups[g.id]
    const old = prior && g.notes.some((n) => n.report === prior.report) ? prior : null
    const version = JSON.stringify([g.notes.length, g.notes.at(-1).id, g.conflict, g.patch && g.change])
    const changed = old && old.version !== version
    groups[g.id] = {
      report: g.notes[0].report,
      version,
      selected:
        !runnerChanged &&
        !changed &&
        (old?.selected ?? (!drafts.seen && !drafts.runnerChanged && !g.conflict)),
      edit: old?.edit,
      updated: changed || old?.updated,
    }
  }
  drafts = {
    groups,
    seen: drafts.seen || state.pending.length > 0,
    runner: state.runner,
    runnerChanged: runnerChanged || drafts.runnerChanged,
  }
  saveDrafts()
}
function toast(message) {
  clearTimeout(timer)
  $('#toast').textContent = message
  $('#toast').hidden = false
  timer = setTimeout(() => ($('#toast').hidden = true), 3500)
}
async function send(path, body, key) {
  const headers = { 'X-PixoTap': 'author' }
  if (key) headers.Authorization = 'Bearer ' + key
  if (body) headers['Content-Type'] = 'application/json'
  const res = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body && JSON.stringify(body),
    redirect: 'error',
    credentials: 'omit',
    keepalive: path === 'admin/logout',
  })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status })
  return data
}
async function api(path, body) {
  const current = session
  try {
    const data = await send('admin/' + path, body, authorKey)
    if (current !== session) throw new Error('登录状态已变化')
    return data
  } catch (error) {
    if (current === session && error.status === 401) login()
    throw error
  }
}
const btn = (id, label, glyph = '', cls = 'btn') =>
  `<button id="${id}" class="${cls}">${glyph ? icon(glyph) : ''}${label}</button>`
function modal(title, html) {
  if (dialog.open) dialog.close()
  delete dialog.dataset.batch
  dialog.innerHTML = `<div class="dialog-top"><h2>${escape(title)}</h2><button class="plain" aria-label="关闭">${icon('close', 22)}</button></div>${html}`
  dialog.querySelector('.plain').onclick = () => dialog.close()
  dialog.showModal()
}
function ask(title, info, label, action) {
  modal(
    title,
    `<p class="explain">${escape(info)}</p><div class="actions">${btn('cancel', '取消')}${btn('agree', label, '', 'btn primary')}</div>`,
  )
  $('#cancel').onclick = () => dialog.close()
  $('#agree').onclick = async (e) => {
    e.currentTarget.disabled = true
    try {
      await action()
    } catch (err) {
      dialog.close()
      toast(err.message)
      if (err.status === 409) await refresh(true)
    }
  }
}
function clearAuthor() {
  session++
  request++
  loading = dirty = false
  authorKey = config = state = view = null
  deck?.destroy()
  deck = null
  window.PixoTapFeedback?.destroy()
  tab = 'pending'
  drafts = { groups: {} }
  sessionStorage.removeItem('pt-author')
  sessionStorage.removeItem(draftKey)
  dialog.close()
  dialog.replaceChildren()
  delete dialog.dataset.batch
  $('#nav').replaceChildren()
  app.replaceChildren()
  $('#toast').hidden = true
  $('#toast').textContent = ''
}
function login() {
  clearAuthor()
  app.innerHTML = `<form class="card login"><img width="48" src="/pixotap.png" alt=""><h1>验证身份</h1>
    <p>请使用此服务的管理员密钥登录。</p><input aria-label="管理员密钥" name="key" type="password" required autocomplete="current-password">
    <button class="btn primary">登录</button></form>`
  $('form').onsubmit = (e) => {
    e.preventDefault()
    e.target.querySelector('button').disabled = true
    enter(new FormData(e.target).get('key').trim())
  }
}
async function enter(key, ticket = null) {
  if (ticket !== null) clearAuthor()
  const current = ++session
  try {
    if (ticket !== null) {
      if (!ticket) throw new Error()
      const result = await send('author/redeem', { ticket })
      if (!result.token) throw new Error()
      key = result.token
      ticket = null
    }
    const settings = await send('config', undefined, key)
    if (current !== session) return
    if (settings.login && !key) return login()
    const next = await send('admin/state', undefined, key)
    if (current !== session) return
    config = settings
    state = next
    authorKey = settings.login ? key : null
    if (authorKey) sessionStorage.setItem('pt-author', authorKey)
    else sessionStorage.removeItem('pt-author')
    route()
  } catch (error) {
    if (current !== session) return
    login()
    toast(
      ticket !== null
        ? '授权链接已失效，请从应用重新打开。'
        : error.status === 401
          ? '身份验证失败，请重新登录。'
          : '连接失败，请检查反馈服务。',
    )
  }
}
async function logout() {
  const pending = send('admin/logout', {}, authorKey)
  login()
  const current = session
  try {
    await pending
  } catch {
    if (session === current) toast('本标签页已退出，暂时无法确认服务端会话状态。')
  }
}
function nav() {
  const items = [
    ...(config.demo ? [['demo', '试用反馈']] : []),
    ['review', '作者工作台'],
    ['install', '接入指南'],
  ]
  $('#nav').innerHTML = items
    .map(
      ([key, label]) =>
        `<a href="#${key}" class="${view === key ? 'active' : ''}">${label}${key === 'review' && state.pending.length ? '<b>' + state.pending.length + '</b>' : ''}</a>`,
    )
    .join('')
}
function route() {
  dialog.close()
  deck?.destroy()
  deck = null
  window.PixoTapFeedback?.destroy()
  dirty = false
  const hash = location.hash.slice(1)
  view =
    hash === 'install/manual'
      ? 'install'
      : ['install', 'review'].includes(hash)
        ? hash
        : config.demo
          ? 'demo'
          : 'review'
  nav()
  if (view === 'demo') demo()
  if (view === 'review') review()
  if (view === 'install') install(hash === 'install/manual')
  window.scrollTo(0, 0)
}
function demo() {
  app.innerHTML = `<section class="intro">
    <div><h1>框出问题，<span>直接反馈<svg viewBox="0 0 180 13" preserveAspectRatio="none"><path d="M3 10Q66 -1 177 6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="5"/></svg></span></h1>
    <p>点击右下角的 PixoTap，试着告诉开发者「把播放按钮放大一点」。</p></div>
    ${btn('start', '开始框选', 'select', 'btn primary large')}
    </section>
    <div class="stage">
      <div class="player"></div>
    </div>
    <footer class="demo-foot"><span><i></i>本地演示 <em>·</em> 审批通过后，回到这里查看变化</span>
    <button class="link" id="reset" ${Object.keys(state.player).length ? '' : 'hidden'}>${icon('undo', 15)}还原播放器</button>
    <a class="link" href="#install">${icon('code', 17)}在我的应用里接入 ${icon('arrow', 16)}</a></footer>
    <div class="pointer-note">点这里试试<svg width="67" height="35" viewBox="0 0 67 35" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4q26 39 62 15m-13-2 13 2-6 11"/></svg></div>`
  deck = player($('.player'), icon, state.player)
  const sdk = document.createElement('script')
  sdk.dataset.page = '/player'
  sdk.dataset.version = '0.3.0'
  sdk.src = '/pixotap.js'
  sdk.onload = () => {
    sdk.remove()
    if (view !== 'demo') window.PixoTapFeedback?.destroy()
  }
  document.head.append(sdk)
  $('#start').onclick = () => window.PixoTapFeedback?.open()
  $('#reset').onclick = async () => {
    await api('reset-player', {})
    await refresh(true)
    toast('播放器已还原，审批记录保留。')
  }
}
function install(manual) {
  const header = `<section class="intro install-intro">
    <h1>接入指南</h1>
    <div class="install-switch" role="group" aria-label="接入方式">
      <a href="#install" ${manual ? '' : 'aria-current="page"'}>${icon('spark', 17)}AI 接入</a>
      <a href="#install/manual" ${manual ? 'aria-current="page"' : ''}>${icon('code', 17)}手动接入</a>
    </div>
  </section>`
  if (!manual) {
    app.innerHTML = `<div class="install-page">${header}
      <section class="card ai-guide" aria-labelledby="prompt-heading">
        <h2 id="prompt-heading">把这段话发给你的 AI 编程助手</h2>
        <div class="code prompt" id="prompt">${escape(setupPrompt)}</div>
        <div class="setup-actions"><a class="link" href="${download}">${icon('download', 17)}下载 ZIP</a>
        <button type="button" class="btn primary" id="copy-prompt">${icon('copy')}复制提示词</button></div>
      </section></div>`
    $('#copy-prompt').onclick = () => copy(setupPrompt)
    return
  }
  const code = config.demo ? 'http://127.0.0.1:4178' : config.url
  const snippet = '<script defer src="' + code + '/pixotap.js"></script>'
  const block = (value) =>
    `<div class="code"><pre>${escape(value)}</pre><button class="copy" aria-label="复制代码">${icon('copy')}</button></div>`
  app.innerHTML = `<div class="install-page">${header}
    <section class="card guide">
    <h2><b>1</b>启动独立反馈服务</h2>
    <p><a href="/feedback-kit.tar.gz" download>下载本版本接入包</a>，每个项目单独运行一套服务。只在本机试用无需另租服务器。收取外部用户的反馈时，可复用支持 Node.js 24、HTTPS 和持久化存储的主机。</p>
    <p>${config.demo || config.codex?.preview ? '当前播放器使用独立数据库。接入自己的项目时，请在反馈组件源码目录启动专用实例，避免把建议发给示例项目。' : '当前反馈服务已启动。'} 下方命令启动文件模式，审批后自动改代码请看第 3 步。</p>
    ${block('npm start')}
    <h2><b>2</b>把反馈入口放在你想要的位置</h2><p>直接在 &lt;/body&gt; 前放入这行代码，图标将悬浮在右下角。发布时换成自己的 HTTPS 地址，并在服务端配置允许提交的来源。</p>
    ${block(snippet)}
    <p>自定义位置时，改用下面这段。把按钮移到工具栏、侧边栏或菜单里。已有按钮只需加上 data-pixotap-trigger。脚本每页只加载一次。</p>
    ${block('<button type="button" data-pixotap-trigger>\n  <img src="' + code + '/pixotap.png" width="36" height="36" alt="给开发者反馈">\n</button>\n<script defer src="' + code + '/pixotap.js" data-position="manual"></script>')}
    <p><a href="/pixotap.png" download="pixotap.png">下载透明图标</a> · SwiftUI 项目加入 <a href="/native/PixoTapFeedback.swift" download>PixoTapFeedback.swift</a> 和名为 pixotap 的图片。在自定义位置放入按钮，将同一份状态传给根视图。其他平台可按<a href="/docs/API.md" target="_blank" rel="noreferrer">提交接口</a>接入。</p>
    ${block('@State private var showFeedback = false\n\n// 工具栏或页面任意位置\nPixoTapFeedbackButton(isPresented: $showFeedback, size: 28)\n\n// 页面根视图\nPlayerView().pixoTapFeedback(\n    baseURL: URL(string: "' + code + '")!, page: "/player",\n    isPresented: $showFeedback, showsFloatingButton: false\n)')}
    <p>为重要控件加上稳定标识，方便把不同用户的意见归到一起。</p>${block('<button data-pixotap="play">播放</button>')}
    <h2><b>3</b>审批后让 Codex 改代码</h2>
    <p>本地先运行 <code>npm run codex</code> 体验独立播放器。接入自己的项目时，复制 examples/runner.json 为 runner.local.json，设置专用工作副本、基础分支、允许修改的文件和测试命令。每次只启动一个服务。</p>
    ${block('npm run codex -- runner.local.json')}
    <p>打开 <a href="${escape(code)}/#review">作者工作台</a>，核对项目和方案。批准后在「处理记录」查看结果。使用 npm start 的默认文件模式仍可下载 Markdown。</p>
    <p>线上请在服务器配置 HTTPS、作者密钥、独立的运行器密钥和 PIXOTAP_REQUIRE_APPROVAL=1，运行 npm start。在开发机配置相同的运行器密钥，将 runner.local.json 的 service 指向线上地址，再运行下方命令。收件时只需服务器在线，执行修复时开发机也要在线。npm run codex 只连接本机。</p>
    ${block('node runner.mjs runner.local.json')}
    <a class="link" href="/docs/RUNNER.md" rel="noreferrer" target="_blank">部署与运行器说明 ${icon('arrow')}</a></section></div>`
  for (const b of document.querySelectorAll('.copy'))
    b.onclick = () => copy(b.previousElementSibling.textContent)
}
async function copy(text) {
  const current = session
  try {
    await navigator.clipboard.writeText(text)
    if (session === current) toast('已复制')
  } catch {
    if (session !== current) return
    modal('选择并复制', '<textarea readonly></textarea>')
    $('dialog textarea').value = text
    $('dialog textarea').select()
  }
}
const states = {
  rejected: '已搁置',
  file: '文件已生成',
  ready: '待运行器领取',
  applied: '已应用',
  partial: '部分应用',
  failed: '执行失败',
  running: '执行中',
  branch: '已建分支',
}
function evidence(note) {
  const [x, y, w, h] = note.rect.map((v) => v * 100 + '%')
  return `<li><div class="map" title="框选区域" style="aspect-ratio:${note.viewport.width}/${note.viewport.height}"><div style="left:${x};top:${y};width:${w};height:${h}"></div></div>
    <div><p>${escape(note.text)}</p><small>${escape(note.page)} · ${note.viewport.width} × ${note.viewport.height} · v${escape(note.version)} · ${when(note.created)}</small></div></li>`
}
const summaryPreference = 'pt-hide-summary'
let hideSummary = false
try {
  hideSummary = localStorage.getItem(summaryPreference) === 'true'
} catch {
  // Private browsing can limit storage. The toggle still works in this tab.
}
function reviewSummary(summary) {
  if (!summary || tab !== 'pending' || !state.pending.length) return ''
  const topics = summary.highlights
    .map((item) => `<span><b>${item.reports} 份</b>${escape(item.summary)}</span>`)
    .join('')
  return `<details id="review-summary" ${hideSummary ? '' : 'open'}>
    <summary>${icon('spark', 17)}<strong>自动总结</strong>
      <span class="summary-hide">隐藏总结</span><span class="summary-show">查看总结</span>${icon('down', 16)}
    </summary>
    <p>${escape(summary.text)}</p>
    ${topics ? `<div class="summary-topics">${topics}</div>` : ''}
  </details>`
}
function group(g, canEdit) {
  const draft = canEdit && drafts.groups[g.id]
  const change = draft?.edit || g.change
  const hint = draft?.updated
    ? draft.edit
      ? '反馈已更新，草稿已保留。请核对原始建议，重新编辑或确认草稿后再批准。'
      : '反馈已更新，请重新核对原始建议。'
    : ''
  const singleActions = canEdit && state.pending.length > 1
  return `<article class="proposal${canEdit ? ' pending-proposal' : ''}">
    <div class="row">${canEdit ? `<input type="checkbox" name="group" value="${g.id}" aria-label="选择此方案" ${draft.selected ? 'checked' : ''}>` : ''}
    <h3>${escape(g.summary)}</h3><span class="tag">${g.reports} 份反馈</span></div>
    <div class="details">
    ${hint ? `<p class="review-hint">${hint}</p>` : ''}
    <p class="change">${escape(change)}</p>
    ${config.demo && (g.patch || canEdit) ? `<small class="impact">${g.patch && change === g.change ? '演示可直接应用' : '仅生成任务文件'}</small>` : ''}
    ${
      canEdit
        ? `<div class="proposal-tools">
      <button class="edit link" data-id="${g.id}">${icon('edit', 14)} ${draft.updated && draft.edit ? '核对草稿' : '编辑方案'}</button>
      ${
        singleActions
          ? `<button class="link" data-decision="reject" data-id="${g.id}">搁置</button>
        <button class="btn" data-decision="approve" data-id="${g.id}">${icon('check', 15)}批准</button>`
          : ''
      }
    </div>`
        : ''
    }
    <details class="originals" ${!canEdit || g.conflict || draft.updated ? 'open' : ''}><summary>${icon('down', 15)}原始建议 · ${g.notes.length}</summary><ul>${g.notes.map(evidence).join('')}</ul></details>
    </div></article>`
}
function historyRow(b) {
  return `<button class="history" data-batch="${b.id}"><div><strong>${escape(b.summary)}${b.count > 1 ? ' 等 ' + b.count + ' 项' : ''}</strong>
  <small>${when(b.created)} · ${b.mode === 'auto' ? '自动处理' : '作者操作'}</small></div><span class="tag">${escape(statusText(b.status))}</span>${icon('arrow')}</button>`
}
function agentLabel(prefix = '', suffix = '') {
  const name = config.codex?.agentLabel || 'Codex'
  return [prefix, name, suffix].filter(Boolean).join(name === 'Codex' ? ' ' : '')
}
function statusText(status) {
  if (config.codex && status === 'ready') return agentLabel('等待')
  if (config.codex && status === 'running') return agentLabel('', '正在修改和验证')
  return states[status]
}
function previewLink(label) {
  return `<a class="btn primary preview" target="_blank" rel="noopener noreferrer" href="${escape(config.codex.preview)}">${label} ${icon('arrow')}</a>`
}
function review() {
  reconcileDrafts()
  const count = state.pending.length
  const { codex } = config
  const manual = codex || config.requireApproval
  if (manual && tab === 'upcoming') tab = 'pending'
  const tabs = [
    ['pending', '待审批', count],
    ...(manual ? [] : [['upcoming', '自动队列', state.upcoming.length]]),
    ['history', '处理记录', state.history.length],
  ]
  const list = state[tab]
  const caption = codex
    ? '批准后，' +
      escape(agentLabel('', '会修改「')) +
      escape(codex.project) +
      '」并运行测试。' +
      (codex.mode === 'branch'
        ? '通过后保存在独立本地分支。'
        : '通过后更新本地 ' + escape(codex.base) + ' 分支。')
    : !manual && state.automatic
      ? '新反馈将自动处理。关闭全自动后，尚未打包的建议转回待审批。'
      : config.demo
        ? '批准后，支持的改动会显示在演示播放器上，其他建议生成任务文件。'
        : state.runner
          ? '新反馈会自动归并，只有你批准的方案才会交给编程助手。'
          : '新反馈会自动归并。批准后，下载任务文件交给你的编程助手。'
  const empty =
    tab === 'pending' ? '暂无待审批的建议' : tab === 'upcoming' ? '暂无排队中的新建议' : '暂无处理记录'
  app.innerHTML = `<section class="intro review"><div><h1>作者工作台</h1><p>${caption}</p></div>
    ${manual ? (codex?.preview ? previewLink('打开播放器') : '') : `<button id="mode" role="switch" aria-checked="${state.automatic}" class="btn ${state.automatic ? 'enabled' : ''}">${icon('bolt')}全自动 <i class="switch"></i></button>`}</section>
    <section class="card inbox">
    <div class="tabs">${tabs.map(([id, name, num]) => `<button data-tab="${id}" class="${tab === id ? 'active' : ''}">${name} <span>${num}</span></button>`).join('')}</div>
    <div id="changed" hidden>反馈已更新，刷新后请重新核对方案。 ${btn('reload', '刷新', 'undo', 'link')}</div>
    ${drafts.runnerChanged ? `<div class="eta" id="delivery" role="status">交付方式已更改。${state.runner ? '批准后运行器可领取任务并修改代码。' : '批准后仅生成文件。'}请重新核对并勾选方案。</div>` : ''}
    ${reviewSummary(state.summary)}
    ${
      list.length
        ? tab === 'history'
          ? list.map(historyRow).join('')
          : (tab === 'upcoming'
              ? '<p class="eta">将于 ' +
                new Date(state.due).toLocaleTimeString('zh-CN') +
                ' 打包，意见相反的项目将保留待审。</p>'
              : '') + list.map((g) => group(g, tab === 'pending')).join('')
        : `<div class="empty">${icon('box', 38)}<h2>${empty}</h2><p>${config.demo ? '可以到试用页，给播放器留一条建议。' : '用户提交后，工作台会自动更新。'}</p><a class="btn" href="${config.demo ? '#demo' : '#install'}">${config.demo ? '去试用' : '查看接入指南'} ${icon('arrow')}</a></div>`
    }
    ${tab === 'pending' && count ? `<div class="selection"><span id="selected"></span>${btn('reject', '搁置')}${btn('approve', '批准所选', 'check', 'btn primary')}</div>` : ''}
    </section>
    <div class="demo-foot"><span><i></i>${codex ? escape(agentLabel()) + ' · 逐批审批 · 仅限本地 Git' : config.demo ? '演示数据库 · 仅更改本地播放器' : state.runner ? '已启用运行器接口' : '文件交付 · 未启用运行器'}</span>
    ${config.login ? '<button class="link" id="exit">退出登录</button>' : ''}</div>`
  if ($('#exit')) $('#exit').onclick = logout
  $('#reload').onclick = () => refresh(true)
  const summary = $('#review-summary')
  if (summary)
    summary.querySelector('summary').onclick = (event) => {
      event.preventDefault()
      summary.open = !summary.open
      saveSummaryPreference()
    }
  function saveSummaryPreference() {
    if (!summary.isConnected || hideSummary === !summary.open) return
    hideSummary = !summary.open
    try {
      localStorage.setItem(summaryPreference, String(hideSummary))
    } catch {
      toast('本次选择仅在当前标签页生效。')
    }
  }
  if (summary) summary.ontoggle = saveSummaryPreference
  if ($('#mode'))
    $('#mode').onclick = () => {
      const { automatic, runner } = state
      ask(
        automatic ? '关闭全自动？' : '开启全自动？',
        automatic
          ? '尚未打包的建议将转入待审批。已经生成的任务会保留。'
          : '此后收到的建议每批等待 ' +
              state.delay / 1000 +
              ' 秒，自动生成任务文件。已有待审项不变，相反意见仍需取舍。' +
              (config.demo
                ? '演示中支持的改动会立即显示在播放器上。'
                : runner
                  ? '连接的运行器可自动改动代码，请确认其执行范围。'
                  : '未连接运行器时只生成文件。'),
        automatic ? '关闭并转回审批' : '确认开启',
        async () => {
          await api('mode', { automatic: !automatic, runner, confirm: 'auto' })
          tab = automatic ? 'pending' : 'upcoming'
          dialog.close()
          await refresh(true)
        },
      )
    }
  for (const b of document.querySelectorAll('[data-tab]'))
    b.onclick = () => {
      tab = b.dataset.tab
      dirty = false
      review()
      refresh()
    }
  for (const b of app.querySelectorAll('button[data-batch]'))
    b.onclick = () => showBatch(b.dataset.batch).catch(() => toast('无法打开处理记录。'))
  if (!$('#approve')) return
  const selected = () => [...document.querySelectorAll('input[name=group]:checked')].map((c) => c.value)
  function countSelected() {
    const n = selected().length
    $('#selected').textContent = '已选 ' + n + ' 项'
    $('#approve').disabled = $('#reject').disabled = !n
  }
  countSelected()
  for (const c of document.querySelectorAll('input[name=group]'))
    c.onchange = () => {
      const draft = drafts.groups[c.value]
      draft.selected = c.checked
      if (c.checked) {
        drafts.runnerChanged = false
        $('#delivery')?.remove()
        if (!draft.edit) {
          draft.updated = false
          c.closest('.proposal').querySelector('.review-hint')?.remove()
        }
      }
      saveDrafts()
      dirty = true
      countSelected()
    }
  for (const b of document.querySelectorAll('.edit'))
    b.onclick = () => {
      const g = state.pending.find((g) => g.id === b.dataset.id)
      const draft = drafts.groups[g.id]
      modal(
        '编辑改动方案',
        `<p class="explain">本次审批生效，原始意见会保留在任务文件中。${config.demo ? '改写方案将只生成文件，演示不会猜测如何执行。' : ''}</p><textarea maxlength="1600" aria-label="改动方案"></textarea><div class="actions">${draft.edit ? btn('restore', '恢复原方案', 'undo') : ''}${btn('save', '使用此方案', 'check', 'btn primary')}</div>`,
      )
      const area = $('dialog textarea')
      area.value = draft.edit || g.change
      if ($('#restore')) $('#restore').onclick = () => (area.value = g.change)
      area.focus()
      $('#save').onclick = () => {
        const value = area.value.trim()
        if (!value) return toast('请填写方案')
        draft.edit = value === g.change ? undefined : value
        draft.updated = false
        dirty = true
        dialog.close()
        review()
      }
    }
  function decide(action, groupId) {
    const single = groupId && state.pending.find((g) => g.id === groupId)
    if (groupId && !single) return
    const ids = single ? [single.id] : selected(),
      yes = action === 'approve'
    const edits = {}
    if (yes) {
      for (const g of state.pending) {
        if (!ids.includes(g.id)) continue
        const draft = drafts.groups[g.id]
        if (draft.updated && draft.edit) return toast('请先核对有新反馈的草稿，或取消勾选该项。')
        if (g.conflict && !draft.edit) return toast('请编辑相反建议的处理方案，或先取消勾选该项。')
        if (draft.edit) edits[g.id] = draft.edit
      }
    }
    const payload = { action, ids, revision: state.revision, edits }
    ask(
      (yes ? '批准' : '搁置') + (single ? '「' + single.summary + '」？' : '这 ' + ids.length + ' 项方案？'),
      yes
        ? codex
          ? agentLabel('', '将收到所选方案、用户原话和定位信息，修改「') +
            codex.project +
            '」的 ' +
            codex.files.join('、') +
            '。测试通过后' +
            (codex.mode === 'branch' ? '创建本地分支。' : '更新本地 ' + codex.base + ' 分支。') +
            '不会推送或发布。'
          : '将把所选方案、原始意见和验收要求合成一份 Markdown 文件。' +
            (config.demo
              ? '支持的预设会立即应用到演示播放器。'
              : state.runner
                ? '已连接的运行器可以领取并执行任务。'
                : '可下载后交给你的编程助手。')
        : '所选建议会进入处理记录，不生成任务文件。',
      yes ? (codex ? escape(agentLabel('批准并交给')) : '确认批准') : '确认搁置',
      async () => {
        const result = await api('decide', payload)
        for (const id of ids) delete drafts.groups[id]
        saveDrafts()
        dialog.close()
        await refresh(true)
        if (yes) await showBatch(result.id)
        else toast('已搁置，可在处理记录中查看')
      },
    )
  }
  $('#approve').onclick = () => decide('approve')
  $('#reject').onclick = () => decide('reject')
  for (const b of app.querySelectorAll('[data-decision]'))
    b.onclick = () => decide(b.dataset.decision, b.dataset.id)
}
async function showBatch(id, updated) {
  const b = updated || (await api('batch/' + id))
  const applied = ['applied', 'partial'].includes(b.status)
  const waiting = ['ready', 'running'].includes(b.status)
  modal(
    statusText(b.status),
    `<p class="explain">${b.groups.length} 项方案 · ${when(b.created)} · ${b.mode === 'auto' ? '全自动' : '作者操作'}</p>
    ${b.groups.map((g) => group(g, false)).join('')}
    ${waiting ? '<p class="task-state" role="status">此窗口会自动更新，也可以关闭后到「处理记录」查看。</p>' : ''}
    ${b.result ? '<p class="explain result">' + escape(b.result) + '</p>' : ''}
    ${
      b.markdown
        ? `<details class="file"><summary>${icon('down', 16)}查看完整 Agent 文件</summary><pre>${escape(b.markdown)}</pre></details>
    <div class="actions">${b.status === 'failed' || (b.status === 'running' && !config.codex) ? btn('retry', '重新排队', 'undo') : ''}
    ${btn('copy', '复制', 'copy')}${btn('download', '下载 .md', 'download', applied && config.demo ? 'btn' : 'btn primary')}
    ${applied && config.demo ? '<a class="btn primary" href="#demo">查看变化 ' + icon('arrow') + '</a>' : ''}
    ${applied && config.codex?.preview ? previewLink('查看变化') : ''}</div>`
        : ''
    }`,
  )
  dialog.dataset.batch = id
  if (waiting) {
    const heading = dialog.querySelector('h2')
    const active = () => dialog.open && heading.isConnected && dialog.dataset.batch === id
    async function watch() {
      if (!active()) return
      try {
        const next = await api('batch/' + id)
        if (!active()) return
        if (next.status !== b.status) return showBatch(id, next)
      } catch {
        if (active()) dialog.querySelector('.task-state').textContent = '正在等待服务重新连接。'
      }
      if (active()) setTimeout(watch, 1800)
    }
    setTimeout(watch, 1200)
  }
  if (!b.markdown) return
  $('#copy').onclick = () => copy(b.markdown)
  $('#download').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([b.markdown], { type: 'text/markdown;charset=utf-8' }))
    a.download = 'pixotap-' + id + '.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1500)
  }
  if ($('#retry'))
    $('#retry').onclick = () =>
      ask(
        '重新排队？',
        '请先确认旧运行器已经停下且没有应用更改。重新排队可能重复执行同一批任务。',
        '重新排队',
        async () => {
          await api('retry', { id })
          dialog.close()
          await refresh(true)
          await showBatch(id)
        },
      )
}
async function refresh(force = false) {
  if (!state || (!force && (loading || (!config.login && (dialog.open || document.hidden))))) return
  const epoch = ++request
  loading = true
  try {
    const next = await api('state')
    if (epoch !== request) return
    if (!force && (dialog.open || JSON.stringify(next) === JSON.stringify(state))) return
    if (
      !force &&
      dirty &&
      view === 'review' &&
      next.runner === state.runner &&
      next.revision !== state.revision
    ) {
      $('#changed').hidden = false
      return
    }
    state = next
    nav()
    if (view === 'review') {
      dirty = false
      review()
    }
    if (view === 'demo') {
      deck.update(state.player)
      $('#reset').hidden = !Object.keys(state.player).length
    }
  } catch {
    if (epoch === request) toast('工作台暂时无法更新，请检查服务连接。')
  } finally {
    if (epoch === request) loading = false
  }
}
window.addEventListener('hashchange', () => {
  const ticket = takeTicket()
  if (ticket !== null) return enter(null, ticket)
  if (state) {
    route()
    refresh()
  }
})
window.addEventListener('pageshow', (event) => {
  if (event.persisted && config?.login) location.reload()
})
window.addEventListener('pixotap:sent', () => refresh(true))
setInterval(refresh, 3500)
enter(sessionStorage.getItem('pt-author'), initialTicket)
initialTicket = null
