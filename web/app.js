import { translations } from './author-languages.js'
import { localProposal } from './proposals.js'
import { languages, promptFor, resolveLocale, download, version } from './install.js'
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
const language = $('#language')
const preference = 'pt-author-language'
const browserLocale = () =>
  resolveLocale(navigator.languages?.length ? navigator.languages : [navigator.language])
let locale, zh
const t = (cn, en) => (zh ? cn : (translations[locale]?.[en] ?? en))
for (const [code, name] of Object.entries(languages)) {
  const option = new Option(name, code)
  option.lang = code
  language.append(option)
}
const units = (count, cn, en) => count + ' ' + t(cn, en + (count === 1 ? '' : 's'))
function applyLanguage() {
  locale = language.value || browserLocale()
  zh = locale === 'zh-CN'
  document.documentElement.lang = locale
  language.setAttribute('aria-label', t('界面语言', 'Language'))
  language.options[0].text = t('自动', 'Auto')
  $('#nav').setAttribute('aria-label', t('导航', 'Navigation'))
}
try {
  const choice = localStorage.getItem(preference)
  if (Object.hasOwn(languages, choice)) language.value = choice
} catch {
  // The selector still works when persistent storage is unavailable.
}
applyLanguage()
language.onchange = () => {
  try {
    localStorage.setItem(preference, language.value)
  } catch {
    // Keep the new language for this page.
  }
  applyLanguage()
  if (state) route()
  else if ($('#retry-signin')) reconnect(authorKey)
  else if ($('.login')) login()
}
function summaryText(summary) {
  if (zh) return summary.text
  const { reports, groups, notes, conflicts, merged } = summary
  return [
    units(reports, '', 'report'),
    units(notes, '', 'comment'),
    merged ? merged + ' ' + t('已合并', 'merged') : '',
    units(groups, '', 'proposal'),
    conflicts ? units(conflicts, '', 'conflict') : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
const when = (iso) =>
  new Date(iso).toLocaleString(locale, {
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
// The tab remains usable in memory when the browser blocks storage, including its getter.
function readTab(name) {
  try {
    return sessionStorage.getItem(name)
  } catch {
    return null
  }
}
function writeTab(name, value) {
  try {
    if (value == null) sessionStorage.removeItem(name)
    else sessionStorage.setItem(name, value)
    return true
  } catch {
    // A failed write must not revive an older value on reload.
    if (value != null) writeTab(name, null)
    return false
  }
}
// Keep only this tab's review choices, never a copy of the raw feedback.
const draftKey = 'pt-review-v1'
let drafts = { groups: {} },
  warnedAboutStorage = false
try {
  const saved = JSON.parse(readTab(draftKey))
  if (saved?.groups) drafts = saved
} catch {
  writeTab(draftKey, null)
}
function saveDrafts() {
  if (!writeTab(draftKey, JSON.stringify(drafts)) && !warnedAboutStorage) {
    warnedAboutStorage = true
    toast(t('草稿暂时只能保留在本页，请勿重新加载页面。', 'Drafts are only saved in this tab. Keep it open.'))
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
  const data = await res.json().catch((error) => {
    // A proxy may send a non-JSON denial. Respect the HTTP status in that case too.
    if (!res.ok) error.status = res.status
    throw error
  })
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status })
  return data
}
async function api(path, body) {
  const current = session
  try {
    const data = await send('admin/' + path, body, authorKey)
    if (current !== session) throw new Error(t('登录状态已变化', 'Sign-in status changed'))
    return data
  } catch (error) {
    if (current === session && [401, 403].includes(error.status)) login()
    throw error
  }
}
const btn = (id, label, glyph = '', cls = 'btn') =>
  `<button id="${id}" class="${cls}">${glyph ? icon(glyph) : ''}${label}</button>`
function modal(title, html) {
  if (dialog.open) dialog.close()
  delete dialog.dataset.batch
  dialog.innerHTML = `<div class="dialog-top"><h2>${escape(title)}</h2><button class="plain" aria-label="${t('关闭', 'Close')}">${icon('close', 22)}</button></div>${html}`
  dialog.querySelector('.plain').onclick = () => dialog.close()
  dialog.showModal()
}
function ask(title, info, label, action) {
  modal(
    title,
    `<p class="explain">${escape(info)}</p><div class="actions">${btn('cancel', t('取消', 'Cancel'))}${btn('agree', label, '', 'btn primary')}</div>`,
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
  writeTab('pt-author', null)
  writeTab(draftKey, null)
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
  app.innerHTML = `<form class="card login"><img width="48" src="/pixotap.png" alt=""><h1>${t('验证身份', 'Author sign-in')}</h1>
    <p>${t('请使用此服务的管理员密钥登录。', 'Enter the private admin key for this service.')}</p><input aria-label="${t('管理员密钥', 'Admin key')}" name="key" type="password" required autocomplete="current-password">
    <button class="btn primary">${t('登录', 'Sign in')}</button></form>`
  $('form').onsubmit = (e) => {
    e.preventDefault()
    e.target.querySelector('button').disabled = true
    enter(new FormData(e.target).get('key').trim())
  }
}
// Restoring a tab is not a new sign-in. Keep drafts private until the same key succeeds.
function reconnect(key) {
  authorKey = key
  app.innerHTML = `<div class="card login">
    <p>${t('连接失败，请检查反馈服务。', 'Cannot connect. Check the feedback service.')}</p>
    <button class="btn primary" id="retry-signin">${t('刷新', 'Refresh')}</button>
    ${t('<button class="link" id="exit">退出登录</button>', '<button class="link" id="exit">Sign out</button>')}</div>`
  $('#retry-signin').onclick = (event) => {
    event.currentTarget.disabled = true
    enter(authorKey)
  }
  $('#exit').onclick = logout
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
    writeTab('pt-author', authorKey)
    route()
  } catch (error) {
    if (current !== session) return
    const transient = !error.status || error.status >= 500 || [408, 429].includes(error.status)
    if (!state && transient && key && (key === readTab('pt-author') || key === authorKey))
      return reconnect(key)
    login()
    toast(
      ticket !== null
        ? t('授权链接已失效，请从应用重新打开。', 'This link expired. Open a new one from the app.')
        : error.status === 401
          ? t('身份验证失败，请重新登录。', 'Authentication failed. Sign in again.')
          : t('连接失败，请检查反馈服务。', 'Cannot connect. Check the feedback service.'),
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
    if (session === current)
      toast(
        t(
          '本标签页已退出，暂时无法确认服务端会话状态。',
          'Signed out in this tab. Could not verify the server session.',
        ),
      )
  }
}
function nav() {
  const items = [
    ...(config.demo ? [['demo', t('试用反馈', 'Demo')]] : []),
    ['review', t('作者工作台', 'Author dashboard')],
    ['install', t('接入指南', 'Setup')],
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
    <div><h1>${t('框出问题，', 'Point it out. ')}<span>${t('直接反馈', 'Send feedback.')}<svg viewBox="0 0 180 13" preserveAspectRatio="none"><path d="M3 10Q66 -1 177 6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="5"/></svg></span></h1>
    <p>${t('点击右下角的 PixoTap，试着告诉开发者「把播放按钮放大一点」。', 'Click PixoTap in the bottom right and try “Make the play button bigger.”')}</p></div>
    ${btn('start', t('开始框选', 'Select area'), 'select', 'btn primary large')}
    </section>
    <div class="stage">
      <div class="player"></div>
    </div>
    <footer class="demo-foot"><span><i></i>${t('本地演示', 'Local demo')} <em>·</em> ${t('审批通过后，回到这里查看变化', 'Come back after approval to see your changes')}</span>
    <button class="link" id="reset" ${Object.keys(state.player).length ? '' : 'hidden'}>${icon('undo', 15)}${t('还原播放器', 'Reset player')}</button>
    <a class="link" href="#install">${icon('code', 17)}${t('在我的应用里接入', 'Add to my app')} ${icon('arrow', 16)}</a></footer>
    <div class="pointer-note">${t('点这里试试', 'Try it here')}<svg width="46" height="35" viewBox="0 0 46 35" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5q30-6 35 26m-12-7 12 7 6-12"/></svg></div>`
  deck = player($('.player'), icon, state.player)
  const sdk = document.createElement('script')
  sdk.dataset.page = '/player'
  sdk.dataset.version = version
  sdk.dataset.locale = locale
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
    toast(t('播放器已还原，审批记录保留。', 'Player reset. Approval history kept.'))
  }
}
function install(manual) {
  const setupPrompt = promptFor(locale)
  const header = `<section class="intro install-intro">
    <h1>${t('接入指南', 'Setup')}</h1>
    <div class="install-switch" role="group" aria-label="${t('接入方式', 'Setup method')}">
      <a href="#install" ${manual ? '' : 'aria-current="page"'}>${icon('spark', 17)}${t('AI 接入', 'AI setup')}</a>
      <a href="#install/manual" ${manual ? 'aria-current="page"' : ''}>${icon('code', 17)}${t('手动接入', 'Self-host')}</a>
    </div>
  </section>`
  if (!manual) {
    app.innerHTML = `<div class="install-page">${header}
      <section class="card ai-guide" aria-labelledby="prompt-heading">
        <h2 id="prompt-heading">${t('把这段话发给你的 AI 编程助手', 'Send this prompt to your coding assistant')}</h2>
        <div class="code prompt" id="prompt" lang="${locale}">${escape(setupPrompt)}</div>
        <div class="setup-actions"><a class="link" href="${download}">${icon('download', 17)}${t('下载 ZIP', 'Download ZIP')}</a>
        <button type="button" class="btn primary" id="copy-prompt">${icon('copy')}${t('复制提示词', 'Copy prompt')}</button></div>
      </section></div>`
    $('#copy-prompt').onclick = () => copy(setupPrompt)
    return
  }
  const code = config.demo ? 'http://127.0.0.1:4178' : config.url
  const snippet = '<script defer src="' + code + '/pixotap.js" data-locale="auto"></script>'
  const block = (value) =>
    `<div class="code"><pre>${escape(value)}</pre><button class="copy" aria-label="${t('复制代码', 'Copy code')}">${icon('copy')}</button></div>`
  app.innerHTML = `<div class="install-page">${header}
    <section class="card guide">
    <h2><b>1</b>${t('启动独立反馈服务', 'Start a separate feedback service')}</h2>
    <p><a href="/feedback-kit.tar.gz" download>${t('下载本版本接入包', 'Download the kit')}</a>${t('，每个项目单独运行一套服务。只在本机试用无需另租服务器。收取外部用户的反馈时，可复用支持 Node.js 24、HTTPS 和持久化存储的主机。', ' and run one instance per project. Try it locally, then collect feedback from other devices using a server with Node.js 24, HTTPS and persistent storage.')}</p>
    <p>${config.demo || config.codex?.preview ? t('当前播放器使用独立数据库。接入自己的项目时，请在反馈组件源码目录启动专用实例，避免把建议发给示例项目。', 'This player has a separate database. Start a dedicated instance in the kit directory to keep project feedback separate from the demo.') : t('当前反馈服务已启动。', 'This feedback service is running.')} ${t('下方命令启动文件模式，审批后自动改代码请看第 3 步。', 'This command starts file mode. See step 3 for automated fixes after approval.')}</p>
    ${block('npm start')}
    <h2><b>2</b>${t('把反馈入口放在你想要的位置', 'Place the feedback icon')}</h2><p>${t('直接在 &lt;/body&gt; 前放入这行代码，图标将悬浮在右下角。发布时换成自己的 HTTPS 地址，并在服务端配置允许提交的来源。', 'Add this script before &lt;/body&gt; to float the icon at the bottom right. In production use your own HTTPS URL and configure allowed origins on your server.')}</p>
    ${block(snippet)}
    <p>${t('自定义位置时，改用下面这段。把按钮移到工具栏、侧边栏或菜单里。已有按钮只需加上 data-pixotap-trigger。脚本每页只加载一次。', 'To place the button in a toolbar, sidebar or menu, use this snippet instead. Add data-pixotap-trigger to an existing button. Load the script only once per page.')}</p>
    ${block('<button type="button" data-pixotap-trigger>\n  <img src="' + code + '/pixotap.png" width="24" height="24" alt=""> ' + t('给开发者反馈', 'Send feedback') + '\n</button>\n<script defer src="' + code + '/pixotap.js" data-position="manual"></script>')}
    <p>Windows WPF · <a href="/native/PixoTapFeedback.Wpf.cs" download>PixoTapFeedback.Wpf.cs</a><br>Android · <a href="/native/PixoTapFeedback.java" download>PixoTapFeedback.java</a></p>
    <p><a href="/pixotap.png" download="pixotap.png">${t('下载透明图标', 'Download transparent icon')}</a> · ${t('SwiftUI 项目加入', 'For SwiftUI add')} <a href="/native/PixoTapFeedback.swift" download>PixoTapFeedback.swift</a> ${t('和名为 pixotap 的图片。在自定义位置放入按钮，将同一份状态传给根视图。其他平台可按', 'and an image named pixotap. Place the button anywhere and share its state with the root view. For other platforms use the ')}<a href="/docs/API.md" target="_blank" rel="noreferrer">${t('提交接口', 'submission API')}</a>${t('接入。', '.')}</p>
    ${block('@State private var showFeedback = false\n\n// ' + t('工具栏或页面任意位置', 'Anywhere in your view') + '\nPixoTapFeedbackButton(isPresented: $showFeedback, size: 28)\n\n// ' + t('页面根视图', 'Root view') + '\nPlayerView().pixoTapFeedback(\n    baseURL: URL(string: "' + code + '")!, page: "/player",\n    isPresented: $showFeedback, showsFloatingButton: false\n)')}
    <p>${t('为重要控件加上稳定标识，方便把不同用户的意见归到一起。', 'Give important controls stable IDs to group related feedback from different users.')}</p>${block('<button data-pixotap="play"' + t('>播放<', '>Play<') + '/button>')}
    <h2><b>3</b>${t('审批后让 Codex 改代码', 'Let Codex make changes after approval')}</h2>
    <p>${t('本地先运行 ', 'Try the local demo with ')}<code>npm run codex</code>${t(' 体验独立播放器。接入自己的项目时，复制 examples/runner.json 为 runner.local.json，设置专用工作副本、基础分支、允许修改的文件和测试命令。每次只启动一个服务。', '. For a real project copy examples/runner.json to runner.local.json. Configure a dedicated working copy, base branch, allowed files and tests. Start one service at a time.')}</p>
    ${block('npm run codex -- runner.local.json')}
    <p>${t('打开', 'Open')} <a href="${escape(code)}/#review">${t('作者工作台', 'Author dashboard')}</a>${t('，核对项目和方案。批准后在「处理记录」查看结果。使用 npm start 的默认文件模式仍可下载 Markdown。', ' with your private key and check the project and proposals. After approval see History for results. The default npm start mode offers Markdown downloads.')}</p>
    <p>${t('线上请在服务器配置 HTTPS、作者密钥、独立的运行器密钥和 PIXOTAP_REQUIRE_APPROVAL=1，运行 npm start。在开发机配置相同的运行器密钥，将 runner.local.json 的 service 指向线上地址，再运行下方命令。收件时只需服务器在线，执行修复时开发机也要在线。npm run codex 只连接本机。', 'For production configure HTTPS, an author key, a separate runner key and PIXOTAP_REQUIRE_APPROVAL=1. Run npm start on the server. On your development machine set the same runner key and point service in runner.local.json to the hosted URL. Run the command below. Only the server needs to stay online to receive feedback. The development machine must be online for fixes. npm run codex is local only.')}</p>
    ${block('node runner.mjs runner.local.json')}
    <a class="link" href="/docs/RUNNER.md" rel="noreferrer" target="_blank">${t('部署与运行器说明', 'Deployment and runner guide')} ${icon('arrow')}</a></section></div>`
  for (const b of document.querySelectorAll('.copy'))
    b.onclick = () => copy(b.previousElementSibling.textContent)
}
async function copy(text) {
  const current = session
  try {
    await navigator.clipboard.writeText(text)
    if (session === current) toast(t('已复制', 'Copied'))
  } catch {
    if (session !== current) return
    modal(t('选择并复制', 'Select and copy'), '<textarea readonly></textarea>')
    $('dialog textarea').value = text
    $('dialog textarea').select()
  }
}
const states = () => ({
  rejected: t('已搁置', 'Deferred'),
  file: t('文件已生成', 'File ready'),
  ready: t('待运行器领取', 'Waiting for runner'),
  applied: t('已应用', 'Applied'),
  partial: t('部分应用', 'Partially applied'),
  failed: t('执行失败', 'Failed'),
  running: t('执行中', 'Running'),
  branch: t('已建分支', 'Branch created'),
})
function evidence(note) {
  const [x, y, w, h] = note.rect.map((v) => v * 100 + '%')
  return `<li><div class="map" title="${t('框选区域', 'Selected area')}" style="aspect-ratio:${note.viewport.width}/${note.viewport.height}"><div style="left:${x};top:${y};width:${w};height:${h}"></div></div>
    <div><p>${escape(note.text)}</p><small>${escape(note.page)} · ${note.viewport.width} × ${note.viewport.height} · v${escape(note.version)} · ${when(note.created)}</small></div></li>`
}
const summaryPreference = 'pt-hide-summary'
let hideSummary = false
try {
  hideSummary = localStorage.getItem(summaryPreference) === 'true'
} catch {
  // Private browsing can limit storage. The toggle still works in this tab.
}
function proposal(g) {
  return localProposal(g, locale, t('框选区域', 'Selected area'))
}
function reviewSummary(summary) {
  if (!summary || tab !== 'pending' || !state.pending.length) return ''
  const topics = summary.highlights
    .map(
      (item) =>
        `<span><b>${units(item.reports, '份', 'report')}</b>${escape(proposal(state.pending.find((g) => g.id === item.id) || item).summary)}</span>`,
    )
    .join('')
  return `<details id="review-summary" ${hideSummary ? '' : 'open'}>
    <summary>${icon('spark', 17)}<strong>${t('自动总结', 'Summary')}</strong>
      <span class="summary-hide">${t('隐藏总结', 'Hide summary')}</span><span class="summary-show">${t('查看总结', 'Show summary')}</span>${icon('down', 16)}
    </summary>
    <p>${escape(summaryText(summary))}</p>
    ${topics ? `<div class="summary-topics">${topics}</div>` : ''}
  </details>`
}
function group(g, canEdit) {
  const draft = canEdit && drafts.groups[g.id]
  const display = proposal(g)
  const change = draft?.edit || display.change
  const hint = draft?.updated
    ? draft.edit
      ? t(
          '反馈已更新，草稿已保留。请核对原始建议，重新编辑或确认草稿后再批准。',
          'Feedback changed. Your draft was saved. Review the original comments and confirm or edit the draft before approval.',
        )
      : t('反馈已更新，请重新核对原始建议。', 'Feedback changed. Review the original comments again.')
    : ''
  const singleActions = canEdit && state.pending.length > 1
  const title = escape(display.summary)
  return `<article class="proposal${canEdit ? ' pending-proposal' : ''}">
    <div class="row">
    <h3>${canEdit ? `<label><input type="checkbox" name="group" value="${g.id}" aria-label="${t('选择此方案', 'Select proposal')} ${title}" ${draft.selected ? 'checked' : ''}>${title}</label>` : title}</h3>
    <span class="tag">${units(g.reports, '份反馈', 'report')}</span></div>
    <div class="details">
    ${hint ? `<p class="review-hint">${hint}</p>` : ''}
    <p class="change">${escape(change)}</p>
    ${config.demo && (g.patch || canEdit) ? `<small class="impact">${g.patch && !draft?.edit ? t('演示可直接应用', 'Applies to demo') : t('仅生成任务文件', 'Brief only')}</small>` : ''}
    ${
      canEdit
        ? `<div class="proposal-tools">
      <button class="edit link" data-id="${g.id}">${icon('edit', 14)} ${draft.updated && draft.edit ? t('核对草稿', 'Review draft') : t('编辑方案', 'Edit')}</button>
      ${
        singleActions
          ? `<button class="link" data-decision="reject" data-id="${g.id}">${t('搁置', 'Defer')}</button>
        <button class="btn" data-decision="approve" data-id="${g.id}">${icon('check', 15)}${t('批准', 'Approve')}</button>`
          : ''
      }
    </div>`
        : ''
    }
    <details class="originals" ${!canEdit || g.conflict || draft.updated ? 'open' : ''}><summary>${icon('down', 15)}${t('原始建议 · ', 'Original feedback · ')}${g.notes.length}</summary><ul>${g.notes.map(evidence).join('')}</ul></details>
    </div></article>`
}
function historyRow(b) {
  return `<button class="history" data-batch="${b.id}"><div><strong>${escape(proposal(b).summary)}${b.count > 1 ? (zh ? ' 等 ' + b.count + ' 项' : ' · ' + units(b.count, '项方案', 'proposal')) : ''}</strong>
  <small>${when(b.created)} · ${b.mode === 'auto' ? t('自动处理', 'Automatic') : t('作者操作', 'Manual')}</small></div><span class="tag">${escape(statusText(b.status))}</span>${icon('arrow')}</button>`
}
function agentLabel(prefix = '', suffix = '') {
  const label = config.codex?.agentLabel || 'Codex'
  const name = label === '编程助手' ? t('编程助手', 'Coding assistant') : label
  return [prefix, name, suffix].filter(Boolean).join(!zh || name === 'Codex' ? ' ' : '')
}
function statusText(status) {
  if (config.codex && status === 'ready') return agentLabel(t('等待', 'Waiting for'))
  if (config.codex && status === 'running')
    return agentLabel('', t('正在修改和验证', 'is editing and testing'))
  return states()[status] || status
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
    ['pending', t('待审批', 'Pending'), count],
    ...(manual ? [] : [['upcoming', t('自动队列', 'Queue'), state.upcoming.length]]),
    ['history', t('处理记录', 'History'), state.history.length],
  ]
  const list = state[tab]
  const caption = codex
    ? t('批准后，', 'After approval, ') +
      escape(agentLabel('', t('会修改「', 'will update “'))) +
      escape(codex.project) +
      t('」并运行测试。', '” and run tests. ') +
      (codex.mode === 'branch'
        ? t('通过后保存在独立本地分支。', 'Passing changes stay on a separate local branch.')
        : t(
            '通过后更新本地 ' + escape(codex.base) + ' 分支。',
            'Passing changes update the local {branch} branch.',
          ).replace('{branch}', () => escape(codex.base)))
    : !manual && state.automatic
      ? t(
          '新反馈将自动处理。关闭全自动后，尚未打包的建议转回待审批。',
          'New feedback runs automatically. Turn this off to return unprocessed comments to Pending.',
        )
      : config.demo
        ? t(
            '批准后，支持的改动会显示在演示播放器上，其他建议生成任务文件。',
            'Approved changes appear in the demo player when supported. Other changes generate a brief.',
          )
        : state.runner
          ? t(
              '新反馈会自动归并，只有你批准的方案才会交给编程助手。',
              'Feedback is grouped automatically. Only approved proposals go to your coding assistant.',
            )
          : t(
              '新反馈会自动归并。批准后，下载任务文件交给你的编程助手。',
              'Feedback is grouped automatically. Once approved, download the brief and give it to your coding assistant.',
            )
  const empty =
    tab === 'pending'
      ? t('暂无待审批的建议', 'No proposals to review')
      : tab === 'upcoming'
        ? t('暂无排队中的新建议', 'Nothing in the queue')
        : t('暂无处理记录', 'No activity yet')
  app.innerHTML = `<section class="intro review"><div><h1>${t('作者工作台', 'Author dashboard')}</h1><p>${caption}</p></div>
    ${manual ? (codex?.preview ? previewLink(t('打开播放器', 'Open player')) : '') : `<button id="mode" role="switch" aria-checked="${state.automatic}" class="btn ${state.automatic ? 'enabled' : ''}">${icon('bolt')}${t('全自动', 'Automatic')} <i class="switch"></i></button>`}</section>
    <section class="card inbox">
    <div class="tabs">${tabs.map(([id, name, num]) => `<button data-tab="${id}" class="${tab === id ? 'active' : ''}">${name} <span>${num}</span></button>`).join('')}</div>
    <div id="changed" hidden>${t('反馈已更新，刷新后请重新核对方案。', 'Feedback changed. Refresh and review the proposals again.')} ${btn('reload', t('刷新', 'Refresh'), 'undo', 'link')}</div>
    ${drafts.runnerChanged ? `<div class="eta" id="delivery" role="status">${t('交付方式已更改。', 'Delivery mode changed. ')}${state.runner ? t('批准后运行器可领取任务并修改代码。', 'The runner can edit your code after approval.') : t('批准后仅生成文件。', 'Approval will only generate a file.')}${t('请重新核对并勾选方案。', ' Review your selections again.')}</div>` : ''}
    ${reviewSummary(state.summary)}
    ${
      list.length
        ? tab === 'history'
          ? list.map(historyRow).join('')
          : (tab === 'upcoming'
              ? t('<p class="eta">将于 ', '<p class="eta">Batch starts at ') +
                new Date(state.due).toLocaleTimeString(locale) +
                t(' 打包，意见相反的项目将保留待审。</p>', '. Conflicting suggestions stay pending.</p>')
              : '') + list.map((g) => group(g, tab === 'pending')).join('')
        : `<div class="empty">${icon('box', 38)}<h2>${empty}</h2><p>${config.demo ? t('可以到试用页，给播放器留一条建议。', 'Try leaving feedback on the demo player.') : t('用户提交后，工作台会自动更新。', 'New feedback appears here automatically.')}</p><a class="btn" href="${config.demo ? '#demo' : '#install'}">${config.demo ? t('去试用', 'Try demo') : t('查看接入指南', 'View setup guide')} ${icon('arrow')}</a></div>`
    }
    ${tab === 'pending' && count ? `<div class="selection"><span id="selected"></span>${btn('reject', t('搁置', 'Defer'))}${btn('approve', t('批准所选', 'Approve'), 'check', 'btn primary')}</div>` : ''}
    </section>
    <div class="demo-foot"><span><i></i>${codex ? escape(agentLabel()) + t(' · 逐批审批 · 仅限本地 Git', ' · Per-batch approval · Local Git only') : config.demo ? t('演示数据库 · 仅更改本地播放器', 'Demo database · Local player only') : state.runner ? t('已启用运行器接口', 'Runner enabled') : t('文件交付 · 未启用运行器', 'File delivery · Runner disabled')}</span>
    ${config.login ? t('<button class="link" id="exit">退出登录</button>', '<button class="link" id="exit">Sign out</button>') : ''}</div>`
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
      toast(t('本次选择仅在当前标签页生效。', 'This preference is only saved in this tab.'))
    }
  }
  if (summary) summary.ontoggle = saveSummaryPreference
  if ($('#mode'))
    $('#mode').onclick = () => {
      const { automatic, runner } = state
      ask(
        automatic
          ? t('关闭全自动？', 'Turn off automatic mode?')
          : t('开启全自动？', 'Turn on automatic mode?'),
        automatic
          ? t(
              '尚未打包的建议将转入待审批。已经生成的任务会保留。',
              'Unprocessed suggestions will return to Pending. Existing tasks will be kept.',
            )
          : t('此后收到的建议每批等待 ', 'New feedback will be grouped into briefs every ') +
              state.delay / 1000 +
              t(
                ' 秒，自动生成任务文件。已有待审项不变，相反意见仍需取舍。',
                ' seconds. Pending items stay unchanged. Conflicts still need your review. ',
              ) +
              (config.demo
                ? t(
                    '演示中支持的改动会立即显示在播放器上。',
                    'Supported changes appear in the player immediately.',
                  )
                : runner
                  ? t(
                      '连接的运行器可自动改动代码，请确认其执行范围。',
                      'The runner can edit code automatically. Check its allowed scope.',
                    )
                  : t('未连接运行器时只生成文件。', 'With no runner, only a file is generated.')),
        automatic ? t('关闭并转回审批', 'Return to manual review') : t('确认开启', 'Turn on'),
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
    b.onclick = () =>
      showBatch(b.dataset.batch).catch(() => toast(t('无法打开处理记录。', 'Could not open history.')))
  if (!$('#approve')) return
  const selected = () => [...document.querySelectorAll('input[name=group]:checked')].map((c) => c.value)
  function countSelected() {
    const n = selected().length
    $('#selected').textContent = zh ? '已选 ' + n + ' 项' : n + ' ' + t('已选择', 'selected')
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
        t('编辑改动方案', 'Edit proposal'),
        `<p class="explain">${t('本次审批生效，原始意见会保留在任务文件中。', 'Only this approval is affected. Original feedback stays in the brief. ')}${config.demo ? t('改写方案将只生成文件，演示不会猜测如何执行。', 'The demo only generates a file for edited proposals.') : ''}</p><textarea maxlength="1600" aria-label="${t('改动方案', 'Proposal')}"></textarea><div class="actions">${draft.edit ? btn('restore', t('恢复原方案', 'Restore original'), 'undo') : ''}${btn('save', t('使用此方案', 'Use proposal'), 'check', 'btn primary')}</div>`,
      )
      const area = $('dialog textarea')
      const suggested = proposal(g).change
      area.value = draft.edit || suggested
      if ($('#restore')) $('#restore').onclick = () => (area.value = suggested)
      area.focus()
      $('#save').onclick = () => {
        const value = area.value.trim()
        if (!value) return toast(t('请填写方案', 'Enter a proposal.'))
        draft.edit = value === suggested ? undefined : value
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
        if (draft.updated && draft.edit)
          return toast(
            t(
              '请先核对有新反馈的草稿，或取消勾选该项。',
              'Review the draft with new feedback or deselect it.',
            ),
          )
        if (g.conflict && !draft.edit)
          return toast(
            t(
              '请编辑相反建议的处理方案，或先取消勾选该项。',
              'Resolve conflicting suggestions by editing the proposal, or deselect it.',
            ),
          )
        if (draft.edit) edits[g.id] = draft.edit
      }
    }
    const payload = { action, ids, revision: state.revision, edits }
    ask(
      (yes ? t('批准', 'Approve') : t('搁置', 'Defer')) +
        (single
          ? t('「' + single.summary + '」？', ' “' + proposal(single).summary + '”?')
          : t('这 ' + ids.length + ' 项方案？', ' ' + units(ids.length, '项方案', 'proposal') + '?')),
      yes
        ? codex
          ? agentLabel(
              '',
              t(
                '将收到所选方案、用户原话和定位信息，修改「',
                'will receive the selected proposals, original comments and locations and edit these files in “',
              ),
            ) +
            codex.project +
            t('」的 ', '” — ') +
            codex.files.join(t('、', ', ')) +
            t('。测试通过后', '. If tests pass, ') +
            (codex.mode === 'branch'
              ? t('创建本地分支。', 'a local branch is created. ')
              : t('更新本地 ' + codex.base + ' 分支。', 'the local {branch} branch is updated. ').replace(
                  '{branch}',
                  () => codex.base,
                )) +
            t('不会推送或发布。', 'Nothing is pushed or published.')
          : t(
              '将把所选方案、原始意见和验收要求合成一份 Markdown 文件。',
              'A Markdown brief will combine the selected proposals, original feedback and acceptance criteria. ',
            ) +
            (config.demo
              ? t(
                  '支持的预设会立即应用到演示播放器。',
                  'Supported presets will apply to the demo player immediately.',
                )
              : state.runner
                ? t(
                    '已连接的运行器可以领取并执行任务。',
                    'The connected runner can claim and perform the task.',
                  )
                : t('可下载后交给你的编程助手。', 'Download it for your coding assistant.'))
        : t(
            '所选建议会进入处理记录，不生成任务文件。',
            'This moves the selected proposals to History without generating a brief.',
          ),
      yes
        ? codex
          ? escape(agentLabel(t('批准并交给', 'Approve and send to')))
          : t('确认批准', 'Confirm approval')
        : t('确认搁置', 'Confirm deferral'),
      async () => {
        const result = await api('decide', payload)
        for (const id of ids) delete drafts.groups[id]
        saveDrafts()
        dialog.close()
        await refresh(true)
        if (yes) await showBatch(result.id)
        else toast(t('已搁置，可在处理记录中查看', 'Deferred. See History for details.'))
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
    `<p class="explain">${units(b.groups.length, '项方案', 'proposal')} · ${when(b.created)} · ${b.mode === 'auto' ? t('全自动', 'Automatic') : t('作者操作', 'Manual')}</p>
    ${b.groups.map((g) => group(g, false)).join('')}
    ${waiting ? t('<p class="task-state" role="status">此窗口会自动更新，也可以关闭后到「处理记录」查看。</p>', '<p class="task-state" role="status">This window updates automatically. You can also check History later.</p>') : ''}
    ${b.result ? '<p class="explain result">' + escape(b.result) + '</p>' : ''}
    ${
      b.markdown
        ? `<details class="file"><summary>${icon('down', 16)}${t('查看完整 Agent 文件', 'View complete agent brief')}</summary><pre>${escape(b.markdown)}</pre></details>
    <div class="actions">${b.status === 'failed' || (b.status === 'running' && !config.codex) ? btn('retry', t('重新排队', 'Requeue'), 'undo') : ''}
    ${btn('copy', t('复制', 'Copy'), 'copy')}${btn('download', t('下载 .md', 'Download .md'), 'download', applied && config.demo ? 'btn' : 'btn primary')}
    ${applied && config.demo ? t('<a class="btn primary" href="#demo">查看变化 ', '<a class="btn primary" href="#demo">View changes ') + icon('arrow') + '</a>' : ''}
    ${applied && config.codex?.preview ? previewLink(t('查看变化', 'View changes')) : ''}</div>`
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
        if (active())
          dialog.querySelector('.task-state').textContent = t(
            '正在等待服务重新连接。',
            'Waiting for service to reconnect.',
          )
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
        t('重新排队？', 'Requeue?'),
        t(
          '请先确认旧运行器已经停下且没有应用更改。重新排队可能重复执行同一批任务。',
          'First verify the old runner stopped without applying changes. Requeueing can run the same task twice.',
        ),
        t('重新排队', 'Requeue'),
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
    if (epoch === request)
      toast(
        t(
          '工作台暂时无法更新，请检查服务连接。',
          'Could not refresh the dashboard. Check your service connection.',
        ),
      )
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
enter(readTab('pt-author'), initialTicket)
initialTicket = null
