// Shared by GitHub Pages and self-hosted dashboards. No project URL or credentials.
export const repository = 'https://github.com/jiaqihu670-max/pixotap-feedback'
export const version = '0.5.0'
export const download =
  repository + '/releases/download/v' + version + '/PixoTap-Feedback-' + version + '.zip'

export const languages = Object.freeze({
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  pt: 'Português',
})

export function resolveLocale(preferences) {
  for (const value of Array.isArray(preferences) ? preferences : [preferences]) {
    const locale = String(value || '')
      .toLowerCase()
      .replaceAll('_', '-')
    const base = locale.split('-')[0]
    if (base === 'zh') {
      if (locale.includes('-hans')) return 'zh-CN'
      return /-(hant|tw|hk|mo)(-|$)/.test(locale) ? 'zh-TW' : 'zh-CN'
    }
    if (Object.hasOwn(languages, base)) return base
  }
  return 'en'
}

const tag = 'v' + version
const prompts = {
  'zh-CN': `请从 ${repository} 下载 ${tag} 到项目外，先读 docs/CONNECT.md，再直接为当前项目接入 PixoTap。按项目平台接入带图标和文字的「反馈」按钮，普通用户只看到该入口，可免登录框选留言。只有验证通过的作者能进入工作台，查看可隐藏的自动总结并审批。只有我点批准后，才让我的 AI 在独立分支修改代码并测试，不推送、不发布。请分别验证两种身份，在作者端打开工作台，勿分享凭据。`,
  'zh-TW': `請從 ${repository} 下載 ${tag} 到專案外，先讀 docs/CONNECT.md，再直接為目前專案整合 PixoTap。依平台加入含圖示及文字的「回饋」按鈕，一般使用者只看到該入口，可免登入框選並留言。只有通過驗證的作者能進入工作台、檢視可隱藏的自動摘要並審核。等我按下核准後，才讓我的 AI 在獨立分支修改程式碼並測試，不推送、不發布。請分別驗證兩種身分，在作者端開啟工作台，勿分享憑證。`,
  en: `Download ${tag} of ${repository} outside this project. Read docs/CONNECT.md and integrate PixoTap here. Use the platform’s labeled Feedback button as the only public control to select an area and comment without signing in. Only the verified owner may open the dashboard, view or hide automatic summaries and approve changes. Only after I approve, have my AI edit and test on a separate branch. Do not push or publish. Test both roles and open the owner's dashboard privately. Never share credentials.`,
  ja: `${repository} の ${tag} をプロジェクト外にダウンロードし、docs/CONNECT.md を読んでから、このプロジェクトに PixoTap を導入してください。一般ユーザーにはアイコンと文字付きのフィードバックボタンだけを表示し、ログインなしで範囲を選んでコメントできるようにします。ダッシュボードで自動要約の表示・非表示と承認ができるのは認証済みの作者だけです。私の承認後に限り、私の AI が別ブランチで修正とテストを行います。プッシュも公開もしないでください。両方の権限を確認し、認証情報を共有せずに作者の端末でダッシュボードを開いてください。`,
  ko: `${repository}에서 ${tag} 버전을 프로젝트 외부에 내려받고 docs/CONNECT.md를 읽은 뒤 이 프로젝트에 PixoTap을 연동해 주세요. 일반 사용자는 아이콘과 텍스트가 있는 피드백 버튼만 보고 로그인 없이 영역을 선택해 의견을 보낼 수 있어야 합니다. 인증된 제작자만 대시보드에 들어가 자동 요약을 보거나 숨기고 변경을 승인할 수 있습니다. 제가 승인한 뒤에만 제 AI가 별도 브랜치에서 수정하고 테스트하도록 해 주세요. 푸시하거나 배포하지 마세요. 두 권한을 각각 확인한 뒤 인증 정보를 공유하지 말고 제작자 기기에서 대시보드를 열어 주세요.`,
  es: `Descarga ${tag} de ${repository} fuera del proyecto. Lee docs/CONNECT.md e integra PixoTap aquí. Muestra a los usuarios solo un botón de comentarios con icono y texto para marcar una zona y comentar sin iniciar sesión. Solo el propietario verificado puede acceder al panel, ver u ocultar los resúmenes automáticos y aprobar cambios. Solo cuando yo apruebe, mi IA debe modificar y probar el código en una rama separada. No hagas push ni publiques. Verifica ambos roles y abre el panel en el equipo del propietario sin compartir credenciales.`,
  fr: `Télécharge ${tag} de ${repository} en dehors du projet. Lis docs/CONNECT.md et intègre PixoTap ici. Les utilisateurs ne voient qu’un bouton avec icône et libellé pour sélectionner une zone et laisser un avis sans se connecter. Seul le propriétaire authentifié peut accéder au tableau de bord, afficher ou masquer les résumés automatiques et approuver les changements. Après mon accord uniquement, mon IA doit modifier et tester le code sur une branche dédiée. Aucun push ni déploiement. Vérifie les deux rôles et ouvre le tableau de bord sur le poste du propriétaire sans partager les identifiants.`,
  de: `Lade ${tag} von ${repository} außerhalb des Projekts herunter. Lies docs/CONNECT.md und integriere PixoTap hier. Nutzer sehen nur einen beschrifteten Feedback-Button mit Symbol und können ohne Anmeldung einen Bereich markieren und kommentieren. Nur der verifizierte Inhaber hat Zugriff auf das Dashboard, kann automatische Zusammenfassungen ein- oder ausblenden und Änderungen freigeben. Erst nach meiner Freigabe soll meine KI den Code in einem eigenen Branch ändern und testen. Nichts pushen oder veröffentlichen. Prüfe beide Rollen und öffne das Dashboard auf dem Gerät des Inhabers. Gib keine Zugangsdaten weiter.`,
  pt: `Baixe a versão ${tag} de ${repository} fora do projeto. Leia docs/CONNECT.md e integre o PixoTap aqui. Mostre aos usuários apenas um botão de feedback com ícone e texto para selecionar uma área e comentar sem entrar em uma conta. Só o proprietário autenticado pode acessar o painel, ver ou ocultar os resumos automáticos e aprovar alterações. Somente após minha aprovação, minha IA deve alterar e testar o código em uma branch separada. Não faça push nem publique. Verifique os dois perfis e abra o painel no dispositivo do proprietário sem compartilhar credenciais.`,
}
export const promptFor = (locale) => prompts[resolveLocale(locale)]
export const prompt = promptFor('zh-CN')
