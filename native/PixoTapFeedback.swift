// PixoTap Feedback · MIT · macOS 14+ and iOS 17+
// Add web/pixotap.png to your asset catalog as "pixotap".
import Foundation
import SwiftUI

// Keep translations in this source file so the adapter works without a resource bundle.
private struct PixoStrings {
    let badge, launch, sent, select, resize, backToEditor, cancel, editLast, failed: String
    let sending, send, heading, back, placeholder, privacy, length, redraw, more: String

    static func localized(_ locale: Locale) -> Self {
        switch locale.language.languageCode?.identifier {
        case "zh" where locale.language.script?.identifier == "Hant":
            return Self(
                badge: "回饋",
                launch: "提供意見回饋",
                sent: "回饋已送達",
                select: "拖曳框選或點選控制項",
                resize: "視窗大小已變更，還原後可繼續框選。",
                backToEditor: "返回編輯",
                cancel: "取消",
                editLast: "編輯上一則",
                failed: "無法確認是否送達，請再試一次。",
                sending: "傳送中",
                send: "傳送",
                heading: "有什麼建議？",
                back: "返回",
                placeholder: "希望怎麼改？",
                privacy: "只會傳送留言、頁面識別碼、版本和框選位置，不含螢幕截圖。",
                length: "最多 1200 個字元。",
                redraw: "重選",
                more: "再框一處"
            )
        case "zh":
            return Self(
                badge: "反馈",
                launch: "提交反馈",
                sent: "反馈已送达",
                select: "拖动框选或点选控件",
                resize: "窗口尺寸已变，恢复原尺寸后可继续框选。",
                backToEditor: "返回编辑",
                cancel: "取消",
                editLast: "修改上一条",
                failed: "送达未确认，请重试。",
                sending: "发送中",
                send: "发送",
                heading: "有什么建议？",
                back: "返回",
                placeholder: "希望怎么改？",
                privacy: "只发送留言、页面标识、版本和框选位置，不含截图。",
                length: "最多 1200 个字符。",
                redraw: "重选",
                more: "再框一处"
            )
        case "ja":
            return Self(
                badge: "フィードバック",
                launch: "フィードバックを送信",
                sent: "送信しました",
                select: "範囲をドラッグするか、項目をタップ",
                resize: "別の範囲を選択するにはウインドウを元のサイズに戻してください。",
                backToEditor: "編集に戻る",
                cancel: "キャンセル",
                editLast: "直前の項目を編集",
                failed: "送信を確認できませんでした。もう一度お試しください。",
                sending: "送信中",
                send: "送信",
                heading: "どこを改善できますか？",
                back: "戻る",
                placeholder: "ご意見をお聞かせください",
                privacy: "コメント、ページ ID、バージョン、選択範囲の位置と大きさを送信します。画像は送信しません。",
                length: "1200 文字以内で入力してください。",
                redraw: "選び直す",
                more: "範囲を追加"
            )
        case "ko":
            return Self(
                badge: "의견 보내기",
                launch: "의견 보내기",
                sent: "의견을 보냈습니다",
                select: "영역을 드래그하거나 항목을 탭하세요",
                resize: "다른 영역을 표시하려면 창을 원래 크기로 되돌리세요.",
                backToEditor: "편집으로 돌아가기",
                cancel: "취소",
                editLast: "이전 항목 편집",
                failed: "전송을 확인할 수 없습니다. 다시 시도해 주세요.",
                sending: "보내는 중",
                send: "보내기",
                heading: "어떤 점을 개선하면 좋을까요?",
                back: "뒤로",
                placeholder: "의견을 입력하세요",
                privacy: "의견, 페이지 ID, 버전, 선택 영역의 위치와 크기만 전송합니다. 스크린샷은 포함되지 않습니다.",
                length: "1200자 이내로 입력하세요.",
                redraw: "다시 선택",
                more: "영역 추가"
            )
        case "es":
            return Self(
                badge: "Comentarios",
                launch: "Enviar comentarios",
                sent: "Comentarios enviados",
                select: "Arrastra para marcar un área o toca un elemento",
                resize: "Restaura el tamaño original de la ventana para marcar otra zona.",
                backToEditor: "Volver al editor",
                cancel: "Cancelar",
                editLast: "Editar anterior",
                failed: "No se ha podido confirmar la entrega. Vuelve a intentarlo.",
                sending: "Enviando",
                send: "Enviar",
                heading: "¿Qué se podría mejorar?",
                back: "Volver",
                placeholder: "Describe tu sugerencia",
                privacy: "Se envían los comentarios, el identificador de página, la versión y las coordenadas del área. Sin capturas de pantalla.",
                length: "Máximo de 1200 caracteres.",
                redraw: "Reseleccionar",
                more: "Otra zona"
            )
        case "fr":
            return Self(
                badge: "Mon avis",
                launch: "Donner mon avis",
                sent: "Avis envoyé",
                select: "Tracez un cadre ou touchez un élément",
                resize: "Rétablissez la taille initiale de la fenêtre pour marquer une autre zone.",
                backToEditor: "Retour à l’éditeur",
                cancel: "Annuler",
                editLast: "Modifier le dernier",
                failed: "Envoi non confirmé. Veuillez réessayer.",
                sending: "Envoi",
                send: "Envoyer",
                heading: "Que souhaitez-vous améliorer ?",
                back: "Retour",
                placeholder: "Décrivez votre suggestion",
                privacy: "Seuls vos commentaires, l’identifiant de page, la version et les coordonnées de la zone sont envoyés. Aucune capture d’écran.",
                length: "1 200 caractères maximum.",
                redraw: "Resélectionner",
                more: "Autre zone"
            )
        case "de":
            return Self(
                badge: "Feedback",
                launch: "Feedback geben",
                sent: "Feedback gesendet",
                select: "Bereich aufziehen oder Element antippen",
                resize: "Zum Markieren eines weiteren Bereichs die ursprüngliche Fenstergröße wiederherstellen.",
                backToEditor: "Zurück zum Editor",
                cancel: "Abbrechen",
                editLast: "Letzte ändern",
                failed: "Zustellung unbestätigt. Bitte erneut versuchen.",
                sending: "Wird gesendet",
                send: "Senden",
                heading: "Was können wir verbessern?",
                back: "Zurück",
                placeholder: "Ihr Vorschlag",
                privacy: "Gesendet werden Kommentare, Seiten-ID, Version und Koordinaten der Auswahl. Kein Screenshot.",
                length: "Höchstens 1200 Zeichen.",
                redraw: "Neu wählen",
                more: "Weitere"
            )
        case "pt":
            return Self(
                badge: "Feedback",
                launch: "Enviar feedback",
                sent: "Feedback enviado",
                select: "Arraste para marcar uma área ou toque num item",
                resize: "Restaure o tamanho original da janela para marcar outra área.",
                backToEditor: "Voltar ao editor",
                cancel: "Cancelar",
                editLast: "Editar anterior",
                failed: "Não foi possível confirmar o envio. Tente novamente.",
                sending: "Enviando",
                send: "Enviar",
                heading: "O que podemos melhorar?",
                back: "Voltar",
                placeholder: "Descreva a sua sugestão",
                privacy: "Enviamos os comentários, o ID da página, a versão e as coordenadas da área. Sem capturas de tela.",
                length: "Máximo de 1200 caracteres.",
                redraw: "Remarcar",
                more: "Outra área"
            )
        default:
            return Self(
                badge: "Feedback",
                launch: "Give feedback",
                sent: "Feedback sent",
                select: "Drag or tap a control",
                resize: "Restore the original window size to mark another area.",
                backToEditor: "Back to editor",
                cancel: "Cancel",
                editLast: "Edit last",
                failed: "Could not confirm delivery. Please retry.",
                sending: "Sending",
                send: "Send",
                heading: "What could be better?",
                back: "Back",
                placeholder: "Describe your suggestion",
                privacy: "Sends notes, page, version and geometry. No screenshot.",
                length: "Limit your message to 1200 characters.",
                redraw: "Redraw",
                more: "Another"
            )
        }
    }
}

