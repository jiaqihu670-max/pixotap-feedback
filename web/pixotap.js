// PixoTap Feedback | MIT | https://github.com/jiaqihu670-max/pixotap-feedback
;(() => {
  'use strict'
  const script = document.currentScript
  if (!script || window.PixoTapFeedback) return
  const options = script.dataset
  const base = new URL(options.endpoint || script.src, location.href).origin
  const messages = {
    en: {
      badge: 'Feedback',
      launch: 'Send feedback',
      edit: 'Edit pin',
      select: 'Drag an area or tap a control',
      changed: 'View changed. Restore it to add pins, or review and send.',
      review: 'Review',
      whole: 'Whole page',
      move: 'Move toolbar',
      close: 'Cancel feedback',
      heading: 'What could be better?',
      placeholder: 'What happened? What would you change?',
      feedback: 'Your feedback',
      privacy: 'Sends notes, page, version and selection geometry. No screenshot.',
      remove: 'Remove',
      more: 'Another',
      send: 'Send',
      sending: 'Sending',
      sent: 'Feedback sent. Thank you!',
      limit: 'Please retry in one minute.',
      failed: 'Could not confirm delivery. Please retry.',
      retry: 'Retry',
    },
    'zh-Hans': {
      badge: '反馈',
      launch: '给开发者反馈',
      edit: '编辑标记',
      select: '拖动框选，或点选控件',
      changed: '页面或窗口已变化。恢复后可继续框选，也可查看并发送。',
      review: '查看标记',
      whole: '整页反馈',
      move: '移动工具条',
      close: '退出反馈',
      heading: '有什么建议？',
      placeholder: '遇到了什么问题？希望怎么改？',
      feedback: '建议内容',
      privacy: '将发送留言、页面标识、版本和框选位置，不含截图。',
      remove: '移除',
      more: '再框一处',
      send: '发送',
      sending: '发送中',
      sent: '反馈已送达，谢谢你的建议！',
      limit: '提交过于频繁，请稍后再试。',
      failed: '未能确认送达，内容已保留，请重试。',
      retry: '重试',
    },
    'zh-Hant': {
      badge: '回饋',
      launch: '提供意見回饋',
      edit: '編輯標記',
      select: '拖曳框選，或點選控制項',
      changed: '頁面或視窗已變更。還原後可繼續框選，也可查看並送出。',
      review: '查看標記',
      whole: '整頁回饋',
      move: '移動工具列',
      close: '取消回饋',
      heading: '有什麼建議？',
      placeholder: '遇到了什麼問題？希望怎麼改？',
      feedback: '您的意見',
      privacy: '只會傳送留言、頁面識別碼、版本和框選位置，不含螢幕截圖。',
      remove: '移除',
      more: '再框一處',
      send: '傳送',
      sending: '傳送中',
      sent: '已收到回饋，謝謝您的建議！',
      limit: '傳送過於頻繁，請稍後再試。',
      failed: '無法確認是否送達，內容已保留，請再試一次。',
      retry: '重試',
    },
    ja: {
      badge: 'フィードバック',
      launch: 'フィードバックを送信',
      edit: 'マークを編集',
      select: '範囲をドラッグするか、項目をタップ',
      changed: '画面が変わりました。元に戻して追加するか、確認して送信してください。',
      review: '確認',
      whole: 'ページ全体',
      move: 'ツールバーを移動',
      close: 'フィードバックをキャンセル',
      heading: 'どこを改善できますか？',
      placeholder: '何が起きましたか？どう変わるとよいですか？',
      feedback: 'ご意見',
      privacy: 'コメント、ページ ID、バージョン、選択範囲の位置と大きさを送信します。画像は送信しません。',
      remove: '削除',
      more: '範囲を追加',
      send: '送信',
      sending: '送信中',
      sent: '送信しました。ありがとうございます！',
      limit: 'しばらくしてからもう一度お試しください。',
      failed: '送信を確認できませんでした。もう一度お試しください。',
      retry: '再試行',
    },
    ko: {
      badge: '의견 보내기',
      launch: '의견 보내기',
      edit: '표시 편집',
      select: '영역을 드래그하거나 항목을 탭하세요',
      changed: '화면이 바뀌었습니다. 원래 화면으로 돌아가 추가하거나 검토 후 보내세요.',
      review: '확인',
      whole: '전체 페이지',
      move: '도구 모음 이동',
      close: '의견 보내기 취소',
      heading: '어떤 점을 개선하면 좋을까요?',
      placeholder: '어떤 문제가 있었나요? 어떻게 바뀌면 좋을까요?',
      feedback: '의견 내용',
      privacy: '의견, 페이지 ID, 버전, 선택 영역의 위치와 크기만 전송합니다. 스크린샷은 포함되지 않습니다.',
      remove: '삭제',
      more: '영역 추가',
      send: '보내기',
      sending: '보내는 중',
      sent: '의견을 보냈습니다. 감사합니다!',
      limit: '잠시 후 다시 시도해 주세요.',
      failed: '전송을 확인할 수 없습니다. 다시 시도해 주세요.',
      retry: '다시 시도',
    },
    es: {
      badge: 'Comentarios',
      launch: 'Enviar comentarios',
      edit: 'Editar marca',
      select: 'Arrastra para marcar un área o toca un elemento',
      changed: 'La vista cambió. Restáurala para añadir marcas o revisa y envía.',
      review: 'Revisar',
      whole: 'Página completa',
      move: 'Mover barra de herramientas',
      close: 'Cancelar envío',
      heading: '¿Qué se podría mejorar?',
      placeholder: '¿Qué ocurrió? ¿Qué cambiarías?',
      feedback: 'Tus comentarios',
      privacy:
        'Se envían los comentarios, el identificador de página, la versión y las coordenadas del área. Sin capturas de pantalla.',
      remove: 'Quitar',
      more: 'Otra zona',
      send: 'Enviar',
      sending: 'Enviando',
      sent: '¡Gracias! Se han enviado tus comentarios.',
      limit: 'Espera un minuto y vuelve a intentarlo.',
      failed: 'No se ha podido confirmar la entrega. Vuelve a intentarlo.',
      retry: 'Reintentar',
    },
    fr: {
      badge: 'Mon avis',
      launch: 'Donner mon avis',
      edit: 'Modifier le repère',
      select: 'Tracez un cadre ou touchez un élément',
      changed: 'La vue a changé. Rétablissez-la pour annoter ou vérifiez et envoyez.',
      review: 'Vérifier',
      whole: 'Page entière',
      move: 'Déplacer la barre d’outils',
      close: 'Annuler le commentaire',
      heading: 'Que souhaitez-vous améliorer\u202f?',
      placeholder: 'Que s’est-il passé\u202f? Que changeriez-vous\u202f?',
      feedback: 'Votre avis',
      privacy:
        'Seuls vos commentaires, l’identifiant de page, la version et les coordonnées de la zone sont envoyés. Aucune capture d’écran.',
      remove: 'Retirer',
      more: 'Autre zone',
      send: 'Envoyer',
      sending: 'Envoi',
      sent: 'Merci\u202f! Votre avis a bien été envoyé.',
      limit: 'Réessayez dans une minute.',
      failed: 'Envoi non confirmé. Veuillez réessayer.',
      retry: 'Réessayer',
    },
    de: {
      badge: 'Feedback',
      launch: 'Feedback geben',
      edit: 'Markierung bearbeiten',
      select: 'Bereich aufziehen oder Element antippen',
      changed: 'Ansicht geändert. Zum Markieren zurückkehren oder prüfen und senden.',
      review: 'Prüfen',
      whole: 'Ganze Seite',
      move: 'Werkzeugleiste verschieben',
      close: 'Feedback abbrechen',
      heading: 'Was können wir verbessern?',
      placeholder: 'Was ist passiert? Was würden Sie ändern?',
      feedback: 'Ihr Feedback',
      privacy: 'Gesendet werden Kommentare, Seiten-ID, Version und Koordinaten der Auswahl. Kein Screenshot.',
      remove: 'Entfernen',
      more: 'Weitere',
      send: 'Senden',
      sending: 'Wird gesendet',
      sent: 'Feedback gesendet. Vielen Dank!',
      limit: 'Bitte in einer Minute erneut versuchen.',
      failed: 'Zustellung unbestätigt. Bitte erneut versuchen.',
      retry: 'Erneut versuchen',
    },
    pt: {
      badge: 'Feedback',
      launch: 'Enviar feedback',
      edit: 'Editar marcação',
      select: 'Arraste para marcar uma área ou toque num item',
      changed: 'A tela mudou. Restaure para marcar ou revise e envie.',
      review: 'Rever',
      whole: 'Página inteira',
      move: 'Mover barra de ferramentas',
      close: 'Cancelar envio',
      heading: 'O que podemos melhorar?',
      placeholder: 'O que aconteceu? O que mudaria?',
      feedback: 'Seu comentário',
      privacy:
        'Enviamos os comentários, o ID da página, a versão e as coordenadas da área. Sem capturas de tela.',
      remove: 'Remover',
      more: 'Outra área',
      send: 'Enviar',
      sending: 'Enviando',
      sent: 'Feedback enviado. Obrigado!',
      limit: 'Aguarde um minuto e tente novamente.',
      failed: 'Não foi possível confirmar o envio. Tente novamente.',
      retry: 'Tentar de novo',
    },
  }
  function language() {
    const locale = options.locale?.trim().toLowerCase()
    const page = locale === 'auto' ? '' : document.documentElement.lang
    const choices = [locale, page, ...(navigator.languages || []), navigator.language]
    for (const choice of choices) {
      if (!choice) continue
      const [code, ...parts] = choice.trim().toLowerCase().split(/[-_]/)
      if (code === 'zh') {
        const traditional =
          parts.includes('hant') ||
          (!parts.includes('hans') && parts.some((p) => ['tw', 'hk', 'mo'].includes(p)))
        return traditional ? 'zh-Hant' : 'zh-Hans'
      }
      if (Object.hasOwn(messages, code)) return code
    }
    return 'en'
  }
  let t
  const host = document.createElement('div')
  host.setAttribute('data-pixotap-widget', '')
  host.style.cssText =
    'all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important'
  const root = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  if (script.nonce) style.nonce = script.nonce
  style.textContent = `
    *{box-sizing:border-box} [hidden]{display:none!important}
    .ui{--l:env(safe-area-inset-left,0px);--r:env(safe-area-inset-right,0px);--t:env(safe-area-inset-top,0px);--b:env(safe-area-inset-bottom,0px);font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:normal;color:#21221f;direction:ltr;text-align:left;color-scheme:light}
    button,textarea{font:inherit;color:inherit;pointer-events:auto}button{border:0;cursor:pointer;background:none;font-weight:550;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;padding:8px 12px;gap:6px;white-space:nowrap}
    button:hover{background:#edf0eb}button:focus-visible,textarea:focus-visible{outline:3px solid #f19b70;outline-offset:2px}
    button:disabled{cursor:default;opacity:.45}
    .launch{--gap:20px;--x:calc(var(--gap) + var(--pixotap-offset-x,0px));--y:calc(var(--gap) + var(--pixotap-offset-y,0px) + var(--avoid,0px));position:fixed;right:calc(var(--x) + var(--r));bottom:calc(var(--y) + var(--b));min-height:44px;max-width:calc(100% - var(--l) - var(--r) - 2 * var(--gap));padding:6px 14px 6px 10px;gap:7px;border-radius:24px;border:1px solid #1e29231f;background:white;box-shadow:0 3px 14px #101b2614,0 1px 3px #101b260d;font-weight:600;line-height:1.3;transition:box-shadow .16s;touch-action:manipulation}
    .launch:hover{background:white;box-shadow:0 4px 16px #101b2626,0 1px 3px #101b2614}
    .launch:active{background:#f4f5f4}
    .launch img{display:block;width:25px;height:25px;object-fit:contain;flex:none}
    .launch span{white-space:normal;overflow-wrap:anywhere}
    .launch.icon-only{width:44px;padding:6px}
    .launch.icon-only img{width:28px;height:28px}
    .launch.left{left:calc(var(--x) + var(--l));right:auto}
    .launch.top{top:calc(var(--y) + var(--t));bottom:auto}
    .layer{position:fixed;inset:0;pointer-events:auto;cursor:crosshair;background:#10241e29;touch-action:none;user-select:none;overscroll-behavior:none}
    .layer.blocked{cursor:default}
    .layer.edit{cursor:default;background:#14221f4d}
    .toolbar,.form,.message{pointer-events:auto;position:fixed;background:#fff;padding:16px;border:1px solid #1d252419;box-shadow:0 12px 55px #1b292631,0 2px 6px #1b292616;border-radius:18px;cursor:auto}
    .toolbar,.message{left:var(--l);right:var(--r);margin-inline:auto;display:flex;align-items:center;gap:10px;width:max-content;max-width:calc(100% - var(--l) - var(--r) - 16px);background:#202622;color:#fff;padding:9px 12px 9px 18px;border-radius:15px;top:calc(12px + var(--t));font-size:13px;overflow-wrap:anywhere}
    .toolbar button:hover,.toolbar button{background:#ffffff21;padding:5px 9px}
    .toolbar button:first-of-type{white-space:normal;min-width:0}
    .toolbar.below{top:auto;bottom:calc(12px + var(--b))}
    .message{top:auto;bottom:calc(80px + var(--b));padding:13px 20px;pointer-events:none}
    .box{position:fixed;border:2px solid #ff693e;border-radius:7px;box-shadow:0 0 0 1px #fff9,inset 0 0 0 1px #fff9;background:#ff844328;pointer-events:none}
    .hover{border:2px dashed #ff693e;background:#fff2}
    .num{display:grid;place-items:center;border-radius:30px;min-width:24px;height:24px;padding:0 6px;font-size:12px;font-weight:700;background:#dc4820;color:#fff;box-shadow:0 0 0 2px white}
    .box .num{position:absolute;top:-6px;left:-6px}
    .box .num:hover{background:#b43313}
    .form{width:354px;max-width:calc(100% - var(--l) - var(--r) - 20px);max-height:calc(100dvh - var(--t) - var(--b) - 20px);overflow:auto;overscroll-behavior:contain;overflow-wrap:anywhere}
    .line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.line button{white-space:normal}.line b{flex:1}.close{font-size:20px;line-height:1;padding:4px 6px}
    textarea{display:block;width:100%;min-height:88px;padding:10px 11px;margin:13px 0 9px;border:1px solid #dedfdb;border-radius:10px;background:#fafaf8;resize:vertical;user-select:text}
    textarea:focus{outline:2px solid #567b6c;outline-offset:0}
    .hint{color:#686f68;font-size:12px;margin-bottom:13px}
    .error{color:#ad3513;font-size:13px;margin:8px 0}
    .send{margin-left:auto;background:#202622;color:white}.send:hover{background:#39453e}
    .more{background:#f2f3ef}.remove{padding:6px;color:#656b65;font-size:13px}
    @media(max-width:540px){.launch{--gap:14px}.toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px;padding:8px 10px;font-size:13px}.toolbar span{grid-column:1/-1;text-align:center}.form{padding:13px}textarea{font-size:16px}.line{gap:5px}.line button{padding:8px}}
    @media(any-pointer:coarse){.line button,.toolbar button{min-width:44px;min-height:44px}textarea{font-size:16px}.box button.num{min-width:32px;height:32px}}
    @media(max-height:450px){.form{padding:10px}.hint{margin-bottom:6px}textarea{min-height:56px;margin:6px 0}}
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
    'launch' +
      (position.endsWith('left') ? ' left' : '') +
      (position.startsWith('top') ? ' top' : '') +
      (options.iconOnly === 'true' ? ' icon-only' : ''),
    '',
    open,
  )
  launch.hidden = manual
  const icon = draw(launch, 'img')
  icon.alt = ''
  icon.referrerPolicy = 'no-referrer'
  icon.src = base + '/pixotap.png'
  const badge = options.iconOnly !== 'true' && draw(launch, 'span')
  // The default corner often contains a bottom tab bar or a fixed action. Inspect
  // only the space we need, and leave an explicitly positioned control alone.
  let placementFrame
  function placeLaunch() {
    if (launch.hidden || options.position || !window.requestAnimationFrame || placementFrame) return
    placementFrame = window.requestAnimationFrame(() => {
      placementFrame = null
      if (launch.hidden || !host.isConnected) return
      launch.style.removeProperty('--avoid')
      if (getComputedStyle(launch).getPropertyValue('--pixotap-offset-y').trim()) return
      const rect = launch.getBoundingClientRect()
      let bottom = rect.bottom
      for (const x of [rect.left + 4, rect.left + rect.width / 2, rect.right - 4]) {
        for (const y of [rect.top + 4, rect.bottom - 4]) {
          for (const el of document.elementsFromPoint(x, y)) {
            if (el === host || !['fixed', 'sticky'].includes(getComputedStyle(el).position)) continue
            const edge = el.getBoundingClientRect().top
            if (edge >= innerHeight / 2 && edge > rect.height + 24) bottom = Math.min(bottom, edge - 12)
          }
        }
      }
      if (bottom < rect.bottom) launch.style.setProperty('--avoid', rect.bottom - bottom + 'px')
    })
  }
  const panel = draw(ui, 'div')
  panel.setAttribute('role', 'dialog')
  function localize() {
    // Re-read the host language on open, including after in-app changes.
    ui.lang = language()
    t = messages[ui.lang]
    if (badge) badge.textContent = t.badge
    launch.title = 'PixoTap · ' + t.launch
    launch.setAttribute('aria-label', launch.title)
    panel.setAttribute('aria-label', t.launch)
  }
  localize()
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
      if (edit < 0) button(b, 'num', String(i + 1), () => showEditor(i), t.edit + ' ' + (i + 1))
      else draw(b, 'span', 'num', String(i + 1))
    })
  }
  // Each report has one location and viewport. Never mix pins from different layouts.
  // The URL is only compared in memory. The outgoing page still uses route() above.
  let locationAtPin
  const viewEvents = ['resize', 'scroll', 'popstate', 'hashchange']
  function captureView() {
    locationAtPin = location.href
    page = route()
    viewport = { width: innerWidth, height: innerHeight, scrollX, scrollY }
  }
  function sameView() {
    return (
      locationAtPin === location.href &&
      viewport.width === innerWidth &&
      viewport.height === innerHeight &&
      Math.abs(viewport.scrollX - scrollX) < 1 &&
      Math.abs(viewport.scrollY - scrollY) < 1
    )
  }
  function canMark() {
    const blocked = notes.length > 0 && !sameView()
    if (blocked !== boxes.hidden) {
      boxes.hidden = blocked
      area.classList.toggle('blocked', blocked)
      bar.firstElementChild.textContent = blocked ? t.changed : t.select
    }
    return !blocked
  }
  function viewChanged() {
    if (!active) return
    if (drag && !sameView()) {
      drag = null
      bar.hidden = false
      marks()
    }
    canMark()
    // A software keyboard can resize the viewport. Keep the composer and draft intact.
    positionForm()
  }
  function open() {
    if (active) return
    localize()
    active = true
    notice?.remove()
    previousFocus = root.activeElement || document.activeElement
    oldOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    host.setAttribute('data-active', '')
    launch.hidden = true
    panel.hidden = false
    notes = []
    lastPayload = null
    area = draw(panel, 'div', 'layer')
    boxes = draw(panel, 'div')
    bar = draw(panel, 'div', 'toolbar')
    form = draw(panel, 'div', 'form')
    // WebKit may retarget the synthetic click after a tap to a newly rendered
    // editor action under the finger (including Remove). The pointer already chose a region.
    area.addEventListener('touchend', (event) => event.preventDefault(), { passive: false })
    area.onpointerdown = (e) => {
      if (edit >= 0 || !e.isPrimary || e.button !== 0 || !canMark()) return
      if (!notes.length) captureView()
      e.preventDefault()
      area.setPointerCapture(e.pointerId)
      drag = [e.clientX, e.clientY]
      bar.hidden = true
    }
    area.onpointermove = (e) => {
      if (edit >= 0 || !e.isPrimary || !canMark()) return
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
      if (!sameView()) return viewChanged()
      const x = e.clientX,
        y = e.clientY
      const tap = Math.hypot(x - drag[0], y - drag[1]) < 7
      const hit = targetAt((x + drag[0]) / 2, (y + drag[1]) / 2)
      const rect = tap ? around(hit, x, y) : dragRect(x, y)
      drag = null
      add({ target: hit.target, rect })
    }
    document.addEventListener('keydown', onKey, true)
    for (const event of viewEvents) window.addEventListener(event, viewChanged)
    window.navigation?.addEventListener('currententrychange', viewChanged)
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
    for (const event of viewEvents) window.removeEventListener(event, viewChanged)
    window.navigation?.removeEventListener('currententrychange', viewChanged)
    locationAtPin = null
    window.visualViewport?.removeEventListener('resize', positionForm)
    window.visualViewport?.removeEventListener('scroll', positionForm)
    document.documentElement.style.overflow = oldOverflow
    panel.replaceChildren()
    panel.hidden = true
    host.removeAttribute('data-active')
    launch.hidden = manual
    placeLaunch()
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
  }
  function onKey(e) {
    // IME candidates own Escape, arrows and Tab until composition ends.
    if (e.isComposing || e.keyCode === 229) return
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
    draw(bar, 'span', '', boxes.hidden ? t.changed : t.select).setAttribute('role', 'status')
    canMark()
    const focus = notes.length
      ? button(bar, '', t.review + ' (' + notes.length + ')', () => showEditor(notes.length - 1))
      : button(bar, '', t.whole, () => add({ target: 'area', rect: [0, 0, 1, 1] }))
    button(bar, '', '↕', () => bar.classList.toggle('below'), t.move)
    button(bar, 'close', '×', close, t.close)
    focus.focus({ preventScroll: true })
  }
  function add(note) {
    if (notes.length >= 8 || !canMark()) return
    if (!notes.length) captureView()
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
    draw(head, 'b', '', t.heading)
    button(head, 'close', '×', close, t.close)
    field = draw(form, 'textarea')
    field.maxLength = 1200
    field.placeholder = t.placeholder
    field.setAttribute('aria-label', t.feedback)
    field.value = note.text
    draw(form, 'div', 'hint', t.privacy)
    const error = draw(form, 'div', 'error')
    error.setAttribute('role', 'alert')
    const row = draw(form, 'div', 'line')
    button(row, 'remove', t.remove, () => {
      notes.splice(index, 1)
      choose()
    })
    const more = notes.length < 8 && button(row, 'more', '＋ ' + t.more, choose)
    const submit = button(row, 'send', t.send + (notes.length > 1 ? ' (' + notes.length + ')' : ''), send)
    const enable = () => {
      note.text = field.value
      submit.disabled = !note.text.trim()
      if (more) more.disabled = submit.disabled
    }
    field.oninput = enable
    enable()
    field.onkeydown = (e) => {
      if (
        e.key === 'Enter' &&
        (e.ctrlKey || e.metaKey) &&
        !e.isComposing &&
        e.keyCode !== 229 &&
        !submit.disabled
      )
        submit.click()
    }
    async function send() {
      if (sending || notes.some((n) => !n.text.trim())) return
      sending = true
      for (const el of form.querySelectorAll('button,textarea')) el.disabled = true
      submit.textContent = t.sending + '…'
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
        notice = draw(ui, 'div', 'message', '✓  ' + t.sent)
        notice.setAttribute('role', 'status')
        const current = notice
        setTimeout(() => current.remove(), 3200)
        window.dispatchEvent(new CustomEvent('pixotap:sent', { detail: { count: notes.length } }))
      } catch (e) {
        sending = false
        error.textContent = e.message === '429' ? t.limit : t.failed
        for (const el of form.querySelectorAll('button,textarea')) el.disabled = false
        submit.textContent = t.retry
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
    const css = getComputedStyle(ui)
    const inset = (name) => (parseFloat(css.getPropertyValue(name)) || 0) + 10
    const low = (view?.offsetTop || 0) + inset('--t')
    const high = (view?.offsetTop || 0) + (view?.height || innerHeight) - inset('--b')
    const start = (view?.offsetLeft || 0) + inset('--l')
    const end = (view?.offsetLeft || 0) + (view?.width || innerWidth) - inset('--r')
    form.style.maxHeight = high - low + 'px'
    form.style.maxWidth = end - start + 'px'
    const left = Math.min(
      end - form.offsetWidth,
      Math.max(start, (x + w / 2) * innerWidth - form.offsetWidth / 2),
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
    placeLaunch()
    const events = ['load', 'resize', 'scrollend']
    if (!options.position) {
      for (const event of events) window.addEventListener?.(event, placeLaunch)
    }
    window.PixoTapFeedback = {
      open,
      close,
      destroy() {
        if (sending) return
        close()
        document.removeEventListener('click', trigger)
        for (const event of events) window.removeEventListener(event, placeLaunch)
        if (placementFrame) window.cancelAnimationFrame(placementFrame)
        host.remove()
        delete window.PixoTapFeedback
      },
    }
  }
  if (document.body) mount()
  else document.addEventListener('DOMContentLoaded', mount, { once: true })
})()
