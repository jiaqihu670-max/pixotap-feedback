import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'

const widget = new Script(readFileSync(new URL('../web/pixotap.js', import.meta.url), 'utf8'))

// Mount the real standalone script with just the DOM operations used before the first click.
function mount({ locale, lang, languages = [] }) {
  function element() {
    return {
      style: {},
      children: [],
      setAttribute(key, value) {
        this[key] = value
      },
      append(...children) {
        this.children.push(...children)
      },
      attachShadow() {
        this.shadowRoot = element()
        return this.shadowRoot
      },
    }
  }
  const document = {
    currentScript: { src: '/pixotap.js', dataset: { locale } },
    documentElement: { lang },
    body: element(),
    createElement: element,
    addEventListener() {},
  }
  widget.runInNewContext({
    window: {},
    URL,
    document,
    location: { href: 'https://example.org/' },
    navigator: { languages },
  })
  const [, ui] = document.body.children[0].shadowRoot.children
  const [launch, dialog] = ui.children
  assert.equal(launch['aria-label'], 'PixoTap · ' + dialog['aria-label'])
  assert.equal(dialog.hidden, true)
  return [ui.lang, dialog['aria-label']]
}

test('the feedback icon follows regional browser locales and announces the localized dialog', () => {
  for (const [browser, expected, label] of [
    ['en-GB', 'en', 'Send feedback'],
    ['zh-CN', 'zh-Hans', '给开发者反馈'],
    ['zh-HK', 'zh-Hant', '提供意見回饋'],
    ['ja-JP', 'ja', 'フィードバックを送信'],
    ['ko-KR', 'ko', '의견 보내기'],
    ['es-MX', 'es', 'Enviar comentarios'],
    ['fr-CA', 'fr', 'Donner mon avis'],
    ['de-AT', 'de', 'Feedback geben'],
    ['pt-BR', 'pt', 'Enviar feedback'],
  ]) {
    assert.deepEqual(mount({ languages: [browser] }), [expected, label])
  }
})

test('widget locale override, app language, browser preferences and English fallback', () => {
  const page = { lang: 'es', languages: ['it', 'de'] }
  assert.equal(mount({ ...page, locale: 'zh_Hant' })[0], 'zh-Hant')
  assert.equal(mount({ ...page, locale: 'zh-Hans-TW' })[0], 'zh-Hans')
  assert.equal(mount(page)[0], 'es')
  assert.equal(mount({ ...page, locale: 'auto' })[0], 'de')
  assert.equal(mount({ ...page, lang: 'it' })[0], 'de')
  assert.equal(mount({ languages: ['it'] })[0], 'en')
})

test('size requests can be reviewed across languages without changing original feedback or resolving conflicts', async () => {
  const { plan } = await import('../lib/plan.mjs')
  const { localProposal } = await import('../web/proposals.js')
  const requests = {
    'zh-CN': '放大播放按钮',
    'zh-TW': '請調大播放按鈕',
    en: 'Make the play button larger',
    ja: '再生ボタンを大きくしてください',
    ko: '재생 버튼을 더 크게 해주세요',
    es: 'Un botón más grande',
    fr: 'Un bouton plus grand',
    de: 'Eine größere Taste',
    pt: 'Um botão maior',
  }
  const items = Object.values(requests).map((text, i) => ({ text, report: i, target: 'play', page: '/app' }))
  const groups = plan(items)
  assert.equal(groups.length, 1)
  const [group] = groups
  assert.equal(group.conflict, false)
  const original = structuredClone(group)
  for (const locale of Object.keys(requests)) {
    const display = localProposal(group, locale)
    assert.ok(display.summary && display.change)
    assert.match(display.change, /play/)
    if (!locale.startsWith('zh')) assert.doesNotMatch(display.change, /增大尺寸/)
    if (locale === 'zh-TW') assert.match(display.change, /檢查其他頁面/)
  }
  assert.deepEqual(group, original)
  for (const text of ['Trop grand', 'Nicht größer machen', 'No agrandar', '再生ボタンを小さくして']) {
    const [conflict] = plan([...items, { ...items[0], text, report: 99 }])
    assert.equal(conflict.conflict, true, text)
  }
})
