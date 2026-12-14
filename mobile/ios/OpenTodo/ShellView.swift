import AuthenticationServices
import ObjectiveC
import SwiftUI
import UIKit
import WebKit

/// The app itself: a full-screen web view on the configured origin, with the bridge, the
/// share hand-over and nothing else. Everything that needs a screen is the web app's;
/// what only the platform can do goes through `Bridge`.
@MainActor
final class ShellController: NSObject, ObservableObject {
    struct Failure: Equatable {
        enum Kind { case offline, cancelled, untrusted, signIn, other }
        let kind: Kind
        let detail: String
    }

    let origin: URL
    let webView: WKWebView
    @Published var failure: Failure?
    @Published private(set) var loaded = false
    /// The host of the page of another origin showing (a sign-in page), for the site bar.
    @Published private(set) var foreignHost: String?
    /// Which navigations off the server stay in the web view (a login wall, single sign-on).
    let flow: SignInFlow
    /// A main-frame navigation started and not yet committed: a policy decision now is its redirect.
    private var provisional = false
    /// The first load of this launch has already fallen back to the web view's cache, so a
    /// second offline failure is a real failure, not another reason to retry (#1458).
    private var triedCache = false
    /// The load under way is the one from the cache, not yet committed: its failure is the cache's.
    private var cacheLoad = false
    /// The first load's deadline: a server that has not answered at all counts as unreachable (#2297).
    private var answers = AnswerWatch()
    private var bridge: Bridge?
    /// The version 2 channel's port (bridge-contract D4).
    let channelPort: ChannelPort
    /// native-kit D2: the account's theme for the native surfaces, kept from the channel's `theme` events.
    let theme = KitTheme(store: DefaultsThemeStore())
    private var lifeObservers: [NSObjectProtocol] = []
    private let refresher = UIRefreshControl()
    /// Whether that control is on, or the page handles the pull itself (pull-to-sync D4).
    private var pull = PullRefresh()
    private var pullObserver: NSObjectProtocol?
    /// Receives the files the web app saves (shell-repairs D3); made with the first one.
    private var saver: DownloadSaver?
    private var barsObserver: NSObjectProtocol?
    private var paintObserver: NSObjectProtocol?
    /// The name of the launch screen's colour in the asset catalog (`UILaunchScreen` in Info.plist).
    static let launchColor = "LaunchBackground"
    /// The longest the launch colour stays before the web view shows whatever it has.
    static let revealCap: TimeInterval = 5
    /// The web view shows: the page drew its first frame or loaded, a load failed, or the cap passed (shell-first-paint).
    private(set) var revealed = false
    /// The launch screen's cap, started again when the app opens from the cache (#2297).
    private var revealTimer: Task<Void, Never>?
    /// The bars the web app asked for last; their icons come with the web view.
    private var bars: SystemBars?
    /// Single sign-on running in the system browser (app-sso-system-browser).
    private var authSession: ASWebAuthenticationSession?
    /// The next navigation to the start route stays in the web view: the server is older.
    private var webViewStart = false
    /// Takes the status bar tap for the page (status-bar-scroll-top).
    let scrollTopDecoy = ScrollTopDecoy()
    /// Observes vertical rail geometry changes in the web view (iPhone Duo outer display / landscape).
    private let verticalBarProbe = VerticalBarProbe()
    private var lastWebVerticalBar: VerticalBarLayout?
    /// The native frame (native-chrome-ios): on an iPhone with iOS 17, around the web view.
    private(set) var frame: FrameController?

