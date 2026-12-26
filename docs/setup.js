import { languages, promptFor, resolveLocale, repository, version, download } from './install.js?v=0.5.0'
import { messages } from './languages.js?v=0.5.0'

const $ = (selector) => document.querySelector(selector)
const all = (selector) => document.querySelectorAll(selector)
const language = $('#language')
const preferred = () => resolveLocale(navigator.languages?.length ? navigator.languages : navigator.language)
const storageKey = 'pixotap-guide-locale'
const choice = (value) => (Object.hasOwn(languages, value) ? value : 'auto')
let preference = 'auto'
try {
  preference = choice(localStorage.getItem(storageKey))
} catch {}
let locale, t
const overview = $('#overview')
const install = $('#install')
const walkthrough = $('.walkthrough')
let step = 0
let reset
const note = $('#demo-note')
const pick = $('#select-play')
const box = $('#demo-box')
const next = $('#next')
const previous = $('#previous')
const text = $('#prompt')
const button = $('#copy-prompt')
const label = button.querySelector('span')
const help = $('#copy-help')

for (const link of all('.download')) link.href = download
for (const link of all('[data-doc]'))
  link.href = repository + '/blob/v' + version + '/docs/' + link.dataset.doc + '.md'

// This walkthrough only changes a local preview. It never submits a report or starts a job.
let draft = null
let drag = null
function cancelDrag() {
  if (drag && pick.hasPointerCapture(drag.id)) pick.releasePointerCapture(drag.id)
  drag = null
  box.removeAttribute('style')
  pick.classList.remove('dragging')
}

function show(index, fromControl = false) {
  cancelDrag()
  const titles = [t.discover, t.select, t.write, t.review, t.applied]
  const last = titles.length - 1
  if (index < 0 || index > last) return
  if (index === 0 && step === last) draft = null
  step = index
  walkthrough.dataset.step = step
  $('#perspective').textContent = step < 3 ? t.user : step === 3 ? t.owner : t.ai
  $('#action').textContent = titles[step]
  $('#current-step').textContent = step + 1
  $('.player').hidden = step === 3
  $('#feedback').hidden = step !== 0
  pick.hidden = step !== 1
  $('.comment').hidden = step !== 2
  $('.review').hidden = step !== 3
  $('.success').hidden = step !== last
  note.value = draft ?? t.note
  note.placeholder = t.note
  $('#submitted').textContent = note.value.trim() || t.note
  for (const tab of all('[data-show]')) {
    const n = Number(tab.dataset.show)
    tab.setAttribute('aria-pressed', n === step)
    tab.title = n + 1 + ' · ' + titles[n]
    tab.setAttribute('aria-label', tab.title)
  }
  previous.disabled = step === 0
  next.querySelector('span').textContent = step === last ? t.again : t.next
  if (fromControl) {
    const target = [$('#feedback'), pick, note, $('#approve'), next][step]
    target.focus({ preventScroll: true })
    if (step === 2) note.select()
  }
}
function advance() {
  show(step === 4 ? 0 : step + 1)
}
for (const tab of all('[data-show]')) tab.addEventListener('click', () => show(Number(tab.dataset.show)))
for (const control of all('[data-next]')) {
  control.addEventListener('click', () => show(Number(control.dataset.next), true))
}
previous.addEventListener('click', () => {
  show(step - 1)
  if (previous.disabled) next.focus({ preventScroll: true })
})
next.addEventListener('click', advance)
walkthrough.addEventListener('keydown', (event) => {
  if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.target === note) return
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  if (event.key === 'ArrowRight') advance()
  else if (step) show(step - 1)
  $('[data-show="' + step + '"]').focus({ preventScroll: true })
})
note.addEventListener('input', () => {
  draft = note.value
})
note.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.isComposing && !event.shiftKey) {
    event.preventDefault()
    show(3, true)
  }
})

