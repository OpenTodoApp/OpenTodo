import SwiftUI
import UIKit
import WebKit

/// What the frame reads of the shell's settings (`Prefs`), a stand-in in the tests.
@MainActor
protocol FrameSettings: AnyObject {
    var nativeScreens: Bool { get set }
}

extension Prefs: FrameSettings {}

/// The layers of the frame around the one web view (native-chrome-ios): the picture of the screen
/// below, the page, the native list over it (native-today-ios), the picture of the screen leaving
/// (or of the last launch), and the tab bar.
final class FrameHostView: UIView {
    let under = FrameHostView.makeLayer()
    let over = FrameHostView.makeLayer()
    let page: UIView
    var bar: UIView? {
        didSet {
            oldValue?.removeFromSuperview()
            if let bar { addSubview(bar) }
            setNeedsLayout()
        }
    }
    /// The native list, over the page and under the pictures.
    var list: UIView? {
        didSet {
            oldValue?.removeFromSuperview()
            if let list { insertSubview(list, aboveSubview: page) }
            setNeedsLayout()
        }
    }
    /// The native quick-add sheet, over everything while it is open.
    var sheet: UIView? {
        didSet {
            oldValue?.removeFromSuperview()
            if let sheet { addSubview(sheet) }
            setNeedsLayout()
        }
    }
    /// A touch starts somewhere in the frame (a tap may push a screen: the page's picture is taken first).
    var onTouchDown: () -> Void = {}
    /// The size or the safe area changed: the room the bar takes may be another.
    var onLayout: () -> Void = {}
    /// The bounds size changed (rotation, folding or unfolding on iPhone Duo, Split View).
    var onSizeChange: (_ previous: CGSize, _ current: CGSize) -> Void = { _, _ in }
    /// Active vertical rail layout (iPhone Duo outer display / landscape), or `.none`.
    var verticalLayout: VerticalBarLayout = .none
    /// Called when the measured vertical rail layout changes (edge or top/bottom clearances).
    var onVerticalLayout: (_ layout: VerticalBarLayout) -> Void = { _ in }
    private var lastSize: CGSize = .zero

    init(page: UIView) {
        self.page = page
        super.init(frame: .zero)
        backgroundColor = .clear
        addSubview(under)
        addSubview(page)
        addSubview(over)
        under.isHidden = true
        over.isHidden = true
        #if compiler(>=6.4)
        if #available(iOS 27.1, *) {
            registerForTraitChanges(UITraitCollection.systemTraitsAffectingVerticalBarEdge) { (self: FrameHostView, _) in
                self.setNeedsLayout()
            }
        }
        #endif
    }

    required init?(coder: NSCoder) { nil }

    /// The room the tab bar keeps at the bottom: the bar and the home indicator's area (0 when in the vertical rail).
    var room: CGFloat {
        verticalLayout.edge == .none ? FrameBar.room + (window?.safeAreaInsets.bottom ?? safeAreaInsets.bottom) : 0
    }

    /// Where the tab bar sits inside `bounds`, either inside the vertical rail on iPhone Duo
    /// outer displays or at the bottom keeping clear of the home indicator and horizontal safe areas.
    static func barFrame(bounds: CGRect, safeArea: UIEdgeInsets, verticalLayout: VerticalBarLayout = .none) -> CGRect {
        switch verticalLayout.edge {
        case .leading where safeArea.left > 0:
            let top = max(verticalLayout.topClearance, 0)
            let bottom = max(verticalLayout.bottomClearance, 0)
            return CGRect(x: 0, y: top, width: safeArea.left, height: max(bounds.height - top - bottom, 0))
        case .trailing where safeArea.right > 0:
            let top = max(verticalLayout.topClearance, 0)
            let bottom = max(verticalLayout.bottomClearance, 0)
            return CGRect(x: max(bounds.width - safeArea.right, 0), y: top, width: safeArea.right, height: max(bounds.height - top - bottom, 0))
        default:
            let left = max(safeArea.left, 0)
            let right = max(safeArea.right, 0)
            let bottom = max(safeArea.bottom, 0)
            let height = FrameBar.room + bottom
            let width = max(bounds.width - left - right, 0)
            return CGRect(x: min(left, bounds.width), y: bounds.height - height, width: width, height: height)
        }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let insets = window?.safeAreaInsets ?? safeAreaInsets
        let measured = window != nil ? VerticalBarLayout.measure(in: self) : verticalLayout
        if measured != verticalLayout {
            verticalLayout = measured
            onVerticalLayout(measured)
        }
        // Bounds and centre, not frames: the layers move by their transforms.
        for v in [under, page, over] + (list.map { [$0] } ?? []) + (sheet.map { [$0] } ?? []) {
            v.bounds = CGRect(origin: .zero, size: bounds.size)
            v.center = CGPoint(x: bounds.midX, y: bounds.midY)
        }
        if let bar {
            bar.frame = Self.barFrame(bounds: bounds, safeArea: insets, verticalLayout: verticalLayout)
            bringSubviewToFront(bar)
        }
        if let sheet { bringSubviewToFront(sheet) }
        let size = bounds.size
        if size != lastSize {
            let previous = lastSize
            lastSize = size
            onSizeChange(previous, size)
        }
        onLayout()
    }

    override func safeAreaInsetsDidChange() {
        super.safeAreaInsetsDidChange()
        setNeedsLayout()
    }

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        if event?.type == .touches { onTouchDown() }
        return super.hitTest(point, with: event)
    }

    private static func makeLayer() -> UIImageView {
        let v = UIImageView()
        v.contentMode = .scaleToFill
        v.isUserInteractionEnabled = false
        v.isAccessibilityElement = false
        v.accessibilityElementsHidden = true
        return v
    }
}