    init(origin: URL) {
        self.origin = origin
        self.flow = SignInFlow(server: origin)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.limitsNavigationsToAppBoundDomains = AppBoundDomains.limitsNavigation(to: origin)
        // The bridge goes in before the web view is created: WebKit copies the
        // configuration, so a script added afterwards may never run.
        let bridge = Bridge(origin: origin, actions: BridgeHost(interactive: true))
        bridge.install(into: config.userContentController,
                       app: Version.app,
                       capabilities: Bridge.capabilities(biometric: BiometricKeyStore.available, share: true, haptics: Haptics.available,
                                                         frame: FrameController.available))
        WebLocation.install(into: config.userContentController, allowing: origin)
        let port = ChannelPort(origin: origin)
        port.install(into: config.userContentController)
        let web = WKWebView(frame: .zero, configuration: config)
        self.webView = web
        self.bridge = bridge
        self.channelPort = port
        port.webView = web
        super.init()
        let theme = self.theme
        port.channel.on("theme") { theme.receive($0) }
        if FrameController.available {
            let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            frame = FrameController(webView: web, channel: port.channel, settings: Prefs.shared,
                                    cold: ColdStart(dir: support, store: Prefs.shared.frameCold, build: Version.app),
                                    server: Origin.signature(origin), theme: theme)
        }
        // Hidden over the launch colour until the page has drawn its first frame, or has loaded
        // (shell-first-paint, shell-reveal-on-paint): the app goes from its launch screen to the
        // page with no empty web view between them.
        webView.alpha = 0
        holdLaunch()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        // No history back gesture (edge-swipe-menu, GitHub issue 1232): in an app an edge swipe
        // opens the menu, which the page does itself; screens have their own back buttons.
        webView.allowsBackForwardNavigationGestures = false
        // No link previews (shell-touch, GitHub issue 1338): a long press on a link must not
        // lift a browser preview of it out of the app. Links in notes and comments keep the
        // text selection and its Copy.
        webView.allowsLinkPreview = false
        // The page reaches every edge and pads itself by env(safe-area-inset-*) (viewport-fit=cover).
        // The default adjustment would also inset the scroll view, shrinking 100dvh by the top and
        // bottom insets and leaving the bar colour as a band under the tab bar.
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        // A tap on the status bar goes to the page (status-bar-scroll-top D1): the web view's
        // scroll view gives it up, and the decoy takes it and tells the page.
        webView.scrollView.scrollsToTop = false
        scrollTopDecoy.onTap = { [weak self] in self?.webView.evaluateJavaScript(ScrollTop.script) }
        webView.addSubview(scrollTopDecoy)
        verticalBarProbe.frame = webView.bounds
        verticalBarProbe.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        verticalBarProbe.onLayoutChange = { [weak self] in self?.syncWebVerticalBar() }
        webView.addSubview(verticalBarProbe)
        // No previous, next and Done bar above the keyboard (ios-keyboard-bar D1).
        KeyboardBar.remove(from: webView)
        // Pull to refresh: the gesture every iOS person tries when a page looks stale. A web app
        // with its own pull to sync takes it over (pull-to-sync D4); an older one keeps this reload.
        refresher.addTarget(self, action: #selector(pulledToRefresh), for: .valueChanged)
        applyPull()
        pullObserver = NotificationCenter.default.addObserver(forName: PullRefresh.handled, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.pull.handledByPage()
                self?.applyPull()
            }
        }
        // The web app has drawn its first frame (shell-reveal-on-paint D2): no need to wait for its load.
        paintObserver = NotificationCenter.default.addObserver(forName: FirstPaint.painted, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.reveal() }
        }
        // The last bars the app asked for, before the page draws (theme-engine D8).
        if let json = Prefs.shared.systemBars, let bars = SystemBars.parse(json) { apply(bars) }
        barsObserver = NotificationCenter.default.addObserver(forName: SystemBars.changed, object: nil, queue: .main) { [weak self] note in
            guard let json = note.userInfo?["json"] as? String, let bars = SystemBars.parse(json) else { return }
            MainActor.assumeIsolated { self?.apply(bars) }
        }
        #if DEBUG
        webView.isInspectable = true
        #endif
        if port != nil { observeLifecycle() }
    }

    /// The shell's events on the channel (bridge-contract D7): `visible` and `hidden` with the
    /// app's activity, `memory-low` with the system's warning; only once the page has spoken.
    private func observeLifecycle() {
        let center = NotificationCenter.default
        lifeObservers = [
            center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.channelEvent("visible") }
            },
            center.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.checkPage() }
            },
            center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.channelEvent("hidden") }
            },
            center.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.channelEvent("memory-low") }
            },
        ]
    }

    private func channelEvent(_ name: String) {
        let channel = channelPort.channel
        guard channel.connected else { return }
        channel.event(name)
    }

    /// The theme's bar colour behind the page: the status bar area, the first frame and the
    /// overscroll; and the icons on it (shell-repairs D7).
    func apply(_ bars: SystemBars) {
        self.bars = bars
        // Over the launch colour the system chooses the icons; the bars' own come with the page.
        StatusBar.show(lightIcons: revealed ? bars.lightIcons : nil)
        let color = bars.color
        webView.isOpaque = false
        webView.backgroundColor = color
        webView.scrollView.backgroundColor = color
        webView.underPageBackgroundColor = color
    }

    /// The web view shows at the latest `revealCap` from now. Started again when the app opens
    /// from the cache, so the cached page gets the whole cap to draw, as on Android (`LaunchHold.extend`).
    private func holdLaunch() {
        revealTimer?.cancel()
        revealTimer = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(ShellController.revealCap * 1_000_000_000))
            guard !Task.isCancelled else { return }
            self?.reveal()
        }
    }

    /// Shows the web view in place of the launch colour, with the status bar icons of its bars.
    func reveal() {
        guard !revealed else { return }
        revealed = true
        if let bars { StatusBar.show(lightIcons: bars.lightIcons) }
        UIView.animate(withDuration: 0.2) { self.webView.alpha = 1 }
    }

    /// Hands a download WebKit started to the saver, which asks where the file goes.
    private func save(_ download: WKDownload) {
        let saver = self.saver ?? DownloadSaver { [weak self] in self?.topViewController() }
        self.saver = saver
        saver.take(download)
    }

    /// The controller on top of the web view's window, for the export sheet.
    private func topViewController() -> UIViewController? {
        var top = webView.window?.rootViewController
        while let presented = top?.presentedViewController, !presented.isBeingDismissed { top = presented }
        return top
    }

    @objc private func pulledToRefresh() {
        webView.reload()
        watchForAnswerWhileShowing()
    }

    /// The refresh control is on the web view only while the shell answers the pull.
    private func applyPull() {
        if pull.native {
            if webView.scrollView.refreshControl == nil { webView.scrollView.refreshControl = refresher }
        } else {
            refresher.endRefreshing()
            webView.scrollView.refreshControl = nil
        }
    }

    /// The first page: the server's start page, or `path` of it when one was waiting (a quick
    /// action or a notification that launched the app, before this view appeared).
    func load(path: String? = nil) {
        // The page that showed, if any, is being replaced: a failure of this load is the app's.
        loaded = false
        flow.started(origin)
        triedCache = false
        cacheLoad = false
        // A load still under way is replaced: this one's first policy decision is not its redirect.
        provisional = false
        var request = URLRequest(url: path.flatMap { URL(string: $0, relativeTo: origin)?.absoluteURL } ?? origin)
        request.cachePolicy = .useProtocolCachePolicy
        webView.load(request)
        watchForAnswer()
    }

    /// A server that does not answer at all (switched off behind a VPN such as Tailscale, a home
    /// address away from home) makes iOS wait a minute or more for the connection, with an
    /// empty web view once the launch screen's cap has passed. After `AnswerWatch.deadline`
    /// without an answer the load counts as offline, as a refused connection does: the app
    /// opens from the cache, or the offline screen shows (#2297). Only when the cache holds a
    /// copy: without one the load waits for the system, so a slow server still opens. With a
    /// page of the server showing (a pull to refresh, a path opened in it), the load just stops
    /// and that page stays (#2377).
    private func watchForAnswer() {
        guard Self.hasCopy(loadedOrigin: Prefs.shared.loadedOrigin, origin: origin) else { return }
        let ticket = answers.start()
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(AnswerWatch.deadline * 1_000_000_000))
            guard let self, self.answers.isUnanswered(ticket) else { return }
            self.answers.answered()
            let showing = self.loaded
            self.webView.stopLoading()
            self.refresher.endRefreshing()
            if showing { return }
            self.loaded = false
            self.record(NSError(domain: NSURLErrorDomain, code: NSURLErrorTimedOut))
        }
    }

    /// The deadline for a load the shell starts over a page of the server that shows (a pull to
    /// refresh, a path from a widget or a reminder); a sign-in page waits for its own site (#2377).
    private func watchForAnswerWhileShowing() {
        guard loaded, foreignHost == nil else { return }
        watchForAnswer()
    }

    /// Opens the app from the web view's own cache, without the network. The portable build
    /// (the App Store one) has no service worker, so when the server is unreachable at launch
    /// this is its offline start: the cached page boots and reads its IndexedDB, and the web
    /// app syncs once the server answers again (#1458). A first-ever launch with nothing cached
    /// still fails, and then the offline screen is shown.
    private func loadFromCache() {
        triedCache = true
        cacheLoad = true
        if !revealed { holdLaunch() }
        var request = URLRequest(url: origin)
        request.cachePolicy = .returnCacheDataDontLoad
        webView.load(request)
    }

    /// Whether the web view's cache holds a copy of this origin's app: one of its pages finished
    /// loading before (`Prefs.loadedOrigin`). Pinned by OfflineStartTests.testTheDeadlineNeedsACopy.
    static func hasCopy(loadedOrigin: String?, origin: URL) -> Bool {
        loadedOrigin == Origin.signature(origin)
    }

    /// Whether an errored load should fall back to the cache instead of showing the failure:
    /// only an offline failure of the first load of this launch, and only once. Pinned by
    /// ShellTests.testOfflineFirstLoadFallsBackToTheCacheOnce.
    static func shouldRetryFromCache(kind: Failure.Kind, triedCache: Bool, loaded: Bool) -> Bool {
        kind == .offline && !triedCache && !loaded
    }

    /// Whether a navigation that failed before it committed leaves the page that shows in place:
    /// a reload or a path opened while the server cannot be reached, or one a newer load
    /// cancelled. WebKit keeps that page alive, and the web app says it is offline itself, so
    /// the offline screen must not cover it (#2377). Pinned by OfflineStartTests.testAFailedReloadKeepsThePage.
    static func keepsPage(after error: NSError, cacheLoad: Bool, loaded: Bool) -> Bool {
        guard loaded else { return false }
        let kind = failureKind(of: error, cacheLoad: cacheLoad)
        return kind == .offline || kind == .cancelled
    }

    /// Opens a path of the web app in the same web view, e.g. `/?task=…` from a widget or a reminder.
    func open(path: String) {
        guard let url = URL(string: path, relativeTo: origin)?.absoluteURL else { return }
        webView.load(URLRequest(url: url))
        watchForAnswerWhileShowing()
    }

    /// The domain is one the build declares, so the app-bound rules allow navigation only
    /// within it; anything else is refused before it is even loaded.
    private func allowed(_ url: URL) -> Bool {
        let scheme = (url.scheme ?? "").lowercased()
        if scheme == "about" || scheme == "" { return true }
        return Origin.same(url, origin)
    }

    /// Leaves a sign-in page (the site bar's close button): the flow ends and the server opens again.
    func leaveSignIn() {
        flow.end()
        foreignHost = nil
        failure = nil
        load()
    }

    /// A back or forward step to a page of another origin outside a flow is a sign-in page
    /// left in the history: the step goes on to the nearest page of the server before it.
    private func skipSignInPage(to url: URL) {
        let back = webView.backForwardList.backList // oldest first
        // A forward step to a sign-in page just stays where it is.
        guard let at = back.lastIndex(where: { $0.url == url }) else { return }
        if let server = back[..<at].last(where: { allowed($0.url) }) { webView.go(to: server) } else { load() }
    }

    /// The page that committed: the site bar names a host of another origin.
    private func showSite(_ url: URL?) {
        guard let url, SignInFlow.originOf(url) != nil else { return }
        foreignHost = allowed(url) ? nil : SignInFlow.hostOf(url)
        // Over a sign-in page of another origin the frame steps aside, and its site bar stays (D1).
        frame?.serverPage(foreignHost == nil)
    }

    /// The view that goes on screen: the frame around the web view, or the web view itself.
    var pageView: UIView { frame?.view ?? webView }

    private func record(_ error: Error) {
        let nsError = error as NSError
        if nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled { return }
        let plan = Self.plan(for: nsError, cacheLoad: cacheLoad, triedCache: triedCache, loaded: loaded)
        cacheLoad = false
        // The cache no longer holds the app (evicted): the next load waits for the server again.
        if plan.copyGone { Prefs.shared.loadedOrigin = nil }
        if plan.retryFromCache {
            loadFromCache()
            return
        }
        failure = Failure(kind: plan.kind, detail: nsError.localizedDescription)
        reveal()
    }

    /// What a failed load leads to: the failure's kind, whether the cache is tried next, and
    /// whether the copy in the cache is gone because the load from it failed (#2297).
    struct FailurePlan: Equatable {
        let kind: Failure.Kind
        let retryFromCache: Bool
        let copyGone: Bool
    }

    /// Pinned by OfflineStartTests.testAFailedCacheLoadForgetsTheCopy.
    static func plan(for error: NSError, cacheLoad: Bool, triedCache: Bool, loaded: Bool) -> FailurePlan {
        let kind = failureKind(of: error, cacheLoad: cacheLoad)
        return FailurePlan(kind: kind, retryFromCache: shouldRetryFromCache(kind: kind, triedCache: triedCache, loaded: loaded),
                           copyGone: cacheLoad)
    }

    /// The load from the cache failing for no named reason is the cache's miss (for instance
    /// `NSURLErrorResourceUnavailable`): the server is still the one that cannot be reached.
    /// Any later failure keeps its own kind.
    static func failureKind(of error: NSError, cacheLoad: Bool) -> Failure.Kind {
        let found = Self.kind(of: error)
        return cacheLoad && found == .other ? .offline : found
    }

    /// What kind of failure an error of a load is. Offline is every way the connection to the
    /// server can fail, including the POSIX errors a VPN's tunnel can hand on as they are
    /// (#2297). Pinned by OfflineStartTests.testConnectionFailuresCountAsOffline.
    static func kind(of error: NSError) -> Failure.Kind {
        if error.domain == NSPOSIXErrorDomain {
            switch error.code {
            case Int(ENETDOWN), Int(ENETUNREACH), Int(ECONNABORTED), Int(ECONNRESET), Int(ETIMEDOUT),
                 Int(ECONNREFUSED), Int(EHOSTDOWN), Int(EHOSTUNREACH):
                return .offline
            default:
                return .other
            }
        }
        switch error.code {
        case NSURLErrorServerCertificateUntrusted, NSURLErrorServerCertificateHasBadDate,
             NSURLErrorServerCertificateHasUnknownRoot, NSURLErrorServerCertificateNotYetValid,
             NSURLErrorSecureConnectionFailed, NSURLErrorAppTransportSecurityRequiresSecureConnection,
             NSURLErrorClientCertificateRejected, NSURLErrorClientCertificateRequired:
            return .untrusted
        case NSURLErrorCancelled:
            return .cancelled
        case NSURLErrorNotConnectedToInternet, NSURLErrorNetworkConnectionLost, NSURLErrorCannotFindHost,
             NSURLErrorCannotConnectToHost, NSURLErrorDNSLookupFailed, NSURLErrorTimedOut,
             NSURLErrorDataNotAllowed, NSURLErrorInternationalRoamingOff:
            return .offline
        default:
            return .other
        }
    }

    /// The share extension left files in the container: hand them over the way the browser
    /// extension does, once, and only on the capture screen that asked for them (`files=1`).
    private func handOverShareIfNeeded() {
        guard let url = webView.url,
              URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.contains(where: { $0.name == "files" && $0.value == "1" }) == true,
              let entry = ShareInbox.read(), let message = ShareInbox.message(entry) else { return }
        webView.evaluateJavaScript(ShareMap.handoverScript(message)) { [weak self] _, _ in
            ShareInbox.clear()
            self?.objectWillChange.send()
        }
    }
}

