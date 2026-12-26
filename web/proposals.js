// Localize the plan's fixed descriptions, leaving evidence, authored edits and stored briefs intact.
const labels = {
  'zh-TW': {
    增大尺寸: '增大尺寸',
    缩小尺寸: '縮小尺寸',
    增大字号: '放大字級',
    缩小字号: '縮小字級',
    提高视觉对比度: '提高對比度',
    降低视觉干扰: '降低視覺干擾',
    增加周围间距: '增加間距',
    收紧周围间距: '縮小間距',
    failure: '重現並修復問題，然後驗證原操作',
    visibility: '調整顯示方式並驗證原操作',
    other: '核對標記，僅調整相關介面',
    conflict: '請先核對不同意見並編輯方案',
    check: '檢查其他頁面的相同控制項',
  },
  en: {
    增大尺寸: 'Increase size',
    缩小尺寸: 'Decrease size',
    增大字号: 'Increase font size',
    缩小字号: 'Decrease font size',
    提高视觉对比度: 'Increase contrast',
    降低视觉干扰: 'Reduce visual emphasis',
    增加周围间距: 'Increase spacing',
    收紧周围间距: 'Reduce spacing',
    failure: 'Reproduce and fix the issue, then verify the original action',
    visibility: 'Adjust visibility and verify the original action',
    other: 'Check the selection and change only the relevant UI',
    conflict: 'Review conflicting or ambiguous requests and edit the proposal first',
    check: 'Check this control on other pages',
  },
  ja: {
    增大尺寸: 'サイズを大きくする',
    缩小尺寸: 'サイズを小さくする',
    增大字号: '文字を大きくする',
    缩小字号: '文字を小さくする',
    提高视觉对比度: 'コントラストを上げる',
    降低视觉干扰: '目立ちすぎないようにする',
    增加周围间距: '間隔を広げる',
    收紧周围间距: '間隔を狭める',
    failure: '問題を再現して修正し、元の操作を確認',
    visibility: '表示を調整し、元の操作を確認',
    other: '選択範囲を確認し、該当箇所だけを修正',
    conflict: '意見の相違や曖昧な点を確認し、先に提案を編集してください',
    check: '他のページで同じ項目を確認',
  },
  ko: {
    增大尺寸: '크기 키우기',
    缩小尺寸: '크기 줄이기',
    增大字号: '글자 키우기',
    缩小字号: '글자 줄이기',
    提高视觉对比度: '대비 높이기',
    降低视觉干扰: '강조 줄이기',
    增加周围间距: '간격 늘리기',
    收紧周围间距: '간격 줄이기',
    failure: '문제를 재현하고 수정한 후 원래 동작 확인',
    visibility: '표시 방식을 조정하고 원래 동작 확인',
    other: '선택 영역을 확인하고 해당 UI만 수정',
    conflict: '엇갈리거나 모호한 의견을 검토한 뒤 제안을 먼저 수정하세요',
    check: '다른 페이지의 같은 요소 확인',
  },
  es: {
    增大尺寸: 'Aumentar el tamaño',
    缩小尺寸: 'Reducir el tamaño',
    增大字号: 'Aumentar la letra',
    缩小字号: 'Reducir la letra',
    提高视觉对比度: 'Aumentar el contraste',
    降低视觉干扰: 'Reducir el énfasis visual',
    增加周围间距: 'Aumentar el espacio',
    收紧周围间距: 'Reducir el espacio',
    failure: 'Reproducir y corregir el problema y verificar la acción original',
    visibility: 'Ajustar la visibilidad y verificar la acción original',
    other: 'Revisar la selección y ajustar solo la interfaz afectada',
    conflict: 'Revisar las dudas y los desacuerdos y editar la propuesta primero',
    check: 'Verificar el control en otras páginas',
  },
  fr: {
    增大尺寸: 'Agrandir',
    缩小尺寸: 'Réduire',
    增大字号: 'Agrandir le texte',
    缩小字号: 'Réduire le texte',
    提高视觉对比度: 'Augmenter le contraste',
    降低视觉干扰: 'Réduire la mise en évidence',
    增加周围间距: 'Augmenter l’espacement',
    收紧周围间距: 'Réduire l’espacement',
    failure: 'Reproduire et corriger le problème, puis vérifier l’action initiale',
    visibility: 'Ajuster la visibilité et vérifier l’action initiale',
    other: 'Vérifier la sélection et modifier uniquement la zone concernée',
    conflict: 'Vérifier les avis ambigus ou contradictoires et modifier la proposition avant validation',
    check: 'Vérifier cet élément sur les autres pages',
  },
  de: {
    增大尺寸: 'Vergrößern',
    缩小尺寸: 'Verkleinern',
    增大字号: 'Schrift vergrößern',
    缩小字号: 'Schrift verkleinern',
    提高视觉对比度: 'Kontrast erhöhen',
    降低视觉干扰: 'Hervorhebung verringern',
    增加周围间距: 'Abstand vergrößern',
    收紧周围间距: 'Abstand verkleinern',
    failure: 'Fehler reproduzieren und beheben, dann die ursprüngliche Aktion prüfen',
    visibility: 'Sichtbarkeit ändern und die ursprüngliche Aktion prüfen',
    other: 'Markierung prüfen und nur die betroffene Oberfläche ändern',
    conflict: 'Unklare oder widersprüchliche Wünsche prüfen und zuerst den Vorschlag bearbeiten',
    check: 'Dieses Element auf anderen Seiten prüfen',
  },
  pt: {
    增大尺寸: 'Aumentar o tamanho',
    缩小尺寸: 'Reduzir o tamanho',
    增大字号: 'Aumentar a fonte',
    缩小字号: 'Reduzir a fonte',
    提高视觉对比度: 'Aumentar o contraste',
    降低视觉干扰: 'Reduzir o destaque',
    增加周围间距: 'Aumentar o espaçamento',
    收紧周围间距: 'Reduzir o espaçamento',
    failure: 'Reproduzir e corrigir o problema e verificar a ação original',
    visibility: 'Ajustar a visibilidade e verificar a ação original',
    other: 'Verificar a seleção e alterar apenas a interface afetada',
    conflict: 'Revisar pedidos ambíguos ou contraditórios e editar a proposta primeiro',
    check: 'Verificar o controle em outras páginas',
  },
}

