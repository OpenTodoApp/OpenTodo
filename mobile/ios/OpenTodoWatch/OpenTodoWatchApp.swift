import SwiftUI
import WatchConnectivity
import WatchKit
import WidgetKit

// The Apple Watch companion (OpenSpec change watch-companion-ios): Today's rows from the phone,
// complete with a tap, add by dictation. The watch never syncs, holds no key and calls no
// server (umbrella D8): the phone is its only way in, and the web app on the phone does the work.

@main
struct OpenTodoWatchApp: App {
    @StateObject private var store = WatchStore.shared

    var body: some Scene {
        WindowGroup {
            TodayView(store: store)
                // Calma "Notte" (calm-mobile D7): the watch keeps its black face and takes the night accent.
                .tint(TodayView.accent)
        }
    }
}

/// The watch's state: the last context, the rows completed here, and the session to the phone.
@MainActor
final class WatchStore: NSObject, ObservableObject, WCSessionDelegate {
    static let shared = WatchStore()
    /// Shared with the complication (D4).
    static let group = "group.app.open-todo"

    @Published private(set) var today = WatchToday()

    override init() {
        super.init()
        if let saved = UserDefaults(suiteName: Self.group)?.dictionary(forKey: WatchContext.key).flatMap(WatchContext.init) {
            today.received(saved)
        }
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    func complete(_ id: String) {
        guard let request = today.complete(id) else { return }
        WKInterfaceDevice.current().play(.success)
        send(request)
    }

    func add(_ text: String) {
        let line = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !line.isEmpty else { return }
        WKInterfaceDevice.current().play(.click)
        send(.add(line))
    }

    /// Requests made before the session was active: sent once it is.
    private var waiting: [WatchRequest] = []

    /// While the phone is reachable a message the phone answers; otherwise, or when it answers
    /// that nothing was applied, or not at all, a transfer the phone takes when it next runs
    /// (D1, D2: the same id, so it is applied once). A message sent without asking for an answer
    /// reached no method of the phone and was lost (#3966).
    private func send(_ request: WatchRequest) {
        let session = WCSession.default
        guard session.activationState == .activated else {
            waiting.append(request)
            return
        }
        let payload = request.dictionary()
        guard session.isReachable else {
            session.transferUserInfo(payload)
            return
        }
        session.sendMessage(payload, replyHandler: { reply in
            if reply["ok"] as? Bool != true { session.transferUserInfo(payload) }
        }, errorHandler: { _ in
            session.transferUserInfo(payload)
        })
    }

    private func received(_ context: WatchContext) {
        today.received(context)
        UserDefaults(suiteName: Self.group)?.set(context.dictionary(), forKey: WatchContext.key)
        WidgetCenter.shared.reloadAllTimelines()
    }

    nonisolated func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        let context = WatchContext(session.receivedApplicationContext)
        Task { @MainActor in
            if let context { self.received(context) }
            guard state == .activated else { return }
            let requests = self.waiting
            self.waiting = []
            for request in requests { self.send(request) }
        }
    }

    nonisolated func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        let context = WatchContext(applicationContext)
        Task { @MainActor in if let context { self.received(context) } }
    }
}

struct TodayView: View {
    @ObservedObject var store: WatchStore
    /// Open from the Add complication (watch-countdown-add D2): one tap away from dictation.
    @State private var adding = false

    var body: some View {
        NavigationStack {
            List {
                if store.today.locked {
                    Text("Locked. Open OpenTodo on your iPhone to see your tasks.")
                        .foregroundStyle(.secondary)
                } else if store.today.rows.isEmpty {
                    Text("Nothing left for today.")
                        .foregroundStyle(.secondary)
                }
                ForEach(store.today.rows) { row in
                    Button {
                        store.complete(row.id)
                    } label: {
                        HStack(alignment: .firstTextBaseline) {
                            Image(systemName: row.done ? "checkmark.circle.fill" : "circle")
                                .foregroundStyle(row.done ? Self.accent : Self.tint(row.priority))
                            VStack(alignment: .leading) {
                                Text(row.title)
                                    .strikethrough(row.done)
                                    .foregroundStyle(row.done ? .secondary : .primary)
                                if let detail = row.detail {
                                    Text(detail).font(.footnote).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                    .disabled(row.done)
                    .accessibilityLabel(row.done ? Text("\(row.title), done") : Text(row.title))
                }
            }
            .navigationTitle("Today")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    TextFieldLink(prompt: Text("Add task")) {
                        // The toolbar fills the button with the tint: the glyph needs its own colour.
                        Image(systemName: "plus").foregroundStyle(.black)
                    } onSubmit: { text in
                        store.add(text)
                    }
                    .accessibilityLabel(Text("Add task"))
                }
            }
            .sheet(isPresented: $adding) {
                AddView(store: store)
            }
        }
        .onOpenURL { url in
            if url.host == "add" { adding = true }
        }
    }

    /// Notte's emerald (`accent-text` of the dark theme, #41D69A).
    static let accent = Color(red: 0x41 / 255, green: 0xD6 / 255, blue: 0x9A / 255)

    private static func tint(_ priority: Int) -> Color {
        switch priority {
        case 1: return .red
        case 2: return .orange
        case 3: return .blue
        default: return .secondary
        }
    }
}

/// The new task the Add complication opens (watch-countdown-add D2): one large button that takes the
/// words by dictation, scribble or keyboard, then closes. watchOS opens text input only on a tap, or on
/// the double tap that stands for it.
struct AddView: View {
    @ObservedObject var store: WatchStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        TextFieldLink(prompt: Text("Add task")) {
            Image(systemName: "mic.fill")
                .font(.system(size: 40, weight: .semibold))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } onSubmit: { text in
            store.add(text)
            dismiss()
        }
        .buttonStyle(.borderedProminent)
        .tint(TodayView.accent)
        .accessibilityLabel(Text("Add task"))
        .modifier(DoubleTapOpens())
    }
}

/// Double tap opens the text input as a tap does (capture-everywhere D4): the Add complication then
/// a double tap starts dictation with no second touch. Watches before watchOS 11 keep the tap.
private struct DoubleTapOpens: ViewModifier {
    func body(content: Content) -> some View {
        if #available(watchOS 11.0, *) {
            content.handGestureShortcut(.primaryAction)
        } else {
            content
        }
    }
}