extension ShellController {
    enum Route: Equatable { case allow, browser, refused, skipBack, leave }

    /// Where a navigation of the web view goes (native-shells "Sign-in flows stay in the
    /// shell"). `mainFrame` is nil for a new window; `provisional`: a main-frame navigation
    /// is under way, so this decision is its HTTP redirect (WebKit names no redirect, and
    /// keeps the type of the tap that started it). The redirect of the server's single
    /// sign-on start route to the provider stays, and so does the rest of the sign-in.
    /// `onSignInPage`: a page of another origin shows, so back leaves the sign-in.
    static func route(_ url: URL, mainFrame: Bool?, type: WKNavigationType, provisional: Bool,
                      onSignInPage: Bool = false, flow: SignInFlow, server: URL) -> Route {
        let scheme = (url.scheme ?? "").lowercased()
        if scheme == "about" || scheme == "data" || scheme == "blob" || scheme == "" { return .allow }
        guard let mainFrame else { return .browser }
        let onServer = Origin.same(url, server)
        // A frame of the page: the server's own, or one a sign-in page embeds (a captcha).
        if !mainFrame { return onServer || flow.inSignIn ? .allow : .browser }
        if type == .backForward {
            // Back on a sign-in page returns to the server; a sign-in page left in the history
            // once the flow reached the server is stepped over.
            if onSignInPage { return .leave }
            if !onServer { return .skipBack }
        }
        switch flow.decide(url, isRedirect: provisional, hasGesture: !provisional && type == .linkActivated) {
        case .stay: return .allow
        case .browser: return provisional && SignInFlow.originOf(url) != nil ? .refused : .browser
        }
    }
}

