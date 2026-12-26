// PixoTap Feedback · MIT · macOS 14+ and iOS 17+
// Add web/pixotap.png to your asset catalog as "pixotap".
import Foundation
import SwiftUI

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
                         showsFloatingButton: Bool = true) -> some View {
        overlayPreferenceValue(PixoTargets.self) { anchors in
            GeometryReader { proxy in
                PixoLayer(baseURL: baseURL, page: page, version: version, icon: icon, size: proxy.size,
                          targets: anchors.mapValues { proxy[$0] }, presentation: isPresented,
                          showsFloatingButton: showsFloatingButton)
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

    public init(isPresented: Binding<Bool>, size: CGFloat = 24, icon: Image = Image("pixotap")) {
        _isPresented = isPresented
        self.size = size
        self.icon = icon
    }

    public var body: some View {
        Button { isPresented = true } label: {
            icon.renderingMode(.original).resizable().scaledToFit()
                .frame(width: size, height: size)
                .contentShape(Rectangle())
        }
        .accessibilityLabel("PixoTap · " + (locale.language.languageCode?.identifier == "zh" ? "提交反馈" : "Give feedback"))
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

    @Environment(\.locale) private var locale
    @State private var localPresentation = false
    @State private var sending = false
    @State private var sent = false
    @State private var draft = PixoDraft()
    @State private var failure = false
    @GestureState private var dragging: CGRect?

    private func t(_ zh: String, _ en: String) -> String {
        locale.language.languageCode?.identifier == "zh" ? zh : en
    }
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
                HStack {
                    if sent {
                        Text(t("反馈已送达", "Feedback sent"))
                            .padding(10)
                            .background(.regularMaterial, in: Capsule())
                    }
                    if showsFloatingButton {
                        PixoTapFeedbackButton(isPresented: presented, size: 46, icon: icon)
                            .buttonStyle(.plain)
                            .shadow(color: .black.opacity(0.18), radius: 9, y: 3)
                    }
                }
                .padding(18)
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
                Text(t("拖动框选或点选控件", "Drag or tap a control"))
                    .font(.subheadline)
            } else {
                Text(t("窗口尺寸已变，恢复原尺寸后可继续框选。", "Restore the original window size to mark another area."))
                    .font(.subheadline)
            }
            deliveryError
            HStack {
                if draft.redrawing {
                    Button(t("返回编辑", "Back to editor")) { draft.redrawing = false }
                } else {
                    Button(t("取消", "Cancel")) { reset() }
                    if !draft.notes.isEmpty {
                        Button(t("修改上一条", "Edit last")) { draft.editLast() }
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

    @ViewBuilder private var deliveryError: some View {
        if failure {
            Text(t("送达未确认，请重试。", "Could not confirm delivery. Please retry."))
                .font(.caption).foregroundStyle(.red)
        }
    }

    private var sendButton: some View {
        let count = draft.notes.count + (draft.selection == nil ? 0 : 1)
        return Button(sending ? t("发送中", "Sending") : t("发送", "Send") + " (\(count))") {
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
                Text(t("有什么建议？", "What could be better?")).font(.headline)
                Spacer()
                if !draft.notes.isEmpty && draft.text.isEmpty {
                    Button(t("返回", "Back")) { draft.selection = nil; failure = false }
                } else {
                    Button(t("取消", "Cancel")) { reset() }
                }
            }
            TextField(t("希望怎么改？", "Describe your suggestion"), text: $draft.message, axis: .vertical)
                .textFieldStyle(.roundedBorder)
                .lineLimit(2...4)
                .onChange(of: draft.message) { _, _ in failure = false }
            Text(t("只发送留言、页面标识、版本和框选位置，不含截图。", "Sends notes, page, version and geometry. No screenshot."))
                .font(.caption)
            deliveryError
            if draft.text.utf16.count > 1200 {
                Text(t("最多 1200 个字符。", "Limit your message to 1200 characters."))
                    .font(.caption).foregroundStyle(.red)
            }
            HStack {
                Button(t("重选", "Redraw")) { draft.redrawing = true; failure = false }
                Spacer()
                if draft.notes.count < 7 {
                    Button(t("再框一处", "Another")) {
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
