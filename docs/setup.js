import { languages, promptFor, resolveLocale, repository, version, download } from './install.js?v=0.4.1'
import { messages } from './languages.js?v=0.4.1'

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
const toggle = $('#toggle')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let paused = reduced.matches
let step = 0,
  timer,
  reset
const text = $('#prompt')
const button = $('#copy-prompt')
const label = button.querySelector('span')
const help = $('#copy-help')

for (const link of all('.download')) link.href = download
for (const link of all('[data-doc]'))
  link.href = repository + '/blob/v' + version + '/docs/' + link.dataset.doc + '.md'

function updatePlayback() {
  clearTimeout(timer)
  toggle.setAttribute('aria-label', paused ? t.play : t.pause)
  toggle.title = toggle.getAttribute('aria-label')
  walkthrough.classList.toggle('paused', paused)
  if (!paused && !overview.hidden && !document.hidden) {
    timer = setTimeout(() => show((step + 1) % 3), step === 0 ? 6500 : 4800)
  }
}
function show(index) {
  step = index
  walkthrough.dataset.step = step
  $('#perspective').textContent = [t.user, t.owner, t.ai][step]
  for (const tab of all('[data-show]')) tab.setAttribute('aria-pressed', Number(tab.dataset.show) === step)
  updatePlayback()
}
for (const control of all('[data-show], [data-next]')) {
  control.addEventListener('click', () => {
    paused = true
    const target = Number(control.dataset.show ?? control.dataset.next)
    const fromScene = control.hasAttribute('data-next')
    show(target)
    if (fromScene) $('[data-show="' + target + '"]').focus({ preventScroll: true })
  })
}
$('.scene').addEventListener('focusin', () => {
  paused = true
  updatePlayback()
})
toggle.addEventListener('click', () => {
  paused = !paused
  updatePlayback()
})
document.addEventListener('visibilitychange', updatePlayback)
reduced.addEventListener('change', () => {
  paused = reduced.matches
  updatePlayback()
})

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
  $('#feedback').setAttribute('aria-label', t.demo + ' · ' + t.step1)
  $('#send').setAttribute('aria-label', t.demo + ' · ' + t.step2)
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