extension ShellController: ASWebAuthenticationPresentationContextProviding {
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        webView.window ?? ASPresentationAnchor()
    }

    /// OpenTodo's own single sign-on: in the system browser when the server announces it
    /// (`app_sso`), otherwise in the web view as before.
    func beginSystemSignIn(_ start: URL) {
        guard authSession == nil else { return }
        var request = URLRequest(url: origin.appendingPathComponent("api/v1/health"), timeoutInterval: 10)
        request.cachePolicy = .reloadIgnoringLocalCacheData
        URLSession.shared.dataTask(with: request) { data, response, _ in
            let supported = SystemSignIn.opensSheet(healthStatus: (response as? HTTPURLResponse)?.statusCode, healthBody: data)
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                if supported {
                    self.presentSystemSignIn(link: SystemSignIn.isLink(start))
                } else {
                    self.webViewStart = true
                    self.webView.load(URLRequest(url: start))
                }
            }
        }.resume()
    }

    private func presentSystemSignIn(link: Bool) {
        let pending = SystemSignIn.pending()
        let session = ASWebAuthenticationSession(url: SystemSignIn.startURL(server: origin, pending, link: link),
                                                 callbackURLScheme: SystemSignIn.callbackScheme) { [weak self] url, _ in
            DispatchQueue.main.async { self?.finishSystemSignIn(url, pending) }
        }
        session.presentationContextProvider = self
        authSession = session
        if !session.start() { authSession = nil }
    }

    /// The sheet closed. A code is redeemed by the page of the server showing, so the session
    /// cookie lands in the web view; an error code shows on the sign-in screen; a closed
    /// sheet leaves the screen as it was.
    private func finishSystemSignIn(_ url: URL?, _ pending: SystemSignIn.Pending) {
        authSession = nil
        // The code and its verifier go only to a page of the server (SystemSignIn.finish).
        let onServer = webView.url.map { Origin.same($0, origin) } ?? false
        switch SystemSignIn.finish(url, state: pending.state, onServer: onServer) {
        case .redeem(let code):
            webView.evaluateJavaScript(SystemSignIn.redeemScript(code: code, verifier: pending.verifier))
        case .showError(let code):
            webView.load(URLRequest(url: SystemSignIn.errorURL(server: origin, code: code)))
        case .stay:
            break
        }
    }
}