export function localProposal(group, locale, area) {
  const words = labels[locale]
  if (!words || !group.kind || !group.target || !group.title) return group
  const name = group.target === 'area' ? area : group.target
  const goal = group.conflict ? words.conflict : (words[group.kind] ?? words[group.title])
  if (!goal) return group
  const quoted = (note, length) => {
    const chars = Array.from(note.text.replace(/\s+/gu, ' '))
    return '“' + chars.slice(0, length).join('') + (chars.length > length ? '…' : '') + '”'
  }
  const literal = !group.conflict && ['failure', 'visibility', 'other'].includes(group.kind)
  const title = literal ? '“' + group.title + '”' : goal
  const summary = name.split(' > ').at(-1) + ' · ' + title
  // History rows omit notes. Always keep the author's own wording in the batch details.
  if (!group.notes?.length || group.edited) return { ...group, summary }
  const first = group.notes[0]
  const reference = group.notes.find((n) => /\d+(?:\.\d+)?\s*(?:px|pt|rem|em|%|像素|磅)/iu.test(n.text))
  let detail
  if (group.conflict) detail = ''
  else if (group.patch && group.patch.key !== 'contrast') detail = group.patch.value + ' px'
  else if (literal) detail = quoted(first, 110)
  else detail = reference ? quoted(reference, 90) : words.check
  return { summary, change: [group.page, name, goal, detail].filter(Boolean).join(' · ') }
}
