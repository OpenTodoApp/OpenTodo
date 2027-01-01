import Foundation
#if canImport(WatchConnectivity)
import WatchConnectivity
#endif

/// The phone's side of the Apple Watch companion (OpenSpec change watch-companion-ios, D1, D2):
/// forwards the rows of the web app's `today` view as the watch's application context, at most
/// every `interval` and only when they changed, an empty list with the count while the account
/// is locked; and hands the watch's requests to the web app's engine, each id once.
@MainActor
final class WatchLink {
    /// The least time between two contexts (D1).
    static let interval: TimeInterval = 2
    /// How many handled request ids are remembered (D2).
    static let remembered = 200

    /// The way to the watch: tests give a fake.
    struct Session {
        /// Whether a paired watch has the app.
        var available: () -> Bool
        /// Replaces the watch's application context.
        var update: ([String: Any]) -> Void
    }

    /// The capture queue Siri uses (apple-shortcuts D1): a line from the watch waits there until
    /// the web app files it, so a run that fails now does not lose it. Tests give a fake.
    struct Captures {
        /// Whether the web app reads the queue (`Prefs.capturesRead`): an older server never would.
        var read: @MainActor () -> Bool
        /// Keeps the line under the request's id; false when it could not be kept.
        var add: @MainActor (_ text: String, _ id: String) -> Bool
        /// Starts a hidden run of the web app that files what waits.
        var file: @MainActor () -> Void

        static let none = Captures(read: { false }, add: { _, _ in false }, file: {})
    }

    private let session: Session
    private let engine: () -> TaskEngine
    private let captures: Captures
    private let now: () -> Date
    private var today: ShellListView?
    private var counts: ShellCounts?
    private var sent: WatchContext?
    private var lastSent = Date.distantPast
    private var scheduled = false
    private var handled: [String] = []
    private var answers: [String: Bool] = [:]
    /// The requests being applied: the same id again (the watch's fallback after a slow answer)
    /// waits for that answer instead of applying it a second time.
    private var running: [String: Task<Bool, Never>] = [:]

    init(session: Session, engine: @escaping () -> TaskEngine, captures: Captures = .none, now: @escaping () -> Date = Date.init) {
        self.session = session
        self.engine = engine
        self.captures = captures
        self.now = now
    }

    private weak var channel: SurfaceChannel?
    private var following = false

    /// The visible app's channel: its `today` and `counts` views are followed once a watch has the app.
    func attach(_ channel: SurfaceChannel) {
        self.channel = channel
        following = false
        follow()
    }

    /// Subscribes when a paired watch has the app (called again when the session's state changes).
    func follow() {
        guard !following, let channel, session.available() else { return }
        following = true
        channel.subscribe("today") { [weak self] raw in
            self?.today = try? raw.decode(ShellListView.self)
            self?.changed()
        }
        channel.subscribe("counts") { [weak self] raw in
            self?.counts = try? raw.decode(ShellCounts.self)
            self?.changed()
        }
    }

    /// The context the views give now (D1): every open or done row of Today's sections, or none while locked.
    /// `times`: each task's time today from the widget publication, by id (widget-ring-dial D5).
    static func context(today: ShellListView?, counts: ShellCounts?, at: Date, times: [String: String] = [:]) -> WatchContext? {
        let locked = (counts?.locked ?? false) || (today?.locked ?? false)
        let ms = (at.timeIntervalSince1970 * 1000).rounded()
        if locked { return WatchContext(rows: [], count: counts?.today ?? 0, locked: true, at: ms) }
        guard let today else { return nil }
        let rows = today.sections.flatMap(\.rows).filter { ($0.depth ?? 0) == 0 }.map { r in
            WatchRow(id: r.id, title: r.title, detail: r.facts.first { $0.kind == "due" }?.text, priority: r.priority, done: r.done, time: times[r.id])
        }
        return WatchContext(rows: rows, count: counts?.today ?? rows.filter { !$0.done }.count, locked: false, at: ms)
    }