private struct PixoTargets: PreferenceKey {
    static var defaultValue: [String: Anchor<CGRect>] { [:] }
    static func reduce(value: inout [String: Anchor<CGRect>], nextValue: () -> [String: Anchor<CGRect>]) {
        value.merge(nextValue(), uniquingKeysWith: { _, new in new })
    }
}

public extension View {
    /// Supply a stable, non-personal control name, e.g. "player.play".
    func pixoTapTarget(_ name: String) -> some View {
        anchorPreference(key: PixoTargets.self, value: .bounds) { [name: $0] }
    }

    /// Apply once to a full-window root view. Pass the service origin, excluding /api/feedback.
    /// Set isPresented from any button. Hide the floating button when using a custom entry point.
    func pixoTapFeedback(baseURL: URL, page: String, version: String = "1.0",
                         icon: Image = Image("pixotap"), isPresented: Binding<Bool>? = nil,
                         showsFloatingButton: Bool = true, iconOnly: Bool = false) -> some View {
        overlayPreferenceValue(PixoTargets.self) { anchors in
            GeometryReader { proxy in
                PixoLayer(baseURL: baseURL, page: page, version: version, icon: icon, size: proxy.size,
                          targets: anchors.mapValues { proxy[$0] }, presentation: isPresented,
                          showsFloatingButton: showsFloatingButton, iconOnly: iconOnly,
                          insets: proxy.safeAreaInsets)
                    .id(page)
            }
        }
    }
}