extension ShellController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        // A redirect of the page is the server's answer.
        if provisional && action.targetFrame?.isMainFrame == true { answers.answered() }
        // A file the web app saves (an anchor with `download`): from the server or its own
        // object URLs it becomes a download; from anywhere else nothing is saved, and an
        // address of another site goes on as any link to it does.
        if action.shouldPerformDownload {
            if Downloads.saves(action: url, server: origin, shouldPerformDownload: true) { return decisionHandler(.download) }
            let scheme = (url.scheme ?? "").lowercased()
            if scheme == "blob" || scheme == "data" { return decisionHandler(.cancel) }
        }
        let mainFrame = action.targetFrame.map { $0.isMainFrame }
        if mainFrame == true, SystemSignIn.isStart(url, server: origin) {
            if webViewStart {
                webViewStart = false
            } else {
                decisionHandler(.cancel)
                beginSystemSignIn(url)
                return
            }
        }
        switch Self.route(url, mainFrame: mainFrame, type: action.navigationType, provisional: provisional && mainFrame == true,
                          onSignInPage: foreignHost != nil, flow: flow, server: origin) {
        case .allow:
            decisionHandler(.allow)
        case .browser:
            // A new window (target="_blank") and any other origin outside a sign-in flow belong in
            // the system browser, with the same schemes the bridge allows.
            if Bridge.safeExternal(url.absoluteString) { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        case .refused:
            // A redirect the flow does not follow (a sign-in that timed out): never the browser,
            // never an empty screen, but a way to start again from the server.
            decisionHandler(.cancel)
            failure = Failure(kind: .signIn, detail: "")
            loaded = false
        case .skipBack:
            decisionHandler(.cancel)
            skipSignInPage(to: url)
        case .leave:
            decisionHandler(.cancel)
            leaveSignIn()
        }
    }

    /// An answer of the server that is a file (an export, an attachment) is saved; every
    /// other answer is shown as before.
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if response.isForMainFrame { answers.answered() }
        guard let url = response.response.url,
              Downloads.saves(response: url, server: origin, isAttachment: Downloads.isAttachment(response.response),
                              canShowMIMEType: response.canShowMIMEType)
        else { return decisionHandler(.allow) }
        decisionHandler(.download)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        save(download)
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        // The navigation ended as a file: the page that shows stays, and is not a redirect's start.
        provisional = false
        refresher.endRefreshing()
        save(download)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        provisional = true
        if let url = webView.url { flow.started(url) }
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        provisional = false
        cacheLoad = false
        // Another document: the channel waits for it to speak, and the frame's screens start over.
        channelPort.pageChanged()
        frame?.pageChanged()
        showSite(webView.url)
        // Another page: the shell's pull to refresh is back until this page takes it over.
        pull.pageLoaded()
        applyPull()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        provisional = false
        showSite(webView.url)
        loaded = true
        if let url = webView.url, Origin.same(url, origin) { Prefs.shared.loadedOrigin = Origin.signature(origin) }
        failure = nil
        syncWebVerticalBar(force: true)
        reveal()
        refresher.endRefreshing()
        handOverShareIfNeeded()
    }

    /// Pushes iPhone Duo vertical rail geometry (or `.none`) into the web app root element so the
    /// web tab bar can dock into the outer vertical rail without double-insetting.
    private func syncWebVerticalBar(force: Bool = false) {
        guard verticalBarProbe.window != nil else { return }
        let layout = VerticalBarLayout.measure(in: verticalBarProbe)
        guard force || layout != lastWebVerticalBar else { return }
        lastWebVerticalBar = layout
        guard loaded, let url = webView.url, Origin.same(url, origin) else { return }
        let top = Int(layout.topClearance.rounded(.up))
        let bottom = Int(layout.bottomClearance.rounded(.up))
        let edgeJS: String
        switch layout.edge {
        case .leading: edgeJS = "r.dataset.verticalBar='leading';"
        case .trailing: edgeJS = "r.dataset.verticalBar='trailing';"
        case .none: edgeJS = "delete r.dataset.verticalBar;"
        }
        let js = """
        (()=>{const r=document.documentElement;if(!r)return;r.dataset.nativeShell='ios';\(edgeJS)\
        r.style.setProperty('--vertical-bar-top','\(top)px');\
        r.style.setProperty('--vertical-bar-bottom','\(bottom)px');\
        window.dispatchEvent(new CustomEvent('opentodo:vertical-bar'));})();
        """
        webView.evaluateJavaScript(js)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        answered(unlessCancelled: error)
        record(error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        provisional = false
        refresher.endRefreshing()
        answered(unlessCancelled: error)
        // A step the policy cancelled ("frame load interrupted": a link handed to the browser, a
        // refused redirect with its own message) leaves the page that shows in place. Before
        // issue #1188 the provider's redirect ended here, as "The app could not be loaded".
        let nsError = error as NSError
        if nsError.domain == "WebKitErrorDomain" && nsError.code == 102 { return }
        // A reload or a path opened over a working page, with the server unreachable: the page stays (#2377).
        if Self.keepsPage(after: nsError, cacheLoad: cacheLoad, loaded: loaded && foreignHost == nil) { return }
        loaded = false
        record(error)
    }

    /// An error ends the wait for an answer, except a load cancelled by a newer one.
    private func answered(unlessCancelled error: Error) {
        let nsError = error as NSError
        if nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled { return }
        answers.answered()
    }

    /// iOS ended the page's process (it does so to an app left in the background). A page of
    /// the server opens again the way a launch does, with the deadline and the cache behind
    /// it, not with a reload that waits on a server that is gone (#2297); a sign-in page reloads.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        reopenPage()
    }
}

