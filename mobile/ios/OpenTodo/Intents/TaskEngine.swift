import Foundation
#if canImport(WebKit)
import WebKit
#endif

/// The engine behind Siri's task intents (OpenSpec change app-intents-engine, design D1): every
/// answer is the web app's, asked on the version 2 channel of a run with no screen. Swift sends
/// the `find` query or the `task` intent and reads the answer; it holds no task data.
@MainActor
struct TaskEngine {
    /// How long an intent waits for the web app, from the start (D4).
    static let timeout: TimeInterval = 8

    /// What an intent hears back.
    enum Answer: Equatable {
        case found([ShellFoundTask])
        case done(ShellIntentStatus)
        /// The account is locked: nothing was read or changed (D3).
        case locked
        /// The task is gone (D2).
        case notFound
        /// No answer in time, signed out, or a failure: nothing changed that Swift knows of.
        case unavailable
    }

    /// A channel to a run of the web app that said `ready`, waiting at most the given seconds; nil without one.
    var channel: (TimeInterval) async -> SurfaceChannel?
    var timeout: TimeInterval = TaskEngine.timeout
    var now: () -> Date = Date.init

    /// The open tasks the query names (at most 20, the web app's order).
    func find(_ query: ShellFindQuery) async -> Answer {
        guard let args = try? ContractRaw(encoding: query) else { return .unavailable }
        switch await ask({ c, done in c.query("find", args: args, done: done) }) {
        case .data(let raw?)?:
            guard let found = try? raw.decode(ShellFound.self) else { return .unavailable }
            return found.locked == true ? .locked : .found(found.tasks)
        case .failed(.locked, _)?:
            return .locked
        default:
            return .unavailable
        }
    }

    /// Sends one `task` intent (complete, reschedule) as the web app's own row would.
    func run(_ intent: ShellTaskIntent) async -> Answer {
        guard let args = try? ContractRaw(encoding: intent) else { return .unavailable }
        switch await ask({ c, done in c.intent("task", args: args, done: done) }) {
        case .data(let raw?)?:
            guard let result = try? raw.decode(ShellIntentResult.self) else { return .unavailable }
            return .done(result.status)
        case .failed(.locked, _)?:
            return .locked
        case .failed(.notFound, _)?:
            return .notFound
        default:
            return .unavailable
        }
    }

    /// Adds a line through the web app's quick add, parsed as the native sheet's line (watch-companion-ios D3).
    func add(_ line: ShellQuickAdd) async -> Answer {
        guard let args = try? ContractRaw(encoding: line) else { return .unavailable }
        switch await ask({ c, done in c.intent("quick-add", args: args, done: done) }) {
        case .data(let raw?)?:
            guard let result = try? raw.decode(ShellIntentResult.self) else { return .unavailable }
            return .done(result.status)
        case .failed(.locked, _)?:
            return .locked
        default:
            return .unavailable
        }
    }

    /// The answer to one request, or nil when the run or its answer took longer than `timeout`.
    private func ask(_ send: (SurfaceChannel, @escaping (SurfaceChannel.Answer) -> Void) -> Void) async -> SurfaceChannel.Answer? {
        let deadline = now().addingTimeInterval(timeout)
        guard let channel = await channel(timeout) else { return nil }
        let left = max(1, deadline.timeIntervalSince(now()))
        let once = Once()
        return await withCheckedContinuation { (continuation: CheckedContinuation<SurfaceChannel.Answer?, Never>) in
            once.resume = { continuation.resume(returning: $0) }
            send(channel) { once.fire($0) }
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: UInt64(left * 1_000_000_000))
                once.fire(nil)
            }
        }
    }

    /// Resumes a continuation once: with the answer, or with nil at the time limit.
    @MainActor
    private final class Once {
        var resume: ((SurfaceChannel.Answer?) -> Void)?
        func fire(_ answer: SurfaceChannel.Answer?) {
            let r = resume
            resume = nil
            r?(answer)
        }
    }

    /// The day a reschedule sends, YYYY-MM-DD in the person's calendar.
    nonisolated static func day(_ date: Date, calendar: Calendar = .current) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}