/// Place in a toolbar or anywhere in the view hierarchy using the root modifier's binding.
public struct PixoTapFeedbackButton: View {
    @Binding private var isPresented: Bool
    @Environment(\.locale) private var locale
    private let size: CGFloat
    private let icon: Image
    private let iconOnly: Bool
    private let floating: Bool

    public init(isPresented: Binding<Bool>, size: CGFloat = 24, icon: Image = Image("pixotap"),
                iconOnly: Bool = false) {
        self.init(isPresented: isPresented, size: size, icon: icon, iconOnly: iconOnly, floating: false)
    }

    fileprivate init(isPresented: Binding<Bool>, size: CGFloat, icon: Image, iconOnly: Bool, floating: Bool) {
        _isPresented = isPresented
        self.size = size
        self.icon = icon
        self.iconOnly = iconOnly
        self.floating = floating
    }

    public var body: some View {
        let t = PixoStrings.localized(locale)
        Button { isPresented = true } label: {
            HStack(spacing: 7) {
                icon.renderingMode(.original).resizable().scaledToFit()
                    .frame(width: size, height: size)
                if !iconOnly {
                    Text(t.badge)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(2)
                        .minimumScaleFactor(0.85)
                }
            }
            .padding(.leading, floating && !iconOnly ? 10 : 0)
            .padding(.trailing, floating && !iconOnly ? 14 : 0)
            .frame(minWidth: floating ? 44 : nil, minHeight: floating ? 44 : nil)
            .contentShape(Rectangle())
        }
        .accessibilityLabel("PixoTap · " + t.launch)
        .help(t.launch)
        .disabled(isPresented)
    }
}

private struct PixoNote: Codable, Equatable {
    let target: String
    let rect: [Double]
    let text: String
}

private struct PixoReport: Codable, Equatable {
    struct Viewport: Codable, Equatable {
        let width: Double
        let height: Double
    }
    let id: String
    let page: String
    let version: String
    let viewport: Viewport
    let notes: [PixoNote]
}

private struct PixoDraft {
    var notes: [PixoNote] = []
    var selection: PixoNote?
    var message = ""
    var viewport = CGSize.zero
    var redrawing = false
    private var lastReport: PixoReport?

    var text: String { message.trimmingCharacters(in: .whitespacesAndNewlines) }
    var current: PixoNote? {
        guard let selection, !text.isEmpty, text.utf16.count <= 1200 else { return nil }
        return PixoNote(target: selection.target, rect: selection.rect, text: text)
    }

    // A report carries one viewport. Keep it from the first selection, even while a keyboard is visible.
    func matchesViewport(_ size: CGSize) -> Bool {
        abs(size.width - viewport.width) < 1 && abs(size.height - viewport.height) < 1
    }

    func canSelect(in size: CGSize) -> Bool {
        notes.isEmpty || matchesViewport(size)
    }

    mutating func select(_ note: PixoNote, in size: CGSize) {
        guard canSelect(in: size) else { return }
        if notes.isEmpty { viewport = size }
        selection = note
        redrawing = false
    }

    mutating func another() {
        guard notes.count < 7, let current else { return }
        notes.append(current)
        message = ""
        selection = nil
    }

    mutating func editLast() {
        guard selection == nil, let last = notes.popLast() else { return }
        selection = last
        message = last.text
    }

    mutating func report(page: String, version: String) -> PixoReport? {
        guard !redrawing, selection == nil || current != nil else { return nil }
        let items = notes + (current.map { [$0] } ?? [])
        guard !items.isEmpty else { return nil }
        let dimensions = PixoReport.Viewport(width: viewport.width, height: viewport.height)
        // A retry can come from the editor or from the selection bar.
        if let lastReport, lastReport.page == page, lastReport.version == version,
           lastReport.viewport == dimensions, lastReport.notes == items { return lastReport }
        let report = PixoReport(id: UUID().uuidString, page: page, version: version,
                                viewport: dimensions, notes: items)
        lastReport = report
        return report
    }
}

