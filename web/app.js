import { player } from './player.js'
const paths = {
  play: '<path d="M6 4.7A1.7 1.7 0 0 1 8.6 3.3l12 7.3a1.7 1.7 0 0 1 0 2.8l-12 7.3A1.7 1.7 0 0 1 6 19.3Z" fill="currentColor" stroke="none"/>',
  pause: '<path stroke-width="4.5" d="M8 5v14M16 5v14"/>',
  next: '<path d="M5 5v14l11-7Z" fill="currentColor"/><path stroke-width="3" d="M19 5v14"/>',
  prev: '<path d="M19 5v14L8 12Z" fill="currentColor"/><path stroke-width="3" d="M5 5v14"/>',
  repeat: '<path d="m16 2 3 3-3 3M4 11v-1q0-5 5-5h10m-11 17-3-3 3-3m12-3v1q0 5-5 5H5"/>',
  shuffle: '<path d="m17 2 4 4-4 4M3 6h2q3 0 5 4m-7 8h2c6 0 8-12 13-12h3m-8 9q2 3 5 3h3m-4-4 4 4-4 4"/>',
  heart:
    '<path d="M20.5 5.5a5.4 5.4 0 0 0-7.7 0L12 6.4l-.8-.9a5.45 5.45 0 0 0-7.7 7.7L12 21l8.5-7.8a5.45 5.45 0 0 0 0-7.7Z"/>',
  select: '<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m4-9 9 3-4 2-2 4Z"/>',
  code: '<path d="m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  box: '<path d="M3 13 6 4h12l3 9v6H3ZM3 13h5l2 3h4l2-3h5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m15 5 4 4M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1Z"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2"/>',
  bolt: '<path d="M13 2 3 14h8l-1 8 11-13h-9Z"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M3 16v4h18v-4"/>',
  undo: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
}
const icon = (id, size = 18) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[id]}</svg>`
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
  authorKey = sessionStorage.getItem('pt-author')
const edits = new Map()
function toast(message) {
  clearTimeout(timer)
  $('#toast').textContent = message
  $('#toast').hidden = false
  timer = setTimeout(() => ($('#toast').hidden = true), 3500)
}
async function api(path, body) {
  const headers = { 'X-PixoTap': 'author' }
  if (authorKey) headers.Authorization = 'Bearer ' + authorKey
  if (body) headers['Content-Type'] = 'application/json'
  const res = await fetch('/api/admin/' + path, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body && JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status })
  return data
}
const btn = (id, label, glyph = '', cls = 'btn') =>
  `<button id="${id}" class="${cls}">${glyph ? icon(glyph) : ''}${label}</button>`
function modal(title, html) {
  if (dialog.open) dialog.close()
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
function login() {
  app.innerHTML = `<form class="card login"><img width="48" src="/pixotap.png" alt=""><h1>作者工作台</h1>
    <p>输入此服务的管理员密钥来管理反馈。</p><input aria-label="管理员密钥" name="key" type="password" required autocomplete="current-password">
    <button class="btn primary">进入工作台</button></form>`
  $('form').onsubmit = async (e) => {
    e.preventDefault()
    authorKey = new FormData(e.target).get('key').trim()
    try {
      state = await api('state')
      sessionStorage.setItem('pt-author', authorKey)
      route()
    } catch (err) {
      authorKey = null
      toast(err.message)
    }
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
  edits.clear()
  dirty = false
  const hash = location.hash.slice(1)
  view = ['install', 'review'].includes(hash) ? hash : config.demo ? 'demo' : 'review'
  nav()
  if (view === 'demo') demo()
  if (view === 'review') review()
  if (view === 'install') install()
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
  sdk.dataset.version = '0.1.0'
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
function install() {
  const code = config.demo ? 'http://127.0.0.1:4178' : config.url
  const snippet = '<script defer src="' + code + '/pixotap.js"></script>'
  const block = (value) =>
    `<div class="code"><pre>${escape(value)}</pre><button class="copy" aria-label="复制代码">${icon('copy')}</button></div>`
  app.innerHTML = `<section class="intro"><div><h1>接入你的应用</h1><p>一个项目运行一个服务。小组件支持网页、Electron 和 WebView。</p></div></section>
    <section class="card guide">
    <h2><b>1</b>启动独立反馈服务</h2>
    <p>使用 Node.js 24 或更高版本，无需安装依赖。${config.demo ? '试用页使用独立数据库，正式接入请在另一个终端运行以下命令。' : '当前反馈服务已启动。'}</p>
    ${block('git clone https://github.com/jiaqihu670-max/pixotap-feedback.git\ncd pixotap-feedback\nnpm start')}
    <h2><b>2</b>在页面中粘贴一行代码</h2><p>将它放在 &lt;/body&gt; 前。发布时换成自己的 HTTPS 地址，并在服务端配置允许提交的来源。</p>
    ${block(snippet)}
    <p>可选：给重要控件加上稳定标识，方便把不同用户的意见归到一起。</p>${block('<button data-pixotap="play">播放</button>')}
    <h2><b>3</b>审批并交给编程助手</h2>
    <p>打开 <a href="${escape(code)}/#review">作者工作台</a>，核对改动并下载 Markdown。也可以配置独立运行器，让编程助手在 Git 工作副本中处理获批任务。</p>
    <a class="link" href="https://github.com/jiaqihu670-max/pixotap-feedback/blob/main/README.zh-CN.md" rel="noreferrer" target="_blank">部署与自动化文档 ${icon('arrow')}</a></section>`
  for (const b of document.querySelectorAll('.copy'))
    b.onclick = () => copy(b.previousElementSibling.textContent)
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    toast('已复制')
  } catch {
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
function group(g, canEdit) {
  return `<article class="proposal">
    <div class="row">${canEdit ? `<input type="checkbox" name="group" value="${g.id}" aria-label="选择此方案" checked>` : ''}
    <h3>${escape(g.summary)}</h3><span class="tag">${g.reports} 份反馈</span></div>
    <div class="details">
    <p class="change">${escape(g.change)}</p>
    ${canEdit ? `<button class="edit link" data-id="${g.id}">${icon('edit', 14)} 编辑方案</button>` : ''}
    ${config.demo && (g.patch || canEdit) ? `<small class="impact">${g.patch ? '演示可直接应用' : '仅生成任务文件'}</small>` : ''}
    <details open><summary>${icon('down', 15)}原始建议 · ${g.notes.length}</summary><ul>${g.notes.map(evidence).join('')}</ul></details>
    </div></article>`
}
function historyRow(b) {
  return `<button class="history" data-batch="${b.id}"><div><strong>${escape(b.summary)}${b.count > 1 ? ' 等 ' + b.count + ' 项' : ''}</strong>
  <small>${when(b.created)} · ${b.mode === 'auto' ? '自动处理' : '作者操作'}</small></div><span class="tag">${states[b.status]}</span>${icon('arrow')}</button>`
}
function review() {
  const count = state.pending.length
  const tabs = [
    ['pending', '待审批', count],
    ['upcoming', '自动队列', state.upcoming.length],
    ['history', '处理记录', state.history.length],
  ]
  const list = state[tab]
  const caption = state.automatic
    ? '自动处理新反馈，未发送的任务可随时转回审批。'
    : '新反馈会自动归并，只有你批准的方案才会交给编程助手。'
  const empty =
    tab === 'pending' ? '暂无待审批的建议' : tab === 'upcoming' ? '暂无排队中的新建议' : '暂无处理记录'
  app.innerHTML = `<section class="intro review"><div><h1>作者工作台</h1><p>${caption}</p></div>
    <button id="mode" role="switch" aria-checked="${state.automatic}" class="btn ${state.automatic ? 'enabled' : ''}">${icon('bolt')}全自动 <i class="switch"></i></button></section>
    <section class="card inbox">
    <div class="tabs">${tabs.map(([id, name, num]) => `<button data-tab="${id}" class="${tab === id ? 'active' : ''}">${name} <span>${num}</span></button>`).join('')}</div>
    <div id="changed" hidden>收到新反馈，刷新后请重新核对方案。 ${btn('reload', '刷新', 'undo', 'link')}</div>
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
    <div class="demo-foot"><span><i></i>${config.demo ? '演示数据库 · 仅更改本地播放器' : state.runner ? '已启用运行器接口' : '文件交付 · 未启用运行器'}</span>
    ${config.login ? '<button class="link" id="exit">退出登录</button>' : ''}</div>`
  if ($('#exit'))
    $('#exit').onclick = () => {
      sessionStorage.removeItem('pt-author')
      location.reload()
    }
  $('#reload').onclick = () => refresh(true)
  $('#mode').onclick = () =>
    ask(
      state.automatic ? '关闭全自动？' : '开启全自动？',
      state.automatic
        ? '尚未打包的建议将转入待审批。已经生成的任务会保留。'
        : '此后收到的建议每批等待 ' +
            state.delay / 1000 +
            ' 秒，自动生成任务文件。已有待审项不变，相反意见仍需取舍。' +
            (config.demo
              ? '演示中支持的改动会立即显示在播放器上。'
              : state.runner
                ? '连接的运行器可自动改动代码，请确认其执行范围。'
                : '未连接运行器时只生成文件。'),
      state.automatic ? '关闭并转回审批' : '确认开启',
      async () => {
        await api('mode', { automatic: !state.automatic, confirm: 'auto' })
        tab = state.automatic ? 'pending' : 'upcoming'
        dialog.close()
        await refresh(true)
      },
    )
  for (const b of document.querySelectorAll('[data-tab]'))
    b.onclick = () => {
      tab = b.dataset.tab
      edits.clear()
      dirty = false
      review()
      refresh()
    }
  for (const b of document.querySelectorAll('[data-batch]')) b.onclick = () => showBatch(b.dataset.batch)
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
      dirty = true
      countSelected()
    }
  for (const b of document.querySelectorAll('.edit'))
    b.onclick = () => {
      const g = state.pending.find((g) => g.id === b.dataset.id)
      modal(
        '编辑改动方案',
        `<p class="explain">本次审批生效，原始意见会保留在任务文件中。${config.demo ? '改写方案将只生成文件，演示不会猜测如何执行。' : ''}</p><textarea maxlength="1600" aria-label="改动方案"></textarea><div class="actions">${btn('save', '使用此方案', 'check', 'btn primary')}</div>`,
      )
      const area = $('dialog textarea')
      area.value = edits.get(g.id) || g.change
      area.focus()
      $('#save').onclick = () => {
        const value = area.value.trim()
        if (!value) return toast('请填写方案')
        edits.set(g.id, value)
        b.previousElementSibling.textContent = value
        if (config.demo)
          b.nextElementSibling.textContent =
            value === g.change && g.patch ? '演示可直接应用' : '仅生成任务文件'
        dirty = true
        dialog.close()
      }
    }
  function decide(action) {
    const ids = selected(),
      yes = action === 'approve'
    const payload = { action, ids, revision: state.revision, edits: Object.fromEntries(edits) }
    const blocked = state.pending.find(
      (g) => ids.includes(g.id) && g.conflict && (!edits.get(g.id) || edits.get(g.id) === g.change),
    )
    if (yes && blocked) return toast('请编辑相反建议的处理方案，或先取消勾选该项。')
    ask(
      (yes ? '批准' : '搁置') + '这 ' + ids.length + ' 项方案？',
      yes
        ? '将把所选方案、原始意见和验收要求合成一份 Markdown 文件。' +
            (config.demo
              ? '支持的预设会立即应用到演示播放器。'
              : state.runner
                ? '已连接的运行器可以领取并执行任务。'
                : '可下载后交给你的编程助手。')
        : '所选建议会进入处理记录，不生成任务文件。',
      yes ? '确认批准' : '确认搁置',
      async () => {
        const result = await api('decide', payload)
        dialog.close()
        await refresh(true)
        if (yes) await showBatch(result.id)
        else toast('已搁置，可在处理记录中查看')
      },
    )
  }
  $('#approve').onclick = () => decide('approve')
  $('#reject').onclick = () => decide('reject')
}
async function showBatch(id) {
  const b = await api('batch/' + id)
  const applied = ['applied', 'partial'].includes(b.status)
  modal(
    states[b.status],
    `<p class="explain">${b.groups.length} 项方案 · ${when(b.created)} · ${b.mode === 'auto' ? '全自动' : '作者操作'}</p>
    ${b.groups.map((g) => group(g, false)).join('')}
    ${b.result ? '<p class="explain">' + escape(b.result) + '</p>' : ''}
    ${
      b.markdown
        ? `<details class="file"><summary>${icon('down', 16)}查看完整 Agent 文件</summary><pre>${escape(b.markdown)}</pre></details>
    <div class="actions">${['failed', 'running'].includes(b.status) ? btn('retry', '重新排队', 'undo') : ''}
    ${btn('copy', '复制', 'copy')}${btn('download', '下载 .md', 'download', applied && config.demo ? 'btn' : 'btn primary')}
    ${applied && config.demo ? '<a class="btn primary" href="#demo">查看变化 ' + icon('arrow') + '</a>' : ''}</div>`
        : ''
    }`,
  )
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
        },
      )
}
let request = 0
async function refresh(force = false) {
  if (!force && (loading || dialog.open || document.hidden || (config.login && !authorKey))) return
  const epoch = ++request
  loading = true
  try {
    const next = await api('state')
    if (epoch !== request) return
    if (!force && (dialog.open || JSON.stringify(next) === JSON.stringify(state))) return
    if (!force && dirty && view === 'review') {
      $('#changed').hidden = false
      return
    }
    state = next
    nav()
    if (view === 'review') {
      edits.clear()
      dirty = false
      review()
    }
    if (view === 'demo') {
      deck.update(state.player)
      $('#reset').hidden = !Object.keys(state.player).length
    }
  } catch (e) {
    if (e.status === 401) {
      authorKey = null
      login()
    }
    toast('工作台暂时无法更新，请检查服务连接。')
  } finally {
    if (epoch === request) loading = false
  }
}
async function init() {
  config = await (await fetch('/api/config')).json()
  if (config.login && !authorKey) login()
  else {
    try {
      state = await api('state')
      route()
    } catch (e) {
      if (e.status !== 401) throw e
      authorKey = null
      login()
    }
  }
  window.addEventListener('hashchange', () => {
    if (state) {
      route()
      refresh()
    }
  })
  window.addEventListener('pixotap:sent', () => refresh(true))
  setInterval(refresh, 3500)
}
init().catch(() => {
  app.textContent = '连接失败，请确认 PixoTap Feedback 服务正在运行，然后刷新页面。'
})