extension ShellController {
    /// Opens the page again after its process ended. The pull to refresh is the shell's again,
    /// since a page that is gone cannot answer it (#2641).
    func reopenPage() {
        pull.pageLoaded()
        applyPull()
        if foreignHost != nil {
            webView.reload()
            return
        }
        loaded = false
        load(path: webView.url.flatMap { Origin.same($0, origin) ? $0.absoluteString : nil })
    }

    /// What the probe asks the page when the app comes back: how much the web app has drawn.
    /// -1 when the page has no app root (another page of the server), so it is left alone.
    static let pageProbe = "(function(){var r=document.getElementById('root');return r?r.childElementCount:-1})()"

    /// iOS can end the page's process while the app is suspended without the web view telling
    /// the shell, or with the shell's reload lost in the background: the app then comes back
    /// to an empty page that nothing can refresh (#2641). On the way back to the foreground the
    /// shell asks the page; a process that is gone, or an app root with nothing in it, opens
    /// the page again. Pinned by ShellTests.testAPageThatIsGoneOpensAgain.
    nonisolated static func pageGone(probe result: Any?, error: Error?) -> Bool {
        if let error = error as NSError? {
            return error.domain == WKError.errorDomain
                && (error.code == WKError.Code.webContentProcessTerminated.rawValue
                    || error.code == WKError.Code.webViewInvalidated.rawValue)
        }
        return (result as? Int) == 0
    }