    private func changed() {
        guard !scheduled else { return }
        let wait = max(0, Self.interval - now().timeIntervalSince(lastSent))
        if wait == 0 { return flush() }
        scheduled = true
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
            self.scheduled = false
            self.flush()
        }
    }

    /// Today's task times from the last widget publication, by task id (widget-ring-dial D5).
    static func times(_ publication: WidgetPublication.Publication? = WidgetPublication.load()) -> [String: String] {
        guard let publication, !publication.locked else { return [:] }
        var out: [String: String] = [:]
        for task in publication.tasks where !task.overdue { if let time = task.time, DayDial.minutes(time) != nil { out[task.id] = time } }
        return out
    }

    /// Sends the context when it differs from the last one sent (the time it was made aside).
    func flush() {
        guard var c = Self.context(today: today, counts: counts, at: now(), times: Self.times()) else { return }
        if let sent {
            c.at = sent.at
            if c == sent { return }
            c.at = (now().timeIntervalSince1970 * 1000).rounded()
        }
        sent = c
        lastSent = now()
        session.update(c.dictionary())
    }

    /// A request from the watch, applied by the web app: true once it was applied or queued.
    /// An id already handled, or being handled, answers as it did and changes nothing (D2).
    func received(_ request: WatchRequest) async -> Bool {
        if let answer = answers[request.id] { return answer }
        if let going = running[request.id] { return await going.value }
        let task = Task { @MainActor in await self.apply(request) }
        running[request.id] = task
        let ok = await task.value
        running[request.id] = nil
        // A late or failed answer is not remembered: the watch's retry may still apply it.
        if ok {
            answers[request.id] = true
            handled.append(request.id)
            if handled.count > Self.remembered { answers.removeValue(forKey: handled.removeFirst()) }
        }
        return ok
    }

    private func apply(_ request: WatchRequest) async -> Bool {
        let answer: TaskEngine.Answer
        switch request.kind {
        case .complete:
            guard let task = request.task else { return false }
            answer = await engine().run(ShellTaskIntent(action: "complete", ids: [task]))
        case .add:
            guard let text = request.text?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty else { return false }
            // Kept in the capture queue under the request's id (#3966): filed when the web app next
            // runs, as one task however many times it arrives. The web app reads it as speech.
            if captures.read(), captures.add(text, request.id) {
                captures.file()
                return true
            }
            // Dictated on the wrist (capture-everywhere D2): read as speech by the web app.
            answer = await engine().add(ShellQuickAdd(line: ShellQuickAddLine(text: String(text.prefix(4000)), route: "/today", spoken: true)))
        }
        if case .done = answer { return true }
        return false
    }
}

#if canImport(WatchConnectivity)
/// The WatchConnectivity session of the iPhone app: activated at launch where a watch can pair.
@MainActor
final class WatchSessionHost: NSObject, WCSessionDelegate {
    static let shared = WatchSessionHost()

    let link: WatchLink

    override init() {
        let session = WCSession.isSupported() ? WCSession.default : nil
        link = WatchLink(session: WatchLink.Session(
            available: { session.map { $0.activationState == .activated && $0.isPaired && $0.isWatchAppInstalled } ?? false },
            update: { try? session?.updateApplicationContext($0) }
        ), engine: { IntentRun.engine() }, captures: WatchLink.Captures(
            read: { Prefs.shared.serverOrigin != nil && Prefs.shared.capturesRead },
            // No source names the watch in the bridge contract yet: `shortcut` is the nearest, and the web app does not read it.
            add: { text, id in
                if case .added = CaptureQueue.add(text, source: .shortcut, id: id) { return true }
                return false
            },
            // A run already going may have read the queue before the line came: another follows it.
            file: {
                Task { @MainActor in
                    for _ in 0..<40 {
                        if CaptureFiling.run() { return }
                        try? await Task.sleep(nanoseconds: 200_000_000)
                    }
                }
            }
        ))
        super.init()
    }

    func activate() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    nonisolated func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        Task { @MainActor in self.link.follow() }
    }

    nonisolated func sessionWatchStateDidChange(_ session: WCSession) {
        Task { @MainActor in self.link.follow() }
    }
    nonisolated func sessionDidBecomeInactive(_ session: WCSession) {}
    nonisolated func sessionDidDeactivate(_ session: WCSession) { session.activate() }

    /// A request while the watch can reach the phone: answered with whether it was applied.
    nonisolated func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
        guard let request = WatchRequest(message) else { return replyHandler(["ok": false]) }
        Task { @MainActor in
            let ok = await self.link.received(request)
            replyHandler(["ok": ok])
        }
    }

    /// A request sent without asking for an answer, as watch apps before #3966 sent every one:
    /// without this method WatchConnectivity dropped them.
    nonisolated func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        guard let request = WatchRequest(message) else { return }
        Task { @MainActor in _ = await self.link.received(request) }
    }

    /// A request queued while the phone was out of reach (`transferUserInfo`): the app may be closed,
    /// so the engine's screenless run answers it (D1).
    nonisolated func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        guard let request = WatchRequest(userInfo) else { return }
        Task { @MainActor in _ = await self.link.received(request) }
    }
}
#endif
