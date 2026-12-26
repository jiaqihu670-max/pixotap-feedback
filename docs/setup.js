import { prompt, download } from './install.js'

const text = document.querySelector('#prompt')
const button = document.querySelector('#copy-prompt')
const label = button.querySelector('span')
const help = document.querySelector('#copy-help')
text.textContent = prompt
button.disabled = false
for (const link of document.querySelectorAll('.download')) link.href = download

function render() {
  const manual = location.hash === '#install/manual'
  document.querySelector('#ai').hidden = manual
  document.querySelector('#manual').hidden = !manual
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === (manual ? '#install/manual' : '#install')) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
}
addEventListener('hashchange', render)
render()

let reset
button.addEventListener('click', async () => {
  clearTimeout(reset)
  help.hidden = true
  label.textContent = '复制提示词'
  try {
    await navigator.clipboard.writeText(prompt)
    label.textContent = '已复制'
    reset = setTimeout(() => (label.textContent = '复制提示词'), 2200)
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