/// The native frame on iPhone (native-chrome-ios, the Android frame's behaviour): with Native
/// screens on, the app draws the tab bar and the add button over the one web view, and moves
/// between screens itself: a push slides the new page in over a picture of the old one, Back
/// (the left-edge swipe, interactive) slides the page off over a picture of the one below. The
/// web app is told with the `frame` event and leaves its own chrome out. No task semantics:
/// the page says where it is and what the bar shows, the frame sends taps back as intents.
@MainActor
final class FrameController: NSObject, UIGestureRecognizerDelegate {
    /// The frame is offered on an iPhone with iOS 17 or later (D1): an iPad keeps the web chrome.
    static var available: Bool {
        guard #available(iOS 17, *) else { return false }
        return UIDevice.current.userInterfaceIdiom == .phone
    }

    static let pictures = 8
    /// How long a push waits for the new page's paint before it slides in anyway (D3).
    static let revealWait: TimeInterval = 0.4
    /// How long Back's cover waits for the web app's `navigated`.
    static let coverWait: TimeInterval = 0.6
    /// The cold start's picture goes after this, whatever the page says.
    static let coldMax: TimeInterval = 6
    /// How long the frame waits for the web view to have drawn.
    static let webDrawMax: TimeInterval = 1
    static let captureEvery: TimeInterval = 0.3
    static let captureRetry: TimeInterval = 0.1
    /// Past this share of the width (or on a flick) the edge swipe goes back (D4).
    static let commitFraction: CGFloat = 0.5
    static let flick: CGFloat = 800
    /// The screen below moves a third of the way and is dimmed, as the platform's own pushes.
    static let parallax: CGFloat = 1.0 / 3
    static let dim: CGFloat = 0.15

    let ui = FrameUi()
    let view: FrameHostView
    private let webView: WKWebView
    private let channel: SurfaceChannel
    private let settings: FrameSettings
    private let cold: ColdStart
    private let server: String
    private let reduceMotion: () -> Bool
    private let kit: KitModel
    private var host: UIHostingController<AnyView>?
    private var listHost: UIHostingController<AnyView>?
    private var sheetHost: UIHostingController<AnyView>?
    /// The native quick-add sheet (native-quick-add-ios).
    let quickAdd: QuickAddSurface
    /// The native Today (native-today-ios): over the page while the frame shows Today.
    let today: ListSurface
    /// The other native lists by route, least recently used first (native-lists-ios D1).
    private var lists: [(route: String, surface: ListSurface)] = []
    /// The list the layer draws.
    private let layer: ListLayer
    /// The page says its route is a list the `list` view draws.
    private var topList = false
    /// The route whose own page the person asked for over its native list: the page shows until the route changes.
    private var peek: String?
    /// The page shows a sheet, a dialog, a menu or selection over its list: the native Today steps aside.
    private var covered = false
    /// The launch drew a native list from its kept view; it stays until the page says where it is.
    private var coldList: ListSurface?
    private var listWaitDue: Task<Void, Never>?
    private let stack = NavStack<UIImage>(pictures: FrameController.pictures)
    private var counts: ShellCounts?
    private var countsSub: String?
    private var chrome = ShellChrome(shown: false, minimised: false, add: false)
    private var lastFrame: ShellFrame?
    private var onServerPage = true
    /// The web app said `ready`: its tasks are loaded, so its lists show them (not their empty state).
    private var loaded = false
    /// The last screen's picture is drawn over the page until the page has drawn (D6).
    private var coldShown = false
    /// `coldStart()` was asked before the view had a laid-out width; re-evaluate on first layout.
    private var pendingColdStart = false
    private var coldDue: Task<Void, Never>?
    /// The route the launch's picture shows, until the page's first screen says where it opened.
    private var coldRoute: String?
    /// Whether a launch opens the screen on top, as the web app last said; nil when it did not say.
    private var topLaunch: Bool?
    private var lastCapture: CFTimeInterval = 0
    private var animator: UIViewPropertyAnimator?
    /// A push waiting for its page to be drawn.
    private var revealDue: Task<Void, Never>?
    /// Back's cover, waiting for `navigated`.
    private var coverDue: Task<Void, Never>?
    /// A Back in progress (the edge swipe): the page is hidden under its picture.
    private(set) var dragging = false
    private var edgeBack = false
    private var edgeGesture: UIScreenEdgePanGestureRecognizer?
    private var observers: [NSObjectProtocol] = []

