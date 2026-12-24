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
    func pixoTapFeedback(baseURL: URL, page: String, version: String = "1.0",
                         icon: Image = Image("pixotap")) -> some View {
        overlayPreferenceValue(PixoTargets.self) { anchors in
            GeometryReader { proxy in
                PixoLayer(baseURL: baseURL, page: page, version: version, icon: icon, size: proxy.size,
                          targets: anchors.mapValues { proxy[$0] })
                    .id(page)
            }
        }
    }
}

private struct PixoNote: Codable {
    let target: String
    let rect: [Double]
    let text: String
}

private struct PixoReport: Codable {
    struct Viewport: Codable {
        let width: Double
        let height: Double
    }
    let id: String
    let page: String
    let version: String
    let viewport: Viewport
    let notes: [PixoNote]
}

private struct PixoLayer: View {
    let baseURL: URL
    let page: String
    let version: String
    let icon: Image
    let size: CGSize
    let targets: [String: CGRect]

    @Environment(\.locale) private var locale
    @State private var capturing = false
    @State private var sending = false
    @State private var sent = false
    @State private var draft = ""
    @State private var failure = false
    @State private var reportID = UUID().uuidString
    @State private var notes: [PixoNote] = []
    @State private var selection: PixoNote?
    @State private var viewport = CGSize.zero
    @GestureState private var dragging: CGRect?

    private func t(_ zh: String, _ en: String) -> String {
        locale.language.languageCode?.identifier == "zh" ? zh : en
    }
    private var text: String { draft.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            if capturing {
                Color.black.opacity(0.21)
                    .contentShape(Rectangle())
                    .gesture(
                        DragGesture(minimumDistance: 0)
                            .updating($dragging) { value, state, _ in
                                if selection == nil { state = box(value) }
                            }
                            .onEnded { value in
                                if selection == nil { choose(value) }
                            }
                    )
                ForEach(notes.indices, id: \.self) { index in
                    highlight(rectangle(notes[index]), number: index + 1)
                }
                if let selection {
                    highlight(rectangle(selection), number: notes.count + 1)
                    composer
                        .frame(maxWidth: 355)
                        .padding(12)
                        .frame(maxWidth: .infinity, maxHeight: .infinity,
                               alignment: rectangle(selection).midY > size.height / 2 ? .top : .bottom)
                } else {
                    if let dragging { highlight(dragging, number: notes.count + 1) }
                    if dragging == nil {
                        HStack {
                            Text(t("拖动框选或点选控件", "Drag or tap a control"))
                                .font(.subheadline)
                            if !notes.isEmpty {
                                Button(t("撤回", "Undo")) { notes.removeLast() }
                            }
                            Button(t("取消", "Cancel")) { reset() }
                        }
                        .padding(12)
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14))
                        .padding(10)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                    }
                }
            } else {
                HStack {
                    if sent {
                        Text(t("反馈已送达", "Feedback sent"))
                            .padding(10)
                            .background(.regularMaterial, in: Capsule())
                    }
                    Button {
                        sent = false
                        viewport = size
                        capturing = true
                    } label: {
                        icon.resizable().scaledToFit()
                            .frame(width: 46, height: 46)
                            .padding(5)
                            .background(.white, in: RoundedRectangle(cornerRadius: 18))
                            .shadow(color: .black.opacity(0.18), radius: 9, y: 3)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("PixoTap · " + t("提交反馈", "Give feedback"))
                }
                .padding(18)
            }
        }
        .frame(width: size.width, height: size.height, alignment: .bottomTrailing)
        .task(id: sent) {
            guard sent else { return }
            try? await Task.sleep(for: .seconds(3))
            if !Task.isCancelled { sent = false }
        }
    }

    private var composer: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(t("有什么建议？", "What could be better?")).font(.headline)
                Spacer()
                Button(t("取消", "Cancel")) { reset() }
            }
            TextField(t("希望怎么改？", "Describe your suggestion"), text: $draft, axis: .vertical)
                .textFieldStyle(.roundedBorder)
                .lineLimit(2...4)
                .onChange(of: draft) { _, _ in reportID = UUID().uuidString }
            Text(t("只发送留言、页面标识、版本和框选位置，不含截图。", "Sends notes, page, version and geometry. No screenshot."))
                .font(.caption)
            if failure {
                Text(t("送达未确认，请重试。", "Could not confirm delivery. Please retry."))
                    .font(.caption).foregroundStyle(.red)
            }
            if text.utf16.count > 1200 {
                Text(t("最多 1200 个字符。", "Limit your message to 1200 characters."))
                    .font(.caption).foregroundStyle(.red)
            }
            HStack {
                Button(t("重选", "Redraw")) { selection = nil; failure = false }
                Spacer()
                if notes.count < 7 {
                    Button(t("再框一处", "Another")) {
                        guard let item = currentNote else { return }
                        notes.append(item)
                        draft = ""
                        selection = nil
                        failure = false
                    }
                    .disabled(currentNote == nil)
                }
                Button(sending ? t("发送中", "Sending") : t("发送", "Send") + " (\(notes.count + 1))") {
                    guard let item = currentNote, !sending else { return }
                    sending = true
                    Task { await send(item) }
                }
                .buttonStyle(.borderedProminent)
                .disabled(currentNote == nil)
            }
        }
        .padding()
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 18))
        .disabled(sending)
    }

    private var currentNote: PixoNote? {
        guard let selection, !text.isEmpty, text.utf16.count <= 1200 else { return nil }
        return PixoNote(target: selection.target, rect: selection.rect, text: text)
    }

    private func reset() {
        notes = []
        draft = ""
        failure = false
        capturing = false
        selection = nil
        reportID = UUID().uuidString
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
        selection = PixoNote(target: target?.key ?? "area", rect: rect.map { Double($0) }, text: "")
        reportID = UUID().uuidString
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

    private func send(_ item: PixoNote) async {
        defer { sending = false }
        let report = PixoReport(id: reportID, page: page, version: version,
                                viewport: .init(width: viewport.width, height: viewport.height),
                                notes: notes + [item])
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