#if canImport(WebKit)
/// The web app in a web view that is never shown, with the version 2 channel (app-intents-engine
/// D1): Siri's task intents ask it. Kept for a few minutes after the last request, so a second
/// question is answered at once, then let go.
@MainActor
final class IntentRun: NSObject, WKNavigationDelegate, WKUIDelegate {
    /// How long a loaded page is reused, and kept after the last request.
    static let keep: TimeInterval = 5 * 60

    private static var cached: IntentRun?

    static func shared(for origin: URL) -> IntentRun {
        if let cached, cached.origin == origin { return cached }
        let run = IntentRun(origin: origin)
        cached = run
        return run
    }

    /// The engine over the configured server's run; one with no server answers nothing.
    static func engine() -> TaskEngine {
        TaskEngine(channel: { timeout in
            guard let origin = Prefs.shared.serverOrigin.flatMap(URL.init(string:)) else { return nil }
            return await IntentRun.shared(for: origin).channel(timeout: timeout)
        })
    }

    /// The capabilities of this run: no screen, so no prompts; the channel, so it can be asked.
    static var capabilities: [String] { Bridge.backgroundCapabilities + ["surfaces"] }

    private let origin: URL
    private let port: ChannelPort
    private var webView: WKWebView?
    private var loadedAt: Date?
    private var ready = false
    private var waiters: [UUID: (Bool) -> Void] = [:]
    private var lastUse = Date()

    init(origin: URL) {
        self.origin = origin
        self.port = ChannelPort(origin: origin)
        super.init()
        port.channel.on("ready") { [weak self] _ in self?.becameReady() }
        port.channel.on("signed-out") { [weak self] _ in self?.ready = false }
    }

    /// The channel once the page said `ready`, loading it if needed; nil after `timeout` seconds.
    func channel(timeout: TimeInterval) async -> SurfaceChannel? {
        lastUse = Date()
        scheduleRelease()
        if webView == nil || Date().timeIntervalSince(loadedAt ?? .distantPast) > Self.keep { load() }
        if ready { return port.channel }
        let id = UUID()
        let ok = await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
            waiters[id] = { continuation.resume(returning: $0) }
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: UInt64(timeout * 1_000_000_000))
                self.waiters.removeValue(forKey: id)?(false)
            }
        }
        return ok ? port.channel : nil
    }

    private func becameReady() {
        ready = true
        let all = waiters
        waiters = [:]
        all.values.forEach { $0(true) }
    }

    private func load() {
        let webView = self.webView ?? makeWebView()
        self.webView = webView
        ready = false
        loadedAt = Date()
        port.pageChanged()
        webView.load(URLRequest(url: origin))
    }

    private func makeWebView() -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.limitsNavigationsToAppBoundDomains = AppBoundDomains.limitsNavigation(to: origin)
        let host = BridgeHost(interactive: false, backgroundDone: { _ in })
        Bridge(origin: origin, actions: host)
            .install(into: config.userContentController, app: Version.app, capabilities: Self.capabilities)
        port.install(into: config.userContentController)
        WebLocation.install(into: config.userContentController, allowing: nil)
        let webView = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 844), configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        port.webView = webView
        return webView
    }

    /// Lets the web view go once nobody asked for `keep` seconds.
    private func scheduleRelease() {
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64((Self.keep + 1) * 1_000_000_000))
            guard Date().timeIntervalSince(self.lastUse) >= Self.keep, self.waiters.isEmpty else { return }
            self.webView?.stopLoading()
            self.webView = nil
            self.port.webView = nil
            self.port.pageChanged()
            self.ready = false
            if IntentRun.cached === self { IntentRun.cached = nil }
        }
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(.deny)
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        port.pageChanged()
        ready = false
    }

    /// Never leaves the server and never opens a browser, as the background run.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        let scheme = (url.scheme ?? "").lowercased()
        let stays = scheme == "about" || scheme == "data" || scheme == "blob" || Origin.same(url, origin)
        decisionHandler(stays ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        loadedAt = nil
        let all = waiters
        waiters = [:]
        all.values.forEach { $0(false) }
    }
}
#endif