    /// The frame draws the chrome now.
    private(set) var hosted = false
    /// The cold start's picture is still over the page (for the tests).
    var coldShowing: Bool { coldShown }
    /// The screens the frame holds, top last (for the tests).
    var screens: Int { stack.count }
    /// The native Today is on screen.
    var listShown: Bool { !(view.list?.isHidden ?? true) }
    /// The native list on screen, by its route ("today" for Today), if any (for the tests).
    var shownList: String? { listShown ? layer.current.map { $0.route ?? "today" } : nil }
    /// The native list the layer draws now, shown or not (for the tests).
    var currentList: ListSurface? { layer.current }

    /// Native lists kept besides Today, with their last views.
    static let keptLists = 4

    /// Every this many views, the native Today's view is kept (D4).
    static let keepEvery = 10

    init(webView: WKWebView, channel: SurfaceChannel, settings: FrameSettings, cold: ColdStart, server: String, theme: KitTheme,
         reduceMotion: @escaping () -> Bool = { UIAccessibility.isReduceMotionEnabled }) {
        self.webView = webView
        self.channel = channel
        self.settings = settings
        self.cold = cold
        self.server = server
        self.reduceMotion = reduceMotion
        self.kit = KitModel(theme: theme)
        self.view = FrameHostView(page: webView)
        self.today = ListSurface()
        self.layer = ListLayer()
        self.quickAdd = QuickAddSurface()
        super.init()
        view.onTouchDown = { [weak self] in self?.capture(force: false) }
        view.onSizeChange = { [weak self] previous, current in self?.sizeChanged(from: previous, to: current) }
        view.onLayout = { [weak self] in self?.sendFrame(force: false) }
        view.onVerticalLayout = { [weak self] layout in
            self?.ui.verticalEdge = layout.edge
            self?.host?.safeAreaRegions = layout.edge == .none ? .all : []
            self?.sendFrame(force: false)
        }
        let edge = UIScreenEdgePanGestureRecognizer(target: self, action: #selector(edgePan(_:)))
        edge.edges = .left
        edge.delegate = self
        edgeGesture = edge
        view.addGestureRecognizer(edge)
        // The edge is the frame's while it is hosted: the page's scroll waits for it to fail.
        webView.scrollView.panGestureRecognizer.require(toFail: edge)
        let bar = AnyView(ProvideKit(model: kit) { [ui] in
            FrameTabBarHost(ui: ui, onTap: { [weak self] in self?.tab($0, hold: false) },
                            onHold: { [weak self] in self?.hold($0) },
                            onAdd: { [weak self] in self?.add() })
        })
        let hosting = UIHostingController(rootView: bar)
        hosting.view.backgroundColor = .clear
        hosting.view.isHidden = true
        hosting.safeAreaRegions = view.verticalLayout.edge == .none ? .all : []
        host = hosting
        view.bar = hosting.view
        let list = UIHostingController(rootView: AnyView(ProvideKit(model: kit) { [layer, ui] in
            ListLayerView(layer: layer, ui: ui).ignoresSafeArea(.keyboard)
        }))
        list.view.backgroundColor = .clear
        list.view.isHidden = true
        listHost = list
        view.list = list.view
        let sheet = UIHostingController(rootView: AnyView(ProvideKit(model: kit) { [quickAdd] in
            QuickAddSheet(surface: quickAdd)
        }))
        sheet.view.backgroundColor = .clear
        sheet.view.isHidden = true
        sheetHost = sheet
        view.sheet = sheet.view
        quickAdd.attach(channel)
        quickAdd.changed = { [weak self] in
            guard let self else { return }
            self.sheetHost?.view.isHidden = !self.quickAdd.shown
            self.showChrome()
        }
        quickAdd.fallback = { [weak self] in self?.intent("open-quick-add") }
        wire(today)
        listen()
        observeLifecycle()
    }

    private func listen() {
        // `ready` comes once the tasks are loaded, after the first `navigated`: the stack stays.
        channel.on("ready") { [weak self] _ in
            guard let self else { return }
            self.pendingColdStart = false
            self.loaded = true
            self.update(force: true)
            // The cold start's picture stays until the lists are drawn with their tasks.
            if self.coldShown { self.afterWebDraw { [weak self] in self?.endColdStart() } }
        }
        channel.on("frame-setting") { [weak self] d in
            guard let self, let s = Self.read(d, ShellFrameSetting.self) else { return }
            self.settings.nativeScreens = s.on
            self.update()
        }
        channel.on("chrome") { [weak self] d in
            guard let self, let c = Self.read(d, ShellChrome.self) else { return }
            self.chrome = c
            self.showChrome()
        }
        channel.on("navigated") { [weak self] d in
            guard let self, let n = Self.read(d, ShellNavigated.self) else { return }
            self.navigated(n)
        }
        channel.on("covered") { [weak self] d in
            guard let self else { return }
            self.covered = Self.read(d, ShellCovered.self)?.covered == true
            self.showToday()
        }
        // A locked or signed-out account leaves no picture of its pages behind (D6).
        for name in ["locked", "signed-out"] {
            channel.on(name) { [weak self] _ in
                guard let self else { return }
                self.pendingColdStart = false
                self.forgetPictures()
                self.cold.forget()
                self.endColdStart()
                self.coldList = nil
                self.quickAdd.forget()
                self.showToday()
            }
        }
    }

    /// A native list's callbacks into the frame.
    private func wire(_ s: ListSurface) {
        s.attach(channel)
        s.changed = { [weak self, weak s] in
            guard let self, let s else { return }
            self.showToday()
            // Every tenth view is kept too, so a crash does not lose the day.
            if s === self.layer.current && s.views % Self.keepEvery == 0 && self.listShown { self.keepToday() }
        }
        s.leaving = { [weak self] in self?.capture(force: true) }
        // A section's "+": the native sheet over this list, adding into the section (D4).
        s.addWanted = { [weak self, weak s] section in
            guard let self, let s, self.channel.connected else { return }
            self.quickAdd.open(route: s.route ?? "/today", section: section)
        }
        // The list's own page (its note, its completed tasks in full) shows over it until the route changes.
        s.pageWanted = { [weak self, weak s] in
            guard let self, let s else { return }
            self.peek = s.route
            self.showToday()
        }
    }

    /// The surface of the list at `route`, made on first use; the least recent beyond `keptLists` go.
    private func listFor(_ route: String) -> ListSurface {
        if let at = lists.firstIndex(where: { $0.route == route }) {
            let kept = lists.remove(at: at)
            lists.append(kept)
            return kept.surface
        }
        let s = ListSurface(route: route)
        wire(s)
        lists.append((route, s))
        while lists.count > Self.keptLists, let at = lists.firstIndex(where: { $0.surface !== layer.current }) {
            lists.remove(at: at).surface.stop()
        }
        return s
    }

    private func observeLifecycle() {
        let center = NotificationCenter.default
        observers = [
            center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.paused() }
            },
            center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.stopped() }
            },
            center.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.forgetPictures() }
            },
        ]
    }

    private static func read<T: Decodable>(_ d: ContractRaw?, _ type: T.Type) -> T? {
        guard let d else { return nil }
        return try? d.decode(type)
    }

    // MARK: - Hosted or not

    /// A new document in the web view: it knows none of the screens; `ready` sends `frame` again.
    func pageChanged() {
        settle()
        stack.clear()
        loaded = false
        lastFrame = nil
    }

    /// Whether the web view shows the server's own pages (not a sign-in page of another origin).
    func serverPage(_ on: Bool) {
        guard onServerPage != on else { return }
        onServerPage = on
        update()
    }

    /// The current window width in points, preferring the frame's laid-out bounds over its window.
    private var currentWidth: CGFloat {
        view.bounds.width > 0 ? view.bounds.width : (view.window?.bounds.width ?? 0)
    }

    /// The view resized (folding/unfolding on iPhone Duo, rotation, or initial layout): drop stale
    /// snapshots, cancel in-flight transitions, and re-evaluate whether the phone frame applies.
    private func sizeChanged(from previous: CGSize, to current: CGSize) {
        let resized = previous.width > 0 && previous.height > 0
        if resized {
            // Dismiss any cold-start JPEG before settling so it neither stretches nor blocks settle().
            endColdStart(animated: false)
            settle()
            forgetPictures()
        }
        if !resized && current.width > 0 && pendingColdStart {
            pendingColdStart = false
            if !loaded && !hosted && stack.count == 0 {
                _ = coldStart()
                return
            }
        }
        let canFrame = NavStack<UIImage>.framed(setting: settings.nativeScreens, widthPt: current.width, onServerPage: onServerPage)
        if !canFrame { coldList = nil }
        if resized {
            if loaded || hosted { update() }
        } else if (hosted && !canFrame) || loaded {
            update()
        }
    }

    /// The setting, width or page changed: work out the frame again, and tell the page.
    func update(force: Bool = false) {
        let now = NavStack<UIImage>.framed(setting: settings.nativeScreens, widthPt: currentWidth, onServerPage: onServerPage)
        let changed = now != hosted
        hosted = now
        if !now {
            endColdStart(animated: false)
            settle()
        }
        // Hosted now: a picture of the screen as it is, for the cold start and the first push.
        if changed && now {
            _ = later(Double(Tokens.Duration.emphasis) / 1000) { [weak self] in self?.captureSoon() }
        }
        follow(now)
        if now { quickAdd.warm() } else { quickAdd.close() }
        showChrome()
        showToday()
        sendFrame(force: changed || force)
    }

    /// The `frame` event, when it says something new (or `force`): the room is the bar and the home indicator's area.
    private func sendFrame(force: Bool) {
        guard channel.connected else { return }
        let frame = ShellFrame(setting: settings.nativeScreens, hosted: hosted, insetBottom: hosted ? Int(view.room.rounded(.up)) : 0)
        guard force || frame != lastFrame, let data = try? ContractRaw(encoding: frame) else { return }
        lastFrame = frame
        channel.event("frame", data: data)
    }

    /// The counts for the bar, subscribed while the frame is hosted.
    private func follow(_ on: Bool) {
        if on && countsSub == nil {
            countsSub = channel.subscribe("counts") { [weak self] d in
                guard let self, let c = try? d.decode(ShellCounts.self) else { return }
                self.counts = c
                if c.encrypted == true { self.cold.forget() }
                // An encrypted account's line is not kept beyond the open sheet (D4).
                self.quickAdd.keepDraft = c.encrypted != true
                self.ui.inbox = c.inbox
                self.ui.today = c.today
                self.ui.tabs = c.tabs ?? FrameUi.defaultTabs
            }
        } else if !on, let id = countsSub {
            channel.unsubscribe(id)
            countsSub = nil
            counts = nil
        }
    }

    private func showChrome() {
        ui.shown = hosted && chrome.shown && !quickAdd.shown
        ui.minimised = chrome.minimised
        ui.add = chrome.add
        host?.view.isHidden = !ui.shown
    }

    // MARK: - Cold start

    /// A launch (D6): the last list's picture over the page, the bar with its counts, until the
    /// page has drawn with its tasks. Returns whether it drew.
    @discardableResult
    func coldStart() -> Bool {
        let width = currentWidth
        if width <= 0 {
            // `ShellView.onAppear` can run before the first layout pass or window attachment;
            // re-evaluate once `FrameHostView` has its real width so compact launches still draw
            // while unfolded launches (>= 600 pt) stay suppressed.
            if settings.nativeScreens && !loaded && stack.count == 0 { pendingColdStart = true }
            return false
        }
        pendingColdStart = false
        guard NavStack<UIImage>.framed(setting: settings.nativeScreens, widthPt: width, onServerPage: true),
              let kept = cold.load(server: server, today: ColdStart.day()) else { return false }
        let (picture, last) = kept
        coldRoute = cold.route
        hosted = true
        chrome = ShellChrome(shown: true, minimised: false, add: true)
        if let last {
            ui.inbox = last.inbox
            ui.today = last.today
            ui.tabs = last.tabs ?? FrameUi.defaultTabs
        }
        // The native list itself, from its kept view: it takes touches at once, and its intents
        // wait in the channel for the page (native-today-ios D4); a list's view is kept with its route.
        if let data = cold.loadView(server: server), let raw = try? JSONDecoder().decode(ContractRaw.self, from: data),
           let s = Self.coldSurface(raw, route: coldRoute, list: listFor, today: today) {
            s.restore(raw)
            if s.view != nil {
                coldList = s
                showChrome()
                showToday()
                return true
            }
        }
        view.over.image = picture
        view.over.transform = .identity
        view.over.alpha = 1
        // Nothing under it takes a touch before the page is there.
        view.over.isUserInteractionEnabled = true
        view.over.isHidden = false
        coldShown = true
        coldDue = later(Self.coldMax) { [weak self] in self?.endColdStart() }
        showChrome()
        return true
    }

    /// The page drew (or failed): the picture fades into it, or clears immediately on a resize.
    func endColdStart(animated: Bool = true) {
        guard coldShown else { return }
        coldShown = false
        coldDue?.cancel()
        coldDue = nil
        view.over.isUserInteractionEnabled = false
        guard animated else {
            view.over.layer.removeAllAnimations()
            view.over.isHidden = true
            view.over.image = nil
            view.over.alpha = 1
            return
        }
        UIView.animate(withDuration: Double(Tokens.Duration.ui) / 1000, animations: { self.view.over.alpha = 0 }) { [weak self] _ in
            guard let self, !self.coldShown, !self.dragging, self.animator == nil else { return }
            self.view.over.isHidden = true
            self.view.over.image = nil
            self.view.over.alpha = 1
        }
    }

    /// The app is leaving the screen: a fresh picture of it, which `stopped` keeps.
    func paused() { capture(force: true) }

    /// The app is in the background: the list on screen is kept for the next launch, if it may be (D6).
    func stopped() {
        if !hosted {
            // After a session on an unfolded display (or with Native screens off), any cold-start
            // snapshot kept from an earlier folded session is stale.
            if loaded { cold.forget() }
            return
        }
        guard let top = stack.top, let picture = top.picture, ColdStart.mayKeep(hosted: hosted, depth: top.depth, counts: counts),
              let counts else { return }
        // A screen a launch does not open would show for a moment and give way to another: no picture, and none older.
        if topLaunch == false { return cold.forget() }
        let day = FrameUi.tabOf(top.route) == .today ? ColdStart.day() : nil
        cold.keep(picture, server: server, counts: counts, route: top.route, day: day)
        keepToday()
    }

    /// The native list's view, kept with the picture while it is the screen shown; else none (D4).
    private func keepToday() {
        guard let top = stack.top else { return cold.keepView(nil) }
        let shown = listShown && topLaunch != false && ColdStart.mayKeep(hosted: hosted, depth: top.depth, counts: counts)
        cold.keepView(shown ? layer.current?.view.flatMap { try? JSONEncoder().encode($0) } : nil)
    }

    /// The surface a kept view is drawn by: Today's for the `today` view, the kept route's for a list's.
    private static func coldSurface(_ raw: ContractRaw, route: String?, list: (String) -> ListSurface, today: ListSurface) -> ListSurface? {
        guard case .object(let o) = raw, case .string(let name)? = o["view"] else { return nil }
        if name == ListSurface.viewName { return today }
        guard name == ListSurface.listName, let route else { return nil }
        return list(route)
    }

    // MARK: - The native lists

    /// The native list for the screen on top: Today on Today, a list's own for a route the page
    /// says is a list (native-lists-ios D1), none on a page or under the list's own page.
    private var wantedList: ListSurface? {
        if let coldList { return coldList }
        guard hosted, onServerPage, let top = stack.top, top.depth == 0, peek != top.route else { return nil }
        if FrameUi.tabOf(top.route) == .today { return today }
        return topList ? listFor(top.route) : nil
    }

    /// A native list stands in for the web list while the frame is hosted, the page is on the
    /// list with nothing above it, and the web app sends its view (not locked, drawn natively).
    /// It steps aside while the page covers its list (a sheet, a dialog, selection), which it then
    /// shows. The web view under it is hidden from VoiceOver meanwhile (D3). Only the list shown
    /// follows its view; the others keep their last one for a return.
    func showToday() {
        let wanted = wantedList
        if wanted !== today { today.stop() }
        for kept in lists where kept.surface !== wanted { kept.surface.stop() }
        wanted?.start()
        if let wanted, layer.current !== wanted { layer.current = wanted }
        let waiting = wanted?.waiting == true
        let shown = wanted.map { ($0.drawable || waiting) && !covered } ?? false
        // Still waiting for its first view: the page shows if none comes in time.
        listWaitDue?.cancel()
        listWaitDue = nil
        if waiting {
            listWaitDue = later(ListSurface.wait) { [weak self] in self?.showToday() }
        }
        view.list?.isHidden = !shown
        webView.accessibilityElementsHidden = shown
    }

    /// `memory-low`, a lock, a sign-out: the pictures go, the screens stay.
    func forgetPictures() {
        stack.forgetPictures()
        if !dragging && animator == nil {
            view.under.image = nil
            if !coldShown { view.over.image = nil }
        }
    }

    // MARK: - The bar's taps

    /// A tap or a hold on a tab: the web app's own tab does what it does (`tab`).
    func tab(_ t: ShellTab, hold: Bool) {
        capture(force: true)
        guard channel.connected, let args = try? ContractRaw(encoding: ShellTabPress(tab: t, hold: hold ? true : nil)) else { return }
        channel.intent("tab", args: args) { _ in }
    }

    /// The add button: the native sheet over the screen where it adds a task, else the web app's own (D4).
    func add() {
        guard chrome.addTask == true, channel.connected else { return intent("open-quick-add") }
        quickAdd.open(route: stack.top?.route ?? "/")
    }

    /// The Inbox hold: to the Inbox, with the native sheet over it, on a web app that has the sheet's view (D4).
    func hold(_ t: ShellTab) {
        guard t == .inbox, chrome.addTask != nil, channel.connected else { return tab(t, hold: true) }
        tab(t, hold: false)
        quickAdd.open(route: "/")
    }

    private func intent(_ name: String) {
        capture(force: true)
        guard channel.connected else { return }
        channel.intent(name) { _ in }
    }

    // MARK: - Moving between screens

    private func navigated(_ n: ShellNavigated) {
        pendingColdStart = false
        let leaving = stack.top?.picture
        let depth = n.depth ?? 0
        let move = stack.navigated(n.route, depth: depth, step: n.step)
        // The launch opened another screen than the one pictured: the next launch will not show it.
        if let coldRoute, depth == 0, n.route != coldRoute { cold.forget() }
        // The page is on another screen than the launch's picture: the picture would show the wrong one.
        if coldShown && n.route != (coldRoute ?? stack.top?.route) { endColdStart() }
        coldRoute = nil
        topLaunch = n.launch
        ui.current = FrameUi.tabOf(n.route)
        coldList = nil
        topList = n.list == true
        if peek != n.route { peek = nil }
        showToday()
        if n.painted == true {
            // The page has drawn in the web app; WebKit shows it a frame or two later (D3).
            afterWebDraw { [weak self] in
                guard let self else { return }
                if self.loaded { self.endColdStart() }
                // What the page looks like now, for the screen above it to slide over later.
                if !self.reveal(then: { [weak self] in self?.captureSoon() }) { self.captureSoon() }
            }
            return
        }
        if !hosted || dragging || reduceMotion() {
            if coverDue != nil { settle() }
            return
        }
        switch move {
        case .push: if let leaving { push(leaving) }
        case .pop: if let leaving { pop(leaving) }
        case .none: break
        }
    }

    /// Runs `block` once WebKit has put what the page drew on the screen: two display frames (D3),
    /// or after `webDrawMax` if the display link does not fire.
    private func afterWebDraw(_ block: @escaping () -> Void) {
        var done = false
        let once = {
            guard !done else { return }
            done = true
            block()
        }
        _ = later(Self.webDrawMax) { once() }
        DisplayFrames.after(2) { once() }
    }

    /// The new page slides in from the end over the old one, once it is drawn, or after `revealWait`.
    private func push(_ leaving: UIImage) {
        settle()
        view.under.image = leaving
        view.under.transform = .identity
        view.under.alpha = 1
        view.under.isHidden = false
        webView.transform = CGAffineTransform(translationX: width, y: 0)
        revealDue = later(Self.revealWait) { [weak self] in self?.reveal() }
    }

    /// The pushed page slides in; `then` once it is in place. False when no push waits.
    @discardableResult
    private func reveal(then: @escaping () -> Void = {}) -> Bool {
        guard let due = revealDue else { return false }
        revealDue = nil
        due.cancel()
        let w = width
        animate(Tokens.Duration.emphasis, from: webView.transform.tx / w, to: 0, step: { [weak self] f in
            guard let self else { return }
            self.webView.transform = CGAffineTransform(translationX: f * w, y: 0)
            self.view.under.transform = CGAffineTransform(translationX: -(1 - f) * w * Self.parallax, y: 0)
            self.view.under.alpha = 1 - (1 - f) * Self.dim
        }) { [weak self] in
            self?.settle()
            then()
        }
        return true
    }

    /// The leaving page, as a picture, slides off to the end over the page below.
    private func pop(_ leaving: UIImage) {
        settle()
        view.over.image = leaving
        view.over.transform = .identity
        showOver()
        let w = width
        animate(Tokens.Duration.emphasis, from: 0, to: 1, step: { [weak self] f in
            self?.view.over.transform = CGAffineTransform(translationX: f * w, y: 0)
        }) { [weak self] in self?.settle() }
    }

    // MARK: - Back: the left-edge swipe

    /// Whether Back now goes to a screen of the frame.
    var canGoBack: Bool { hosted && stack.below != nil }

    func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
        hosted && !coldShown && !quickAdd.shown
    }

    @objc private func edgePan(_ g: UIScreenEdgePanGestureRecognizer) {
        let dx = g.translation(in: view).x
        switch g.state {
        case .began:
            edgeStarted()
        case .changed:
            if edgeBack { backProgress(dx / width) }
        case .ended:
            guard edgeBack else { return }
            edgeBack = false
            let far = dx / width > Self.commitFraction || g.velocity(in: view).x > Self.flick
            if far { back() } else { backCancelled() }
        case .cancelled, .failed:
            if edgeBack { backCancelled() }
            edgeBack = false
        default:
            break
        }
    }

    /// The left-edge swipe starts: an interactive Back on a pushed screen, the menu at a tab's root.
    func edgeStarted() {
        edgeBack = false
        guard canGoBack else {
            // At a tab's root the edge opens the menu, which is the page's.
            return intent("open-drawer")
        }
        backStarted()
        edgeBack = dragging
        // No picture to drag (none taken yet, Reduce Motion): Back at once.
        if !dragging { back() }
    }

    /// A Back gesture starts: the page shows as its picture over the picture of the screen below.
    func backStarted() {
        guard canGoBack, !reduceMotion(), let current = stack.top?.picture else { return }
        settle()
        dragging = true
        view.over.image = current
        view.over.transform = .identity
        showOver()
        view.under.image = stack.below?.picture
        view.under.transform = CGAffineTransform(translationX: -width * Self.parallax, y: 0)
        view.under.alpha = 1 - Self.dim
        view.under.isHidden = false
        webView.isHidden = true
    }

    /// How far the Back gesture went, 0 to 1.
    func backProgress(_ fraction: CGFloat) {
        guard dragging else { return }
        let f = min(max(fraction, 0), 1)
        let w = width
        view.over.transform = CGAffineTransform(translationX: f * w, y: 0)
        view.under.transform = CGAffineTransform(translationX: -(1 - f) * w * Self.parallax, y: 0)
        view.under.alpha = 1 - (1 - f) * Self.dim
    }

    /// The gesture let go short: everything returns.
    func backCancelled() {
        guard dragging else { return }
        animate(Tokens.Duration.ui, from: view.over.transform.tx / width, to: 0, step: { [weak self] in self?.backProgress($0) }) { [weak self] in
            self?.dragging = false
            self?.settle()
        }
    }

    /// Back: the page leaves (from where the gesture left it), and the web app goes back.
    func back() {
        guard dragging else {
            // The web app goes back at once: its picture covers it until `navigated` slides it off.
            cover()
            goBack()
            return
        }
        animate(Tokens.Duration.ui, from: view.over.transform.tx / width, to: 1, step: { [weak self] in self?.backProgress($0) }) { [weak self] in
            guard let self else { return }
            self.dragging = false
            // The page below shows as its picture until the web app reports it drawn.
            self.revealDue = self.later(Self.revealWait) { [weak self] in self?.settle() }
            self.view.over.isHidden = true
        }
        goBack()
    }

    /// The page's picture over the page while Back reaches the web app; gone after a moment if no `navigated` comes.
    private func cover() {
        guard hosted, !reduceMotion(), stack.below != nil, let picture = stack.top?.picture else { return }
        settle()
        view.over.image = picture
        view.over.transform = .identity
        showOver()
        coverDue = later(Self.coverWait) { [weak self] in
            self?.coverDue = nil
            self?.settle()
        }
    }

    /// The web app goes back; before its channel is up, the web view does.
    private func goBack() {
        if channel.connected { channel.intent("back") { _ in } } else { webView.goBack() }
    }

    // MARK: - Pictures and animation

    /// A picture of the page as soon as nothing moves on it.
    private func captureSoon(tries: Int = 10) {
        if animator != nil || revealDue != nil || dragging {
            if tries > 0 {
                _ = later(Self.captureRetry) { [weak self] in self?.captureSoon(tries: tries - 1) }
            }
            return
        }
        capture(force: true)
    }

    /// Keeps a picture of the page as it is now (D2), at half the screen's scale, for the screens
    /// that slide over it; at most every 300 ms unless `force`.
    private func capture(force: Bool) {
        guard hosted, !dragging, animator == nil, revealDue == nil, !coldShown else { return }
        let now = CACurrentMediaTime()
        if !force && now - lastCapture < Self.captureEvery { return }
        lastCapture = now
        guard let route = stack.top?.route, webView.bounds.width > 0 else { return }
        // The native Today is what shows: its picture is the layer's, drawn at half the scale.
        if let list = view.list, !list.isHidden {
            let format = UIGraphicsImageRendererFormat()
            let scale = list.traitCollection.displayScale
            format.scale = max(scale > 0 ? scale : 2, 1) / 2
            let image = UIGraphicsImageRenderer(bounds: list.bounds, format: format).image { _ in
                _ = list.drawHierarchy(in: list.bounds, afterScreenUpdates: false)
            }
            stack.keep(image)
            return
        }
        let config = WKSnapshotConfiguration()
        config.snapshotWidth = NSNumber(value: Double(webView.bounds.width / 2))
        webView.takeSnapshot(with: config) { [weak self] image, _ in
            // A picture taken while the page moved on belongs to no screen.
            guard let self, let image, self.stack.top?.route == route else { return }
            self.stack.keep(image)
        }
    }

    /// The picture over the page shows at full strength (a cold start's fade may have left it clear).
    private func showOver() {
        view.over.layer.removeAllAnimations()
        view.over.alpha = 1
        view.over.isHidden = false
    }

    /// Everything back in place: the page shown, the pictures hidden.
    private func settle() {
        if coldShown { return }
        if dragging || edgeBack {
            dragging = false
            edgeBack = false
            if let edge = edgeGesture, edge.state == .began || edge.state == .changed {
                edge.isEnabled = false
                edge.isEnabled = true
            }
        }
        if let animator {
            self.animator = nil
            animator.stopAnimation(true)
        }
        revealDue?.cancel()
        revealDue = nil
        coverDue?.cancel()
        coverDue = nil
        webView.transform = .identity
        webView.isHidden = false
        for layer in [view.under, view.over] {
            layer.layer.removeAllAnimations()
            layer.transform = .identity
            layer.alpha = 1
            layer.isHidden = true
            layer.image = nil
        }
    }

    /// Moves `step` from `from` to `to` with the calm ease over `ms`; `done` unless it was stopped.
    private func animate(_ ms: Int, from: CGFloat, to: CGFloat, step: @escaping (CGFloat) -> Void, done: @escaping () -> Void) {
        if let old = animator {
            animator = nil
            old.stopAnimation(true)
        }
        step(from)
        let ease = Tokens.Ease.calm
        let a = UIViewPropertyAnimator(duration: Double(ms) / 1000,
                                       controlPoint1: CGPoint(x: ease.x1, y: ease.y1),
                                       controlPoint2: CGPoint(x: ease.x2, y: ease.y2)) { step(to) }
        a.addCompletion { [weak self, weak a] position in
            guard let self, let a, self.animator === a else { return }
            self.animator = nil
            if position == .end { done() }
        }
        animator = a
        a.startAnimation()
    }

    private var width: CGFloat { max(view.bounds.width, 1) }

    /// Runs `block` on the main actor after `seconds`, unless the task is cancelled first.
    @discardableResult
    private func later(_ seconds: TimeInterval, _ block: @escaping @MainActor () -> Void) -> Task<Void, Never> {
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
            guard !Task.isCancelled else { return }
            block()
        }
    }
}