private struct PixoLayer: View {
    let baseURL: URL
    let page: String
    let version: String
    let icon: Image
    let size: CGSize
    let targets: [String: CGRect]
    let presentation: Binding<Bool>?
    let showsFloatingButton: Bool
    let iconOnly: Bool
    let insets: EdgeInsets

    @Environment(\.locale) private var locale
    @State private var localPresentation = false
    @State private var sending = false
    @State private var sent = false
    @State private var draft = PixoDraft()
    @State private var failure = false
    @GestureState private var dragging: CGRect?

    private var t: PixoStrings { .localized(locale) }
    private var presented: Binding<Bool> { presentation ?? $localPresentation }
    private var choosing: Bool {
        !sending && (draft.selection == nil || draft.redrawing) && draft.canSelect(in: size)
    }

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            if presented.wrappedValue {
                Color.black.opacity(0.21)
                    .contentShape(Rectangle())
                    .gesture(
                        DragGesture(minimumDistance: 0)
                            .updating($dragging) { value, state, _ in
                                if choosing { state = box(value) }
                            }
                            .onEnded { value in
                                if choosing { choose(value) }
                            }
                    )
                if draft.matchesViewport(size) {
                    ForEach(Array(draft.notes.enumerated()), id: \.offset) { index, note in
                        highlight(rectangle(note), number: index + 1)
                    }
                    if let selection = draft.selection, !draft.redrawing {
                        highlight(rectangle(selection), number: draft.notes.count + 1)
                    }
                }
                if let selection = draft.selection, !draft.redrawing {
                    composer
                        .frame(maxWidth: 355)
                        .padding(12)
                        .frame(maxWidth: .infinity, maxHeight: .infinity,
                               alignment: rectangle(selection).midY > size.height / 2 ? .top : .bottom)
                } else {
                    if let dragging { highlight(dragging, number: draft.notes.count + 1) }
                    else { selectionBar }
                }
            } else {
                VStack(alignment: .trailing, spacing: 12) {
                    if sent {
                        Text(t.sent)
                            .padding(10)
                            .background(.regularMaterial, in: Capsule())
                            .allowsHitTesting(false)
                    }
                    if showsFloatingButton {
                        PixoTapFeedbackButton(isPresented: presented, size: iconOnly ? 28 : 25,
                                              icon: icon, iconOnly: iconOnly, floating: true)
                            .buttonStyle(.plain)
                            .foregroundStyle(Color(white: 0.13))
                            .background(Color.white, in: Capsule())
                            .overlay(Capsule().strokeBorder(Color.black.opacity(0.12)))
                            .shadow(color: .black.opacity(0.11), radius: 7, y: 3)
                    }
                }
                .padding(size.width < 540 ? 14 : 20)
                .padding(insets)
            }
        }
        .frame(width: size.width, height: size.height, alignment: .bottomTrailing)
        .allowsHitTesting(presented.wrappedValue || showsFloatingButton)
        .onChange(of: presented.wrappedValue) { _, active in
            if active { sent = false }
            else if !sending { clearDraft() }
        }
        .task(id: sent) {
            guard sent else { return }
            try? await Task.sleep(for: .seconds(3))
            if !Task.isCancelled { sent = false }
        }
    }

    private var selectionBar: some View {
        VStack(spacing: 8) {
            if draft.canSelect(in: size) {
                Text(t.select)
                    .font(.subheadline)
            } else {
                Text(t.resize)
                    .font(.subheadline)
            }
            deliveryError
            actionRow {
                if draft.redrawing {
                    Button(t.backToEditor) { draft.redrawing = false }
                } else {
                    Button(t.cancel) { reset() }
                    if !draft.notes.isEmpty {
                        Button(t.editLast) { draft.editLast() }
                        sendButton
                    }
                }
            }
        }
        .disabled(sending)
        .padding(12)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14))
        .padding(10)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    }

    // Stack actions on narrow screens so longer translations fit.
    private func actionRow<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack { content() }.fixedSize(horizontal: true, vertical: false)
            VStack { content() }
        }
    }

    @ViewBuilder private var deliveryError: some View {
        if failure {
            Text(t.failed)
                .font(.caption).foregroundStyle(.red)
        }
    }

    private var sendButton: some View {
        let count = draft.notes.count + (draft.selection == nil ? 0 : 1)
        return Button(sending ? t.sending : t.send + " (\(count))") {
            guard !sending, let report = draft.report(page: page, version: version) else { return }
            failure = false
            sending = true
            Task { await send(report) }
        }
        .buttonStyle(.borderedProminent)
        .disabled(sending || (draft.selection != nil && draft.current == nil))
    }

    private var composer: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(t.heading).font(.headline)
                Spacer()
                if !draft.notes.isEmpty && draft.text.isEmpty {
                    Button(t.back) { draft.selection = nil; failure = false }
                } else {
                    Button(t.cancel) { reset() }
                }
            }
            TextField(t.placeholder, text: $draft.message, axis: .vertical)
                .textFieldStyle(.roundedBorder)
                .lineLimit(2...4)
                .onChange(of: draft.message) { _, _ in failure = false }
            Text(t.privacy)
                .font(.caption)
            deliveryError
            if draft.text.utf16.count > 1200 {
                Text(t.length)
                    .font(.caption).foregroundStyle(.red)
            }
            actionRow {
                Button(t.redraw) { draft.redrawing = true; failure = false }
                if draft.notes.count < 7 {
                    Button(t.more) {
                        draft.another()
                        failure = false
                    }
                    .disabled(draft.current == nil)
                }
                sendButton
            }
        }
        .padding()
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 18))
        .disabled(sending)
    }

    private func clearDraft() {
        draft = PixoDraft()
        failure = false
    }

    private func reset() {
        clearDraft()
        presented.wrappedValue = false
    }

    private func box(_ gesture: DragGesture.Value) -> CGRect {
        CGRect(x: gesture.startLocation.x, y: gesture.startLocation.y,
               width: gesture.translation.width, height: gesture.translation.height).standardized
    }

    private func choose(_ gesture: DragGesture.Value) {
        let bounds = CGRect(origin: .zero, size: size)
        var frame = box(gesture)
        let point = CGPoint(x: frame.midX, y: frame.midY)
        let target = targets.filter { $0.value.contains(point) }
            .min { $0.value.width * $0.value.height < $1.value.width * $1.value.height }
        if max(frame.width, frame.height) < 7 {
            frame = target?.value ?? CGRect(x: point.x - 28, y: point.y - 22, width: 56, height: 44)
        }
        frame = frame.insetBy(dx: frame.width < 2 ? -2 : 0, dy: frame.height < 2 ? -2 : 0).intersection(bounds)
        guard !frame.isEmpty, size.width > 0, size.height > 0 else { return }
        let rect = [frame.minX / size.width, frame.minY / size.height, frame.width / size.width, frame.height / size.height]
        draft.select(PixoNote(target: target?.key ?? "area", rect: rect.map { Double($0) }, text: ""), in: size)
        failure = false
    }

    private func rectangle(_ note: PixoNote) -> CGRect {
        let r = note.rect
        return CGRect(x: r[0] * size.width, y: r[1] * size.height, width: r[2] * size.width, height: r[3] * size.height)
    }

    private func highlight(_ rect: CGRect, number: Int) -> some View {
        RoundedRectangle(cornerRadius: 6)
            .fill(.orange.opacity(0.15))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(.orange, lineWidth: 2))
            .frame(width: rect.width, height: rect.height)
            .overlay(alignment: .topLeading) {
                Text(String(number)).font(.caption.bold()).foregroundStyle(.white)
                    .frame(width: 22, height: 22).background(.orange, in: Circle()).offset(x: -6, y: -6)
            }
            .position(x: rect.midX, y: rect.midY)
            .allowsHitTesting(false)
    }

    private func send(_ report: PixoReport) async {
        defer { sending = false }
        var request = URLRequest(url: baseURL.appending(path: "api/feedback"), timeoutInterval: 12)
        request.httpMethod = "POST"
        request.httpShouldHandleCookies = false
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        do {
            request.httpBody = try JSONEncoder().encode(report)
            let (data, response) = try await URLSession.shared.data(for: request)
            struct Receipt: Decodable { let id: String }
            guard (response as? HTTPURLResponse)?.statusCode == 201,
                  try JSONDecoder().decode(Receipt.self, from: data).id == report.id else {
                throw URLError(.badServerResponse)
            }
            reset()
            sent = true
        } catch {
            failure = true
        }
    }
}