    /// Asks the page whether it is still there, once the app is in the foreground again.
    func checkPage() {
        guard loaded, failure == nil, foreignHost == nil else { return }
        webView.evaluateJavaScript(Self.pageProbe) { [weak self] result, error in
            let gone = ShellController.pageGone(probe: result, error: error)
            MainActor.assumeIsolated {
                guard gone, let self, self.loaded else { return }
                self.reopenPage()
            }
        }
    }
}

/// The deadline on the first load of a launch (#2297), as on Android (AnswerWatch.kt): each
/// load takes a ticket, any answer of the server voids it, and a newer load replaces it.
struct AnswerWatch {
    /// How long a server may stay silent before the app opens from the cache: under the
    /// launch screen's cap, so the cached page or the offline screen follows the launch screen.
    static let deadline: TimeInterval = 3
    private var ticket = 0
    private var waiting = false

    mutating func start() -> Int {
        ticket += 1
        waiting = true
        return ticket
    }

    mutating func answered() { waiting = false }

    func isUnanswered(_ ticket: Int) -> Bool { waiting && ticket == self.ticket }
}

extension ShellController: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, Bridge.safeExternal(url.absoluteString) { UIApplication.shared.open(url) }
        return nil
    }

    /// Voice capture (native-shells "Microphone for voice capture"): the microphone for a page
    /// of the server, without WebKit's own prompt; anything else refused without a prompt.
    /// iOS still asks once for the app's microphone (NSMicrophoneUsageDescription).
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let kind: MediaCapture.Kind
        switch type {
        case .microphone: kind = .microphone
        case .camera: kind = .camera
        default: kind = .cameraAndMicrophone
        }
        // `origin` is the top-level page's; the asking frame's is its own security origin.
        // Both must be the server: an embedded frame of another site never gets the microphone.
        let top = Origin.signature(scheme: origin.protocol, host: origin.host, port: origin.port)
        let asking = frame.securityOrigin
        let requester = Origin.signature(scheme: asking.protocol, host: asking.host, port: asking.port)
        decisionHandler(MediaCapture.grants(server: self.origin, top: top, requester: requester, kind: kind) ? .grant : .deny)
    }
}

/// Which capture request the web view grants: the microphone alone, to a page of the server.
/// WebKit decides a request as a whole, so one that also asks for the camera is refused (the
/// Android shell can grant its microphone part). Both apps read `microphone/cases.json`.
enum MediaCapture {
    enum Kind { case microphone, camera, cameraAndMicrophone }

    /// `top`: the top-level page's origin, `requester`: the asking frame's, both as
    /// `Origin.signature` writes them. Both must be the server's.
    static func grants(server: URL, top: String, requester: String, kind: Kind) -> Bool {
        let own = Origin.signature(server)
        return kind == .microphone && !(server.host ?? "").isEmpty && top == own && requester == own
    }
}

struct ShellView: View {
    @EnvironmentObject private var model: AppModel
    @StateObject private var shell: ShellController

    init(origin: URL) {
        _shell = StateObject(wrappedValue: ShellController(origin: origin))
    }

    var body: some View {
        VStack(spacing: 0) {
            // The web view has no address bar: a page of another origin (a sign-in page) is named.
            if let host = shell.foreignHost { SiteBar(host: host) { shell.leaveSignIn() } }
            WebViewContainer(view: shell.pageView)
                .ignoresSafeArea(edges: shell.foreignHost == nil ? .all : .bottom)
        }
        // The launch screen's colour, behind the web view until it shows (shell-first-paint).
        .background(Color(ShellController.launchColor).ignoresSafeArea())
        .overlay {
            if let failure = shell.failure, !shell.loaded { FailureView(failure: failure) { shell.load() } }
        }
        // onChange does not fire for a path set before the view appeared (a cold start).
        .onAppear {
            guard shell.webView.url == nil else { return }
            // The last list's picture while the page loads (native-chrome-ios D6).
            shell.frame?.coldStart()
            shell.load(path: model.pendingPath)
            model.pendingPath = nil
        }
        .onChange(of: model.pendingPath) { path in
            guard let path else { return }
            shell.open(path: path)
            model.pendingPath = nil
        }
        // The key commands of the iPad's shortcut overlay reach the page (tablet-shells D1).
        .focusedSceneValue(\.shortcutSender, { [channel = shell.channelPort.channel] id in KeyCommands.send(channel, id: id) })
    }
}

struct FailureView: View {
    let failure: ShellController.Failure
    let retry: () -> Void

    private var message: (title: String, body: String) {
        switch failure.kind {
        case .offline: return ("No connection to your server.", "Check the address and your network, then try again.")
        case .untrusted: return ("That server's certificate is not trusted.", "Install your server's certificate on this device, or use an address with a trusted certificate.")
        case .signIn: return ("Signing in didn't continue in the app.", "Start again from your server's address.")
        case .cancelled, .other: return ("The app could not be loaded.", failure.detail)
        }
    }