/// Runs a block after a number of display frames (D3).
@MainActor
private final class DisplayFrames: NSObject {
    private var left: Int
    private let block: () -> Void
    private var link: CADisplayLink?

    private init(_ frames: Int, _ block: @escaping () -> Void) {
        left = frames
        self.block = block
    }

    static func after(_ frames: Int, _ block: @escaping () -> Void) {
        let counter = DisplayFrames(frames, block)
        let link = CADisplayLink(target: counter, selector: #selector(tick))
        counter.link = link
        // The link holds its target until it is invalidated.
        link.add(to: .main, forMode: .common)
    }

    @objc private func tick() {
        left -= 1
        guard left <= 0 else { return }
        link?.invalidate()
        link = nil
        block()
    }
}

/// The list the frame's layer draws (native-lists-ios D1).
@MainActor
final class ListLayer: ObservableObject {
    @Published var current: ListSurface?
}

/// The layer's content: the current list's screen, keyed by its surface, so each list keeps its own scroll.
struct ListLayerView: View {
    @ObservedObject var layer: ListLayer
    @ObservedObject var ui: FrameUi

    var body: some View {
        if let s = layer.current {
            ListScreen(surface: s, bottom: ui.verticalEdge == .none ? FrameBar.room : 0).id(ObjectIdentifier(s))
        }
    }
}
