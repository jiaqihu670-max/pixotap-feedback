// PixoTap Feedback | MIT | https://github.com/jiaqihu670-max/pixotap-feedback
;(() => {
  'use strict'
  const script = document.currentScript
  if (!script || window.PixoTapFeedback) return
  const options = script.dataset
  const base = new URL(options.endpoint || script.src, location.href).origin
  const zh = (options.locale || document.documentElement.lang || navigator.language)
    .toLowerCase()
    .startsWith('zh')
  const t = (cn, en) => (zh ? cn : en)
  const label = t('给开发者反馈', 'Send feedback')
  const host = document.createElement('div')
  host.setAttribute('data-pixotap-widget', '')
  host.style.cssText =
    'all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important'
  const root = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  if (script.nonce) style.nonce = script.nonce
  style.textContent = `
    *{box-sizing:border-box} [hidden]{display:none!important}
    .ui{font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:normal;color:#21221f;direction:ltr;text-align:left}
    button,textarea{font:inherit;color:inherit;pointer-events:auto}button{border:0;cursor:pointer;background:none;font-weight:550;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;padding:8px 12px;gap:6px;white-space:nowrap}
    button:hover{background:#edf0eb}button:focus-visible,textarea:focus-visible{outline:3px solid #f19b70;outline-offset:2px}
    button:disabled{cursor:default;opacity:.45}
    .launch{--gap:24px;position:fixed;right:max(var(--gap),env(safe-area-inset-right));bottom:max(var(--gap),env(safe-area-inset-bottom));background:transparent;padding:0;width:60px;height:60px;transition:transform .2s}
    .launch:hover{background:transparent;transform:translateY(-3px)}
    .launch img{display:block;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 3px 5px #15191826)}
    .launch.left{left:max(var(--gap),env(safe-area-inset-left));right:auto}
    .launch.top{top:max(var(--gap),env(safe-area-inset-top));bottom:auto}
    .layer{position:fixed;inset:0;pointer-events:auto;cursor:crosshair;background:#10241e29;touch-action:none;user-select:none;overscroll-behavior:none}
    .layer.edit{cursor:default;background:#14221f4d}
    .toolbar,.form,.message{pointer-events:auto;position:fixed;background:#fff;padding:16px;border:1px solid #1d252419;box-shadow:0 12px 55px #1b292631,0 2px 6px #1b292616;border-radius:18px;cursor:auto}
    .toolbar,.message{left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:10px;width:max-content;max-width:calc(100% - 16px);background:#202622;color:#fff;padding:9px 12px 9px 18px;border-radius:15px;top:max(14px,env(safe-area-inset-top));font-size:13px}
    .toolbar button:hover,.toolbar button{background:#ffffff21;padding:5px 9px}
    .toolbar.below{top:auto;bottom:max(14px,env(safe-area-inset-bottom))}
    .message{top:auto;bottom:26px;padding:13px 20px}
    .box{position:fixed;border:2px solid #ff693e;border-radius:7px;box-shadow:0 0 0 1px #fff9,inset 0 0 0 1px #fff9;background:#ff844328;pointer-events:none}
    .hover{border:2px dashed #ff693e;background:#fff2}
    .num{display:grid;place-items:center;border-radius:30px;min-width:24px;height:24px;padding:0 6px;font-size:12px;font-weight:700;background:#dc4820;color:#fff;box-shadow:0 0 0 2px white}
    .box .num{position:absolute;top:-6px;left:-6px}
    .box .num:hover{background:#b43313}
    .form{width:min(354px,calc(100% - 20px));max-height:calc(100dvh - 20px);overflow:auto}
    .line{display:flex;align-items:center;gap:8px}.line b{flex:1}.close{font-size:20px;line-height:1;padding:4px 6px}
    textarea{display:block;width:100%;min-height:88px;padding:10px 11px;margin:13px 0 9px;border:1px solid #dedfdb;border-radius:10px;background:#fafaf8;resize:vertical;user-select:text}
    textarea:focus{outline:2px solid #567b6c;outline-offset:0}
    .hint{color:#686f68;font-size:12px;margin-bottom:13px}
    .error{color:#ad3513;font-size:13px;margin:8px 0}
    .send{margin-left:auto;background:#202622;color:white}.send:hover{background:#39453e}
    .more{background:#f2f3ef}.remove{padding:6px;color:#656b65;font-size:13px}
    @media(max-width:540px){.launch{width:54px;height:54px;--gap:16px}.toolbar{gap:6px;padding:8px 10px;font-size:12px}.form{padding:13px}textarea{font-size:16px}.line{gap:5px}.line button{padding:8px}.num{min-width:24px}}
    @media(prefers-reduced-motion:reduce){.launch{transition:none}}
  `
  const ui = document.createElement('div')
  ui.className = 'ui'
  root.append(style, ui)
  function draw(parent, tag, cls, text) {
    const el = document.createElement(tag)
    if (cls) el.className = cls
    if (text) el.textContent = text
    parent.append(el)
    return el
  }
  function button(parent, cls, text, fn, name) {
    const el = draw(parent, 'button', cls, text)
    el.type = 'button'
    if (name) {
      el.setAttribute('aria-label', name)
      el.title = name
    }
    el.onclick = fn
    return el
  }
  function id() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
  }
  function route() {
    if (options.page) return options.page
    if (location.protocol === 'file:') return '/app'
    // Never include search, hash, credentials or common dynamic path identifiers.
    return location.pathname
      .split('/')
      .map((part) => {
        try {
          part = decodeURIComponent(part)
        } catch {
          return ':id'
        }
        return /^[\p{L}_~.-][\p{L}_.~-]{0,39}$/u.test(part) ? part : part ? ':id' : ''
      })
      .join('/')
      .slice(0, 180)
  }
  function targetAt(x, y) {
    const el = document.elementsFromPoint(x, y).find((n) => n !== host)
    if (
      !el ||
      el === document.body ||
      el === document.documentElement ||
      el.closest('[data-pixotap-private]')
    )
      return { target: 'area' }
    const anchor = el.closest('[data-pixotap]')
    const label = anchor?.getAttribute('data-pixotap')
    if (label && /^[\p{L}\p{N}_:. -]{1,100}$/u.test(label))
      return { target: label.trim() || 'area', el: anchor }
    const node = el.closest('button, a, input, textarea, select, [role="button"]') || el
    let n = node
    const parts = []
    while (n && n !== document.body && parts.length < 5) {
      const tag = n.localName
      if (!/^[a-z][a-z0-9-]{0,22}$/.test(tag)) break
      let index = 1
      for (let s = n.previousElementSibling; s; s = s.previousElementSibling) if (s.localName === tag) index++
      parts.unshift(tag + ':nth-of-type(' + index + ')')
      n = n.parentElement
    }
    return { target: parts.join(' > ').slice(-200) || 'area', el: node }
  }
  const position = options.position || 'bottom-right'
  const manual = position === 'manual'
  const launch = button(
    ui,
    'launch' + (position.endsWith('left') ? ' left' : '') + (position.startsWith('top') ? ' top' : ''),
    '',
    open,
    'PixoTap · ' + label,
  )
  launch.hidden = manual
  const icon = draw(launch, 'img')
  icon.alt = ''
  icon.referrerPolicy = 'no-referrer'
  icon.src = base + '/pixotap.png'
  const panel = draw(ui, 'div')
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', label)
  panel.setAttribute('aria-modal', 'true')
  panel.hidden = true
  let notes,
    viewport,
    page,
    active = false,
    sending = false,
    edit = -1
  let previousFocus, oldOverflow, notice, lastPayload, requestId, area, boxes, bar, form, field, drag
  const bound = (v, max = 1) => Math.max(0, Math.min(max, v))
  function dimensions(left, top, right, bottom) {
    const x = bound(left, innerWidth - 1),
      y = bound(top, innerHeight - 1)
    return [
      x / innerWidth,
      y / innerHeight,
      Math.max(1, bound(right, innerWidth) - x) / innerWidth,
      Math.max(1, bound(bottom, innerHeight) - y) / innerHeight,
    ]
  }
  function around(item, x, y) {
    const r = item.el?.getBoundingClientRect()
    if (!r || r.width * r.height > innerWidth * innerHeight * 0.85)
      return dimensions(x - 30, y - 22, x + 30, y + 22)
    return dimensions(r.left - 4, r.top - 4, r.right + 4, r.bottom + 4)
  }
  function box(rect, cls = '') {
    const b = draw(boxes, 'div', 'box ' + cls)
    rect.forEach((v, i) => {
      b.style[['left', 'top', 'width', 'height'][i]] = 100 * v + '%'
    })
    return b
  }
  function marks() {
    boxes.replaceChildren()
    notes.forEach((n, i) => {
      const b = box(n.rect)
      if (edit < 0)
        button(b, 'num', String(i + 1), () => showEditor(i), t('编辑标记 ', 'Edit pin ') + (i + 1))
      else draw(b, 'span', 'num', String(i + 1))
    })
  }
  function open() {
    if (active) return
    active = true
    notice?.remove()
    previousFocus = document.activeElement
    oldOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    host.setAttribute('data-active', '')
    launch.hidden = true
    panel.hidden = false
    page = route()
    viewport = { width: innerWidth, height: innerHeight, scrollX, scrollY }
    notes = []
    lastPayload = null
    area = draw(panel, 'div', 'layer')
    boxes = draw(panel, 'div')
    bar = draw(panel, 'div', 'toolbar')
    form = draw(panel, 'div', 'form')
    area.onpointerdown = (e) => {
      if (edit >= 0 || !e.isPrimary || e.button !== 0) return
      e.preventDefault()
      area.setPointerCapture(e.pointerId)
      drag = [e.clientX, e.clientY]
      bar.hidden = true
    }
    area.onpointermove = (e) => {
      if (edit >= 0 || !e.isPrimary) return
      boxes.querySelector('.hover')?.remove()
      const x = e.clientX,
        y = e.clientY
      if (drag) box(dragRect(x, y), 'hover')
      else if (e.pointerType === 'mouse') {
        const hit = targetAt(x, y)
        if (hit.el) box(around(hit, x, y), 'hover')
      }
    }
    area.onpointercancel = () => {
      drag = null
      bar.hidden = false
      marks()
    }
    area.onpointerup = (e) => {
      if (!drag || !e.isPrimary) return
      const x = e.clientX,
        y = e.clientY
      const tap = Math.hypot(x - drag[0], y - drag[1]) < 7
      const hit = targetAt((x + drag[0]) / 2, (y + drag[1]) / 2)
      const rect = tap ? around(hit, x, y) : dragRect(x, y)
      drag = null
      add({ target: hit.target, rect })
    }
    document.addEventListener('keydown', onKey, true)
    window.visualViewport?.addEventListener('resize', positionForm)
    window.visualViewport?.addEventListener('scroll', positionForm)
    choose()
  }
  function dragRect(x, y) {
    return dimensions(Math.min(x, drag[0]), Math.min(y, drag[1]), Math.max(x, drag[0]), Math.max(y, drag[1]))
  }
  function close() {
    if (!active || sending) return
    active = false
    drag = null
    document.removeEventListener('keydown', onKey, true)
    window.visualViewport?.removeEventListener('resize', positionForm)
    window.visualViewport?.removeEventListener('scroll', positionForm)
    document.documentElement.style.overflow = oldOverflow
    panel.replaceChildren()
    panel.hidden = true
    host.removeAttribute('data-active')
    launch.hidden = manual
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    }
    if (e.key === 'Tab') {
      const keys = [...panel.querySelectorAll('button:not(:disabled),textarea')].filter(
        (el) => el.getClientRects().length,
      )
      const i = keys.indexOf(root.activeElement)
      if (i === -1 || (e.shiftKey ? i === 0 : i === keys.length - 1)) {
        e.preventDefault()
        keys[e.shiftKey ? keys.length - 1 : 0]?.focus()
      }
    }
    if (!e.composedPath().includes(field)) {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) e.preventDefault()
    }
  }
  function choose() {
    edit = -1
    form.hidden = true
    form.replaceChildren()
    area.classList.remove('edit')
    bar.hidden = false
    bar.replaceChildren()
    marks()
    draw(bar, 'span', '', t('拖动框选，或点选控件', 'Drag an area or tap a control'))
    const focus = notes.length
      ? button(bar, '', t('查看标记', 'Review') + ' (' + notes.length + ')', () =>
          showEditor(notes.length - 1),
        )
      : button(bar, '', t('整页反馈', 'Whole page'), () => add({ target: 'area', rect: [0, 0, 1, 1] }))
    button(bar, '', '↕', () => bar.classList.toggle('below'), t('移动工具条', 'Move toolbar'))
    button(bar, 'close', '×', close, t('退出反馈', 'Cancel feedback'))
    focus.focus({ preventScroll: true })
  }
  function add(note) {
    if (notes.length >= 8) return
    notes.push({ ...note, text: '' })
    showEditor(notes.length - 1)
  }
  function showEditor(index) {
    edit = index
    const note = notes[index]
    bar.hidden = true
    area.classList.add('edit')
    marks()
    form.hidden = false
    form.replaceChildren()
    const head = draw(form, 'div', 'line')
    draw(head, 'span', 'num', String(index + 1))
    draw(head, 'b', '', t('有什么建议？', 'What could be better?'))
    button(head, 'close', '×', close, t('退出反馈', 'Cancel feedback'))
    field = draw(form, 'textarea')
    field.maxLength = 1200
    field.placeholder = t('遇到了什么问题？希望怎么改？', 'What happened? What would you change?')
    field.setAttribute('aria-label', t('建议内容', 'Your feedback'))
    field.value = note.text
    draw(
      form,
      'div',
      'hint',
      t(
        '将发送留言、页面标识、版本和框选位置，不含截图。',
        'Sends notes, page, version and selection geometry. No screenshot.',
      ),
    )
    const error = draw(form, 'div', 'error')
    error.setAttribute('role', 'alert')
    const row = draw(form, 'div', 'line')
    button(row, 'remove', t('移除', 'Remove'), () => {
      notes.splice(index, 1)
      choose()
    })
    const more = notes.length < 8 && button(row, 'more', t('＋ 再框一处', '＋ Another'), choose)
    const submit = button(
      row,
      'send',
      t('发送', 'Send') + (notes.length > 1 ? ' (' + notes.length + ')' : ''),
      send,
    )
    const enable = () => {
      note.text = field.value
      submit.disabled = !note.text.trim()
      if (more) more.disabled = submit.disabled
    }
    field.oninput = enable
    enable()
    field.onkeydown = (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing && !submit.disabled) submit.click()
    }
    async function send() {
      if (sending || notes.some((n) => !n.text.trim())) return
      sending = true
      for (const el of form.querySelectorAll('button,textarea')) el.disabled = true
      submit.textContent = t('发送中…', 'Sending…')
      error.textContent = ''
      const data = { page, viewport, version: options.version || '', notes }
      const payload = JSON.stringify(data)
      if (payload !== lastPayload) {
        requestId = id()
        lastPayload = payload
      }
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 12000)
      try {
        const response = await fetch(base + '/api/feedback', {
          method: 'POST',
          body: JSON.stringify({ id: requestId, ...data }),
          headers: { 'Content-Type': 'application/json' },
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
          redirect: 'error',
        })
        if (!response.ok || (await response.json()).id !== requestId) throw new Error(String(response.status))
        sending = false
        close()
        notice = draw(
          ui,
          'div',
          'message',
          t('✓  反馈已送达，谢谢你的建议！', '✓  Feedback sent. Thank you!'),
        )
        notice.setAttribute('role', 'status')
        const current = notice
        setTimeout(() => current.remove(), 3200)
        window.dispatchEvent(new CustomEvent('pixotap:sent', { detail: { count: notes.length } }))
      } catch (e) {
        sending = false
        error.textContent =
          e.message === '429'
            ? t('提交过于频繁，请稍后再试。', 'Please retry in one minute.')
            : t('未能确认送达，内容已保留，请重试。', 'Could not confirm delivery. Please retry.')
        for (const el of form.querySelectorAll('button,textarea')) el.disabled = false
        submit.textContent = t('重试', 'Retry')
        enable()
        positionForm()
      } finally {
        clearTimeout(timeout)
      }
    }
    positionForm()
    field.focus({ preventScroll: true })
  }
  function positionForm() {
    if (!active || edit < 0) return
    const [x, y, w, h] = notes[edit].rect
    const view = window.visualViewport
    const low = (view?.offsetTop || 0) + 10
    const high = low + (view?.height || innerHeight) - 20
    form.style.maxHeight = high - low + 'px'
    const left = Math.min(
      innerWidth - form.offsetWidth - 10,
      Math.max(10, (x + w / 2) * innerWidth - form.offsetWidth / 2),
    )
    const below = (y + h) * innerHeight + 14
    const above = y * innerHeight - form.offsetHeight - 14
    form.style.left = left + 'px'
    form.style.top =
      Math.max(low, Math.min(high - form.offsetHeight, below + form.offsetHeight <= high ? below : above)) +
      'px'
  }
  // Delegate to support toolbars, navigation changes and controls added after mount.
  function trigger(event) {
    if (event.defaultPrevented || active) return
    const control = event.composedPath().find((el) => el.matches?.('[data-pixotap-trigger]'))
    if (!control || control.matches(':disabled,[aria-disabled=true]')) return
    event.preventDefault()
    open()
  }
  function mount() {
    document.body.append(host)
    document.addEventListener('click', trigger)
    window.PixoTapFeedback = {
      open,
      close,
      destroy() {
        if (sending) return
        close()
        document.removeEventListener('click', trigger)
        host.remove()
        delete window.PixoTapFeedback
      },
    }
  }
  if (document.body) mount()
  else document.addEventListener('DOMContentLoaded', mount, { once: true })
})()