    var body: some View {
        VStack(spacing: 12) {
            Text(message.title).font(.headline)
            Text(message.body).font(.subheadline).multilineTextAlignment(.center)
            Button(failure.kind == .signIn ? "Sign in here" : "Try again", action: retry).buttonStyle(.borderedProminent).padding(.top, 4)
        }
        .padding(32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.systemGroupedBackground))
    }
}

/// The host of the sign-in page showing and the way back to the server.
struct SiteBar: View {
    let host: String
    let close: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "lock").font(.footnote).foregroundStyle(.secondary).accessibilityHidden(true)
            Text("Signing in on \(host)").font(.footnote).lineLimit(1).truncationMode(.middle)
            Spacer(minLength: 8)
            Button(action: close) { Image(systemName: "xmark").font(.body.weight(.semibold)).frame(width: 44, height: 44) }
                .accessibilityLabel("Back to OpenTodo")
                .accessibilityIdentifier("site-bar-close")
        }
        .padding(.leading, 16)
        .padding(.trailing, 4)
        .background(.bar)
        .accessibilityElement(children: .contain)
    }
}

/// The one scroll view iOS hands a status bar tap to (status-bar-scroll-top D1): 1 × 1
/// No keyboard accessory bar (ios-keyboard-bar D1): WebKit's content view supplies the
/// previous, next and Done bar through `inputAccessoryView`. The view is given a subclass
/// of its own class, made once, that supplies none. Done stays reachable through the
/// keyboard's return key and a tap outside. Guarded: without the content view, or if the
/// class cannot be made, nothing changes and the bar stays.
enum KeyboardBar {
    static let className = "OpenTodoContentViewWithoutBar"

    /// Removes the bar from this web view; returns whether it did.
    @discardableResult
    static func remove(from webView: WKWebView) -> Bool {
        guard let content = webView.scrollView.subviews.first(where: { NSStringFromClass(type(of: $0)).hasPrefix("WKContent") })
            ?? webView.scrollView.subviews.first(where: { NSStringFromClass(type(of: $0)) == className })
        else { return false }
        if NSStringFromClass(type(of: content)) == className { return true }
        guard let subclass = subclass(of: type(of: content)) else { return false }
        object_setClass(content, subclass)
        return true
    }

    private static func subclass(of base: AnyClass) -> AnyClass? {
        if let made = NSClassFromString(className) { return made }
        guard let made = objc_allocateClassPair(base, className, 0) else { return nil }
        let getter = #selector(getter: UIResponder.inputAccessoryView)
        guard let method = class_getInstanceMethod(base, getter) else {
            objc_disposeClassPair(made)
            return nil
        }
        let none: @convention(block) (AnyObject) -> UIView? = { _ in nil }
        class_addMethod(made, getter, imp_implementationWithBlock(none), method_getTypeEncoding(method))
        objc_registerClassPair(made)
        return made
    }
}

/// point, taller in content than its frame and scrolled off its top, so it always counts as
/// scrollable; its delegate tells the page and declines, so it never moves. It takes no
/// touches and is not on the accessibility tree.
final class ScrollTopDecoy: UIScrollView, UIScrollViewDelegate {
    var onTap: () -> Void = {}

    init() {
        super.init(frame: CGRect(x: 0, y: 0, width: 1, height: 1))
        contentSize = CGSize(width: 1, height: 3)
        contentOffset = CGPoint(x: 0, y: 1)
        scrollsToTop = true
        isUserInteractionEnabled = false
        showsVerticalScrollIndicator = false
        backgroundColor = .clear
        isAccessibilityElement = false
        accessibilityElementsHidden = true
        delegate = self
    }

    required init?(coder: NSCoder) { nil }

    func scrollViewShouldScrollToTop(_ scrollView: UIScrollView) -> Bool {
        onTap()
        return false
    }
}

/// Observes vertical bar edge and occlusion geometry for `ShellController` without altering layout.
final class VerticalBarProbe: UIView {
    var onLayoutChange: () -> Void = {}

    init() {
        super.init(frame: .zero)
        isUserInteractionEnabled = false
        backgroundColor = .clear
        isAccessibilityElement = false
        accessibilityElementsHidden = true
        #if compiler(>=6.4)
        if #available(iOS 27.1, *) {
            registerForTraitChanges(UITraitCollection.systemTraitsAffectingVerticalBarEdge) { (self: VerticalBarProbe, _) in
                self.setNeedsLayout()
            }
        }
        #endif
    }

    required init?(coder: NSCoder) { nil }

    override func layoutSubviews() {
        super.layoutSubviews()
        onLayoutChange()
    }

    override func safeAreaInsetsDidChange() {
        super.safeAreaInsetsDidChange()
        setNeedsLayout()
    }
}

struct WebViewContainer: UIViewRepresentable {
    let view: UIView
    func makeUIView(context: Context) -> UIView { view }
    func updateUIView(_ uiView: UIView, context: Context) {}
}