// A tap or keyboard activation selects the example. Dragging also works with a pen or finger.
pick.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return
  pick.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
})
pick.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return
  const area = pick.getBoundingClientRect()
  const x = Math.max(area.left, Math.min(event.clientX, area.right))
  const y = Math.max(area.top, Math.min(event.clientY, area.bottom))
  const w = Math.abs(x - drag.x)
  const h = Math.abs(y - drag.y)
  if (Math.max(w, h) < 4) return
  pick.classList.add('dragging')
  box.style.left = Math.min(x, drag.x) - area.left + 'px'
  box.style.top = Math.min(y, drag.y) - area.top + 'px'
  box.style.width = w + 'px'
  box.style.height = h + 'px'
})
pick.addEventListener('pointercancel', cancelDrag)
pick.addEventListener('lostpointercapture', cancelDrag)
pick.addEventListener('pointerup', (event) => {
  if (drag?.id !== event.pointerId) return
  const dragged = pick.classList.contains('dragging')
  cancelDrag()
  if (dragged) show(2, true)
})

function platform(value) {
  const windows = value === 'windows'
  for (const tab of all('[data-os]')) tab.setAttribute('aria-pressed', tab.dataset.os === value)
  const repo = windows ? '"C:\\Dev\\My App"' : '"/path/to/app"'
  const command = 'node connect.mjs --repo ' + repo
  $('#setup-command').textContent = windows
    ? `$setup = Join-Path $env:TEMP ("pixotap-" + [guid]::NewGuid() + ".json")
'{"entry":"index.html","files":["index.html"],"test":["node","--test"]}' | Set-Content -Encoding UTF8 -LiteralPath $setup
${command} --setup $setup
Remove-Item -LiteralPath $setup`
    : command + ` --entry index.html --test '["node","--test"]'`
  $('#open-command').textContent = command + ' --open'
}
for (const tab of all('[data-os]')) tab.addEventListener('click', () => platform(tab.dataset.os))
platform(/Win/i.test(navigator.userAgentData?.platform ?? navigator.platform) ? 'windows' : 'unix')

function current(selector, hash) {
  for (const link of all(selector + ' a')) {
    if (link.hash === hash) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
}

function route(navigation = false) {
  const manual = location.hash === '#install/manual'
  const setup = manual || location.hash === '#install'
  const changedPage = overview.hidden !== setup
  overview.hidden = setup
  install.hidden = !setup
  $('#ai').hidden = manual
  $('#manual').hidden = !manual
  document.title = 'PixoTap Feedback · ' + (setup ? t.install : t.overview)
  current('#main-nav', setup ? '#install' : '#overview')
  current('#methods', manual ? '#install/manual' : '#install')
  if (navigation && changedPage) {
    $(setup ? '#install h1' : '#overview h1').focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  if (changedPage) draft = null
  show(changedPage ? 0 : step)
}

function translate() {
  locale = preference === 'auto' ? preferred() : preference
  t = messages[locale]
  document.documentElement.lang = locale
  document.querySelector('meta[name="description"]').content = t.lead
  clearTimeout(reset)
  for (const node of all('[data-t]')) node.textContent = t[node.dataset.t]
  language.setAttribute('aria-label', t.language)
  language.replaceChildren(
    new Option(t.auto, 'auto'),
    ...Object.entries(languages).map(([code, name]) => new Option(name, code)),
  )
  language.value = preference
  $('#locale-text').textContent = languages[locale]
  $('#main-nav').setAttribute('aria-label', 'PixoTap Feedback')
  $('#methods').setAttribute('aria-label', t.install)
  previous.title = t.prev
  previous.setAttribute('aria-label', t.prev)
  pick.setAttribute('aria-label', t.select)
  note.setAttribute('aria-label', t.write)
  $('#send').setAttribute('aria-label', t.send)
  $('#send').title = t.send
  text.textContent = promptFor(locale)
  help.hidden = true
  button.disabled = false
  route()
}
language.addEventListener('change', () => {
  preference = choice(language.value)
  try {
    localStorage.setItem(storageKey, preference)
  } catch {}
  translate()
})
addEventListener('languagechange', () => {
  if (preference === 'auto') translate()
})
addEventListener('hashchange', () => route(true))
translate()

button.addEventListener('click', async () => {
  clearTimeout(reset)
  help.hidden = true
  label.textContent = t.copy
  const content = text.textContent
  try {
    await navigator.clipboard.writeText(content)
    if (text.textContent !== content) return
    label.textContent = t.copied
    reset = setTimeout(() => (label.textContent = t.copy), 2200)
  } catch {
    text.focus()
    const range = document.createRange()
    range.selectNodeContents(text)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    help.hidden = false
  }
})
