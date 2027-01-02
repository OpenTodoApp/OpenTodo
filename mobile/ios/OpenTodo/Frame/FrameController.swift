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
    /// The tablet's native sidebar (native-tablet-ios D1): a drawer from the rail's menu (calm-mobile).
    var sidebar: UIView? {
        didSet {
            oldValue?.removeFromSuperview()
            if let sidebar { addSubview(sidebar) }
            setNeedsLayout()
        }
    }
    /// The tablet's rail (calm-mobile "Tablet bar and panel"), floating on the leading edge.
    var rail: UIView? {
        didSet {
            oldValue?.removeFromSuperview()
            if let rail { addSubview(rail) }
            setNeedsLayout()
        }
    }
    /// The tablet layout (calm-mobile): the room the rail keeps, and the width of the panel that
    /// floats over the list's trailing side while a task shows (nil: no panel). Nil: the phone layout.
    var tablet: (rail: CGFloat, panel: CGFloat?)? {
        didSet { setNeedsLayout() }
    }
    /// The sidebar is open as a drawer over the page. Only a change lays out again: `layoutSubviews`
    /// asks the frame to update, and an update that sets the same value must not ask for another
    /// layout (a layout loop froze the iPad while it waited for the sidebar's view).
    var drawerOpen = false {
        didSet { if drawerOpen != oldValue { setNeedsLayout() } }
    }
    /// On a phone, the web app's drawer over the native list (#3642): the page, see-through but for
    /// the drawer and its scrim, is drawn over the list instead of under it.
    var pageOverList = false {
        didSet { if pageOverList != oldValue { setNeedsLayout() } }
    }
    enum PhoneLayer: Equatable { case under, page, list, over }
    /// The phone's layers, back to front: the list over the page, or under it while the drawer is open.
    static func phoneOrder(pageOverList: Bool) -> [PhoneLayer] {
        pageOverList ? [.under, .list, .page, .over] : [.under, .page, .list, .over]
    }
    /// A tap outside the drawer or the panel; it dims nothing, as on the web.
    let scrim = UIControl()
    var onScrim: () -> Void = {}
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
    /// A key no native view took: true when the frame passed it on (native-tablet-ios D4).
    var onPress: (UIPress) -> Bool = { _ in false }

    override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        let rest = presses.filter { !onPress($0) }
        if !rest.isEmpty { super.pressesBegan(rest, with: event) }
    }

    init(page: UIView) {
        self.page = page
        super.init(frame: .zero)
        backgroundColor = .clear
        addSubview(under)
        addSubview(page)
        addSubview(over)
        addSubview(scrim)
        under.isHidden = true
        over.isHidden = true
        scrim.isHidden = true
        scrim.isAccessibilityElement = false
        scrim.addAction(UIAction { [weak self] _ in self?.onScrim() }, for: .touchUpInside)
    }

    required init?(coder: NSCoder) { nil }

    /// The room the tab bar keeps at the bottom: the bar and the home indicator's area.
    var room: CGFloat { FrameBar.room + (window?.safeAreaInsets.bottom ?? safeAreaInsets.bottom) }

    /// Where the bar or the rail is drawn now (duo-side-bar), worked out at each layout.
    private(set) var side: FrameSide = .bottom
    /// The room the rail or a side bar keeps over the native list: the list is drawn under them,
    /// edge to edge, so its glow reaches the window's edge, and its rows keep clear of them.
    private(set) var listInsets = UIEdgeInsets.zero
    /// The room the tablet's rail keeps over a web page drawn under it, edge to edge as the list
    /// (left and right; the `frame` event tells the page, which lays out beside it).
    private(set) var pageInsets = UIEdgeInsets.zero
    /// Where the page and its pictures are drawn: the window less a side bar's strip or a rail (#4197).
    private(set) var pageFrame = CGRect.zero

    /// The tests' stand-in for the system's edge (no simulator below iOS 27.1 names one).
    var edgeOverride: FrameSystemEdge?

    /// The edge the system keeps for bars, from iOS 27.1 (an iPhone Duo); none before.
    var systemEdge: FrameSystemEdge {
        if let edgeOverride { return edgeOverride }
        if #available(iOS 27.1, *) {
            switch traitCollection.verticalBarEdge {
            case .leading: return .leading
            case .trailing: return .trailing
            default: return .none
            }
        }
        return .none
    }

    override func traitCollectionDidChange(_ previous: UITraitCollection?) {
        super.traitCollectionDidChange(previous)
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        side = FrameSide.of(edge: systemEdge, rtl: effectiveUserInterfaceLayoutDirection == .rightToLeft, tablet: tablet != nil,
                            phone: traitCollection.userInterfaceIdiom == .phone, portrait: bounds.height > bounds.width)
        // Bounds and centre, not frames: the layers move by their transforms.
        let railRoom = tablet?.rail ?? 0
        // The phone's bar on the side stands in the system's own strip there, under the status bar's
        // items (duo-side-bar, duo-bar-in-system-strip): the safe area on that side, never beside it.
        // It is widened to the bar's own strip only where the safe area is narrower than the bar.
        let sideSafe = side == .left ? safeAreaInsets.left : side == .right ? safeAreaInsets.right : 0
        let strip = tablet == nil && side.vertical ? max(FrameBar.strip, sideSafe) : 0
        // The tablet's rail along the bottom keeps a band as tall as the left rail is wide.
        let band = tablet != nil && side == .bottom ? FrameRail.width + 12 + max(12, safeAreaInsets.bottom) : 0
        let lead = side == .left ? railRoom + strip : 0
        let trail = side == .right ? railRoom + strip : 0
        let content = CGRect(x: lead, y: 0, width: max(bounds.width - lead - trail, 0), height: max(bounds.height - band, 0))
        // On a tablet a page is drawn under the rail too, to the window's edge, and keeps clear of it
        // itself, as the web app does beside its own rail (#3622).
        let underRail = tablet != nil && railRoom > 0 && side.vertical
        let pageContent = underRail ? CGRect(x: 0, y: 0, width: bounds.width, height: content.height) : content
        // A task shows in a panel that floats 12 pt in from the trailing side, the top and the bottom,
        // beside the rail when the rail is on the right.
        let inset = FrameRail.panelInset
        let pageRect = tablet?.panel.map { w in
            let top = max(inset, safeAreaInsets.top), bottom = band > 0 ? band : max(inset, safeAreaInsets.bottom)
            let right = side == .right ? railRoom : max(inset, safeAreaInsets.right)
            return CGRect(x: bounds.width - right - w, y: top, width: w, height: max(bounds.height - top - bottom, 0))
        } ?? pageContent
        let panel = tablet?.panel != nil
        pageInsets = underRail && !panel ? UIEdgeInsets(top: 0, left: lead, bottom: 0, right: trail) : .zero
        func place(_ v: UIView, _ r: CGRect) {
            v.bounds = CGRect(origin: .zero, size: r.size)
            v.center = CGPoint(x: r.midX, y: r.midY)
        }
        pageFrame = pageRect
        for v in [under, page, over] {
            place(v, pageRect)
            v.layer.cornerRadius = panel ? CGFloat(Tokens.Radius.surface) : 0
            v.layer.cornerCurve = .continuous
            v.clipsToBounds = panel
        }
        // The list is drawn to the window's edges and keeps clear of the safe area itself: over it the
        // side bar keeps only what its strip takes beyond the safe area, never the safe area a second
        // time (the outer display's status bar is on the side, and its rows were squeezed).
        let barRoom = strip > 0 ? strip - sideSafe : 0
        listInsets = UIEdgeInsets(top: 0, left: side == .left ? railRoom + barRoom : 0, bottom: band,
                                  right: side == .right ? railRoom + barRoom : 0)
        if let list { place(list, bounds) }
        if let sheet { place(sheet, bounds) }
        scrim.isHidden = tablet == nil || !(drawerOpen || panel)
        place(scrim, bounds)
        if let sidebar {
            sidebar.isHidden = tablet == nil || !drawerOpen
            place(sidebar, CGRect(x: 0, y: 0, width: CGFloat(TabletLayout.sidebar) + safeAreaInsets.left, height: bounds.height))
        }
        if let railView = rail {
            railView.isHidden = tablet == nil
            switch side {
            case .bottom:
                let size = railView.sizeThatFits(CGSize(width: bounds.width, height: FrameRail.width))
                place(railView, CGRect(x: (bounds.width - size.width) / 2, y: bounds.height - max(12, safeAreaInsets.bottom) - FrameRail.width,
                                       width: size.width, height: FrameRail.width))
            case .left, .right:
                let size = railView.sizeThatFits(CGSize(width: FrameRail.width, height: bounds.height))
                let x = side == .left ? max(12, safeAreaInsets.left) : bounds.width - max(12, safeAreaInsets.right) - FrameRail.width
                place(railView, CGRect(x: x, y: (bounds.height - size.height) / 2, width: FrameRail.width, height: size.height))
            }
        }
        if let bar {
            switch side {
            case .bottom:
                let height = room
                bar.frame = CGRect(x: 0, y: bounds.height - height, width: bounds.width, height: height)
            case .left:
                bar.frame = CGRect(x: 0, y: 0, width: strip, height: bounds.height)
            case .right:
                bar.frame = CGRect(x: bounds.width - strip, y: 0, width: strip, height: bounds.height)
            }
        }
        // Front to back by the order touches reach them: on a phone the list over the page; on a
        // tablet the panel over the scrim over the list, then the rail, then the drawer (with the
        // scrim over the rest while it is open); the bar and the quick-add sheet over everything.
        let layers: [PhoneLayer: UIView?] = [.under: under, .page: page, .list: list, .over: over]
        let order: [UIView?] = tablet == nil
            ? Self.phoneOrder(pageOverList: pageOverList).map { layers[$0] ?? nil }
            : panel && !drawerOpen ? [list, scrim, under, page, over, rail] : drawerOpen ? [under, page, list, over, rail, scrim, sidebar] : [under, page, list, over, rail]
        for v in order { if let v { bringSubviewToFront(v) } }
        if let bar { bringSubviewToFront(bar) }
        if let sheet { bringSubviewToFront(sheet) }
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
    /// The frame is offered with iOS 17 or later (D1): on an iPhone, and on an iPad, where a window
    /// 600 pt or wider shows the tablet layout and a narrower one the iPhone's (native-tablet-ios D1).
    static var available: Bool {
        guard #available(iOS 17, *) else { return false }
        let idiom = UIDevice.current.userInterfaceIdiom
        return idiom == .phone || idiom == .pad
    }

    static let pictures = 8
    /// How long a push waits for the new page's paint before it slides in anyway (D3).
    static let revealWait: TimeInterval = 0.4
    /// How long Back's cover waits for the web app's `navigated`.
    static let coverWait: TimeInterval = 0.6
    /// How long the screen below, as its picture, waits after a swipe for its page to be drawn (#4197);
    /// the tests lengthen it.
    static var backWait: TimeInterval = 1.5
    /// The cold start's picture goes after this, whatever the page says.
    static let coldMax: TimeInterval = 6
    /// How long the frame waits for the web view to have drawn.
    static let webDrawMax: TimeInterval = 1
    static let captureEvery: TimeInterval = 0.3
    /// A tap older than this when the page is back is dropped: a late jump would surprise.
    static let tapWait: TimeInterval = 10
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
    /// A native list covers the page, so VoiceOver skips the page.
    private var listCoversPage = false
    private var sheetHost: UIHostingController<AnyView>?
    /// The native quick-add sheet (native-quick-add-ios).
    let quickAdd: QuickAddSurface
    /// The quick sheet of a task over a native list on a phone (native-task-sheet).
    let taskSheet = TaskSheetSurface()
    let search = SearchSurface()
    /// The native task page behind the quick sheet's Open details (native-task-page).
    let taskPage = TaskPageSurface()
    /// The tablet's sidebar (native-tablet-ios D2).
    let sidebar = SidebarSurface()
    private let tabletUi = TabletUi()
    private var sidebarHost: UIHostingController<AnyView>?
    private var railHost: UIHostingController<AnyView>?
    /// The frame draws the tablet layout now: sidebar, content and, from 900 pt, the detail pane.
    private(set) var tablet = false
    /// The tablet layout has its detail pane (900 pt or wider).
    private(set) var detail = false
    /// The last list the page was on at depth 0, natively drawn: the list beside a task in the pane.
    private var paneList: String?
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
    /// The only thing over the page is the phone's drawer (#3642): the list stays, under the page.
    private var coveredByDrawer = false
    /// The web view's own colours while the page is see-through over the list.
    private var pageColors: (UIColor?, UIColor?, UIColor?)?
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
    /// The page has drawn the screen under the launch's picture, still waiting for its tasks: a tap lifts the picture.
    private var coldPainted = false
    private var coldDue: Task<Void, Never>?
    /// The route the launch's picture shows, until the page's first screen says where it opened.
    private var coldRoute: String?
    /// Whether a launch opens the screen on top, as the web app last said; nil when it did not say.
    private var topLaunch: Bool?
    /// The page is new and its chrome, which answers the bar's taps, is not up yet.
    private var chromeDue = false
    /// The last tap on the bar while there was no page to take it, for the page's chrome.
    private var waitingTap: (name: String, args: ContractRaw?, at: CFTimeInterval)?
    /// The tap a page without its chrome turned down, sent again once (#4198).
    private var retried: CFTimeInterval?
    private var lastCapture: CFTimeInterval = 0
    private var animator: UIViewPropertyAnimator?
    /// A push waiting for its page to be drawn.
    private var revealDue: Task<Void, Never>?
    /// Back's cover, waiting for `navigated`.
    private var coverDue: Task<Void, Never>?
    /// A Back in progress (the edge swipe): the page is hidden under its picture.
    private(set) var dragging = false
    private var edgeBack = false
    /// A swipe went back: the page below shows as its picture until the web app has drawn it (#4197).
    private(set) var backing = false
    private var backPainted = false
    private var backDue: Task<Void, Never>?
    /// The native list went under its picture for a swipe; it shows again when the swipe ends (#4197).
    private var listHeld = false
    /// When a place of the bar was last pressed (not held): its screen starts the history over (#4197).
    private var barPressedAt: CFTimeInterval?
    /// The size of the pictures' frame: they are taken at it, and dropped when it changes (#4197).
    private var pictureSize = CGSize.zero
    private var observers: [NSObjectProtocol] = []

    /// The frame draws the chrome now.
    private(set) var hosted = false
    /// How long a loaded page may stay silent on the channel before the frame steps aside.
    static let channelWait: TimeInterval = 10
    /// The page loaded and never spoke on the channel: the frame steps aside, and the web app's own
    /// bar, Back and screens serve alone, until the page speaks (a signed-out page, or a page the
    /// bridge does not reach). Without this the frame's Back went through the web view under the
    /// web app's own bar, and screens jumped.
    private(set) var pageSilent = false
    private var silentDue: Task<Void, Never>?
    /// The cold start's picture is still over the page (for the tests).
    var coldShowing: Bool { coldShown }
    /// The screens the frame holds, top last (for the tests).
    var screens: Int { stack.count }
    /// Keeps `picture` as the top screen's, as a capture would (for the tests).
    func keepPicture(_ picture: UIImage) { stack.keep(picture) }
    /// The native Today is on screen.
    var listShown: Bool { !(view.list?.isHidden ?? true) }
    /// The native list on screen, by its route ("today" for Today), if any (for the tests).
    var shownList: String? { listShown ? layer.current.map { $0.route ?? "today" } : nil }
    /// The native list the layer draws now, shown or not (for the tests).
    var currentList: ListSurface? { layer.current }

    /// A task's route: in the detail pane from 900 pt (D3).
    static let taskRoute = "/task/"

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
        layer.onSearch = { [weak self] in self?.tab(.search, hold: false) }
        view.onTouchDown = { [weak self] in self?.capture(force: false) }
        view.onLayout = { [weak self] in self?.laidOut() }
        view.onPress = { [weak self] in self?.forward($0) ?? false }
        let edge = UIScreenEdgePanGestureRecognizer(target: self, action: #selector(edgePan(_:)))
        edge.edges = .left
        edge.delegate = self
        view.addGestureRecognizer(edge)
        // The edge is the frame's while it is hosted: the page's scroll waits for it to fail.
        webView.scrollView.panGestureRecognizer.require(toFail: edge)
        let bar = AnyView(ProvideKit(model: kit) { [ui] in
            FrameTabBar(ui: ui, onTap: { [weak self] in self?.tab($0, hold: false) },
                        onHold: { [weak self] in self?.hold($0) },
                        onAdd: { [weak self] in self?.add() },
                        onItem: { [weak self] in self?.item($0) })
                .modifier(FrameBarPlacement(ui: ui))
        })
        let hosting = UIHostingController(rootView: bar)
        hosting.view.backgroundColor = .clear
        hosting.view.isHidden = true
        host = hosting
        view.bar = hosting.view
        let list = UIHostingController(rootView: AnyView(ProvideKit(model: kit) { [layer] in
            ListLayerView(layer: layer).ignoresSafeArea(.keyboard)
        }))
        list.view.backgroundColor = .clear
        list.view.isHidden = true
        listHost = list
        view.list = list.view
        let sheet = UIHostingController(rootView: AnyView(ProvideKit(model: kit) { [quickAdd, taskSheet, taskPage, search] in
            ZStack {
                SearchScreen(surface: search)
                TaskPageView(surface: taskPage)
                QuickAddSheet(surface: quickAdd)
                TaskSheetView(surface: taskSheet)
            }
        }))
        sheet.view.backgroundColor = .clear
        sheet.view.isHidden = true
        sheetHost = sheet
        view.sheet = sheet.view
        let side = UIHostingController(rootView: AnyView(ProvideKit(model: kit) { [sidebar, tabletUi] in
            TabletSidebar(surface: sidebar, ui: tabletUi, onAdd: { [weak self] in self?.closeDrawer(); self?.add() })
        }))
        side.view.backgroundColor = .clear
        side.view.isHidden = true
        sidebarHost = side
        view.sidebar = side.view
        sidebar.attach(channel)
        sidebar.changed = { [weak self] in self?.update() }
        // A pick in the drawer closes it.
        sidebar.opening = { [weak self] _ in self?.waitingTap = nil; self?.capture(force: true); self?.closeDrawer() }
        let rail = UIHostingController(rootView: AnyView(ProvideKit(model: kit) { [ui] in
            FrameTabletRail(ui: ui, onMenu: { [weak self] in self?.openDrawer() }, onTap: { [weak self] in self?.tab($0, hold: false) }, onAdd: { [weak self] in self?.add() },
                            onItem: { [weak self] in self?.item($0) })
        }))
        rail.view.backgroundColor = .clear
        rail.view.isHidden = true
        railHost = rail
        view.rail = rail.view
        // A tap on the launch's picture: the page shows at once if it has drawn, instead of the tap doing nothing.
        let coldTap = UITapGestureRecognizer(target: self, action: #selector(coldTapped))
        view.over.addGestureRecognizer(coldTap)
        view.onScrim = { [weak self] in
            guard let self else { return }
            if self.view.drawerOpen { self.closeDrawer() } else { self.back() }
        }
        quickAdd.attach(channel)
        quickAdd.changed = { [weak self] in self?.sheetChanged() }
        taskSheet.attach(channel)
        taskSheet.changed = { [weak self] in self?.sheetChanged() }
        search.attach(channel)
        search.changed = { [weak self] in self?.sheetChanged() }
        // A task found: its quick sheet over the search, sending through the search (native-search D3).
        search.sheetWanted = { [weak self] r in
            guard let self, self.channel.connected else { return false }
            return self.taskSheet.open(id: r.id, route: r.route, send: { [weak self] in self?.search.send($0) }, open: { [weak self] in self?.search.open($0) })
        }
        search.commandsWanted = { [weak self] text in self?.tab(.search, hold: false, text: text) }
        taskPage.attach(channel)
        taskPage.changed = { [weak self] in self?.sheetChanged() }
        // Open details: the native page on a phone, opening its web parts through the web app.
        taskSheet.pageWanted = { [weak self] id, route, open in
            guard let self, !self.tablet, self.channel.connected else { return false }
            return self.taskPage.open(id: id, route: route, open: open)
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
            self.heard()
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
            // A web app that says nothing of `projects` is from before calm-mobile: its bar ends with Search.
            self.ui.projects = c.projects == true
            if self.layer.projects != self.ui.projects { self.layer.projects = self.ui.projects }
            self.showChrome()
            self.chromeDue = false
            self.sendWaitingTap()
        }
        channel.on("navigated") { [weak self] d in
            guard let self, let n = Self.read(d, ShellNavigated.self) else { return }
            self.heard()
            self.navigated(n)
        }
        channel.on("covered") { [weak self] d in
            guard let self else { return }
            let c = Self.read(d, ShellCovered.self)
            self.covered = c?.covered == true
            self.coveredByDrawer = c?.drawer == true
            self.showToday()
        }
        // A locked or signed-out account leaves no picture of its pages behind (D6).
        for name in ["locked", "signed-out"] {
            channel.on(name) { [weak self] _ in
                guard let self else { return }
                self.waitingTap = nil
                self.forgetPictures()
                self.cold.forget()
                self.endColdStart()
                self.coldList = nil
                self.quickAdd.forget()
                self.taskSheet.close()
                self.search.close()
                self.taskPage.close()
                self.showToday()
            }
        }
    }

    /// A sheet opened or closed: its layer shows while one is open, and the bar hides under it.
    private func sheetChanged() {
        sheetHost?.view.isHidden = !(quickAdd.shown || taskSheet.shown || taskPage.shown || search.shown)
        // Native search covers the screen: VoiceOver reads it alone (native-search D3).
        sheetHost?.view.accessibilityViewIsModal = search.shown
        webView.accessibilityElementsHidden = listCoversPage || search.shown
        view.list?.accessibilityElementsHidden = search.shown
        showChrome()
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
        s.leaving = { [weak self] in
            // The row opened is the later wish.
            self?.waitingTap = nil
            self?.capture(force: true)
        }
        // In the detail pane a second task takes the first one's place (native-tablet-ios D3).
        s.replacing = { [weak self] in
            guard let self, self.detail, let top = self.stack.top else { return false }
            return top.depth > 0
        }
        // A section's "+": the native sheet over this list, adding into the section (D4).
        s.addWanted = { [weak self, weak s] section in
            guard let self, let s, self.channel.connected else { return }
            self.quickAdd.open(route: s.route ?? "/today", section: section)
        }
        // The menu button, through the same wait for the page's chrome as the tabs and the edge swipe (#4198).
        s.drawerWanted = { [weak self] in self?.intent(ListSurface.drawerIntent) }
        // A task row's quick sheet, on a phone only: a tablet opens the task in its panel.
        s.sheetWanted = { [weak self, weak s] r in
            guard let self, let s, !self.tablet, self.channel.connected, !self.quickAdd.shown else { return false }
            return self.taskSheet.open(id: r.id, route: r.route, send: { [weak s] in s?.send($0) }, open: { [weak s] in s?.open($0) })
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
        silentDue?.cancel()
        silentDue = nil
        // A new page is trusted to speak until its own wait ends.
        let wasSilent = pageSilent
        pageSilent = false
        if wasSilent { update() }
        settle()
        stack.clear()
        loaded = false
        chromeDue = true
        lastFrame = nil
        // A new page has nothing over its list yet: a sheet open when the old one went (the app in the
        // background, the page reloaded) never says it closed, and kept the native list hidden (#3881).
        covered = false
        coveredByDrawer = false
    }

    /// Whether the web view shows the server's own pages (not a sign-in page of another origin).
    func serverPage(_ on: Bool) {
        guard onServerPage != on else { return }
        onServerPage = on
        // A launch's native list waits for the page's shell; a page without one never sends it (#3527).
        if !on { coldList = nil }
        update()
    }

    /// The page finished loading: if it has not spoken on the channel by `channelWait`, the frame steps aside.
    func pageLoaded() {
        silentDue?.cancel()
        silentDue = nil
        guard !channel.connected else { return }
        silentDue = later(Self.channelWait) { [weak self] in self?.channelMissed() }
    }

    /// The wait for the page's channel ended (internal for the tests).
    func channelMissed() {
        silentDue = nil
        guard !channel.connected, !pageSilent else { return }
        pageSilent = true
        update()
    }

    /// The page spoke on the channel: a frame that stepped aside comes back.
    private func heard() {
        silentDue?.cancel()
        silentDue = nil
        guard pageSilent else { return }
        pageSilent = false
        update()
    }

    /// The setting or the page changed: work out the frame again, and tell the page.
    func update(force: Bool = false) {
        let now = NavStack<UIImage>.framed(setting: settings.nativeScreens, phone: true, onServerPage: onServerPage) && !pageSilent
        let wide = now && TabletLayout.tablet(setting: settings.nativeScreens, width: Double(view.bounds.width), onServerPage: onServerPage)
        // The sidebar's view is asked for in a wide window; the tablet layout waits for it (D1).
        if wide && channel.connected { sidebar.start() } else { sidebar.stop() }
        let wasTablet = tablet
        tablet = wide && sidebar.view != nil && !sidebar.unavailable
        let changed = now != hosted || wasTablet != tablet
        hosted = now
        layoutTablet()
        if !now {
            settle()
            endColdStart()
        }
        // Hosted now: a picture of the screen as it is, for the cold start and the first push.
        if changed && now {
            _ = later(Double(Tokens.Duration.emphasis) / 1000) { [weak self] in self?.captureSoon() }
        }
        follow(now)
        if now { quickAdd.warm() } else { quickAdd.close(); taskSheet.close(); taskPage.close(); search.close() }
        showChrome()
        showToday()
        sendFrame(force: changed || force)
    }

    /// The window's size changed: across 600 or 900 pt the layout changes (D1); else the room may have.
    private func laidOut() {
        // Only a change: the list's SwiftUI view lays out again, never this host view.
        let insets = view.listInsets
        let edges = EdgeInsets(top: 0, leading: insets.left, bottom: insets.bottom, trailing: insets.right)
        if layer.insets != edges { layer.insets = edges }
        syncListBottom()
        // Pictures taken at another size would be stretched onto this one (a fold, a turn, a bar moved
        // to the side): they go, and what was moving ends in place (#4197).
        if view.pageFrame.size != pictureSize {
            pictureSize = view.pageFrame.size
            if dragging || backing || animator != nil || revealDue != nil || coverDue != nil { settle() }
            stack.forgetPictures()
        }
        // The bar or the rail turned (duo-side-bar): lay out again once SwiftUI has drawn it so.
        if ui.side != view.side {
            ui.side = view.side
            view.setNeedsLayout()
        }
        let width = Double(view.bounds.width)
        let wide = hosted && TabletLayout.tablet(setting: settings.nativeScreens, width: width, onServerPage: onServerPage)
        if wide != tablet || (wide && sidebar.view == nil) || tablet != detail {
            update()
        } else {
            sendFrame(force: false)
        }
    }

    /// A key no view took, on a tablet: the web app's shortcuts get it as a browser's keydown, so the
    /// registry stays the one list of shortcuts (D4). A press the frame takes here never reaches the
    /// text system, so a field being typed in keeps its keys (#3623): a native one (the quick-add
    /// line), and any while the page has the keyboard (its search, a task's title), since the page
    /// then gets its keys from WebKit itself.
    private func forward(_ press: UIPress) -> Bool {
        guard tablet, channel.connected, !quickAdd.shown, !Self.typing(in: view, page: webView) else { return false }
        guard let key = press.key, let name = Self.keyName(key) else { return false }
        let m = key.modifierFlags
        let init_: [String: Any] = ["key": name, "bubbles": true, "cancelable": true,
                                    "ctrlKey": m.contains(.control), "metaKey": m.contains(.command),
                                    "altKey": m.contains(.alternate), "shiftKey": m.contains(.shift)]
        guard let json = try? JSONSerialization.data(withJSONObject: init_), let arg = String(data: json, encoding: .utf8) else { return false }
        webView.evaluateJavaScript("document.dispatchEvent(new KeyboardEvent('keydown', \(arg)))", completionHandler: nil)
        return true
    }

    /// Whether a field in `root` has the keyboard: a native text field, or the page (`page`) itself.
    static func typing(in root: UIView, page: UIView) -> Bool {
        guard let r = firstResponder(in: root) else { return false }
        return r is UIKeyInput || r.isDescendant(of: page)
    }

    private static func firstResponder(in v: UIView) -> UIView? {
        if v.isFirstResponder { return v }
        for s in v.subviews { if let r = firstResponder(in: s) { return r } }
        return nil
    }

    /// The browser's `key` for a hardware key, or nil for one the page has no use for.
    static func keyName(_ key: UIKey) -> String? {
        switch key.keyCode {
        case .keyboardEscape: return "Escape"
        case .keyboardReturnOrEnter, .keypadEnter: return "Enter"
        case .keyboardTab: return "Tab"
        case .keyboardUpArrow: return "ArrowUp"
        case .keyboardDownArrow: return "ArrowDown"
        case .keyboardLeftArrow: return "ArrowLeft"
        case .keyboardRightArrow: return "ArrowRight"
        case .keyboardDeleteOrBackspace: return "Backspace"
        case .keyboardDeleteForward: return "Delete"
        default:
            let m = key.modifierFlags
            let text = m.contains(.command) || m.contains(.control) || m.contains(.alternate) ? key.charactersIgnoringModifiers : key.characters
            return text.isEmpty ? nil : text
        }
    }

    /// The tablet's regions for the host view (calm-mobile): the rail, and a task in the panel
    /// that floats over its list at every tablet width.
    private func layoutTablet() {
        guard tablet else {
            detail = false
            if layer.tablet { layer.tablet = false }
            if view.tablet != nil { view.tablet = nil }
            if view.drawerOpen { view.drawerOpen = false }
            sidebarHost?.view.isHidden = true
            railHost?.view.isHidden = true
            return
        }
        detail = true
        if !layer.tablet { layer.tablet = true }
        if tabletUi.rail { tabletUi.rail = false }
        railHost?.view.isHidden = false
    }

    /// The host view's regions: the panel floats over the list while a task opened from a native
    /// list shows; a web page (a board, Settings) takes the whole area beside the rail.
    private func applyTablet(listShown: Bool) {
        let task = listShown && (stack.top?.depth ?? 0) > 0
        let panel = task ? CGFloat(FrameRail.panelWidth(Double(view.bounds.width))) : nil
        let next: (rail: CGFloat, panel: CGFloat?)? = tablet ? (FrameRail.room, panel) : nil
        if view.tablet?.rail != next?.rail || view.tablet?.panel != next?.panel { view.tablet = next }
    }

    /// The sidebar as a drawer over the page, from the rail's menu (calm-mobile).
    private func openDrawer() {
        guard tablet else { return }
        sidebarHost?.view.isHidden = false
        view.drawerOpen = true
    }

    private func closeDrawer() {
        guard view.drawerOpen else { return }
        view.drawerOpen = false
    }

    /// Whether the tab bar stands at the bottom: hosted, on a phone, not on the side (duo-side-bar).
    static func barAtBottom(hosted: Bool, tablet: Bool, side: FrameSide) -> Bool {
        hosted && !tablet && side == .bottom
    }

    /// The room native lists keep for the bar at their end (#4200): none when the bar is on the side
    /// or there is none (the tablet), as the page is told by the `frame` event.
    static func listBottom(hosted: Bool, tablet: Bool, side: FrameSide) -> CGFloat {
        barAtBottom(hosted: hosted, tablet: tablet, side: side) ? FrameBar.room : 0
    }

    /// The list's bottom room, kept in step with the page's.
    private func syncListBottom() {
        let room = Self.listBottom(hosted: hosted, tablet: tablet, side: view.side)
        if layer.bottom != room { layer.bottom = room }
    }

    /// The `frame` event, when it says something new (or `force`): the room is the bar and the home indicator's area.
    private func sendFrame(force: Bool) {
        syncListBottom()
        guard channel.connected else { return }
        // On a tablet there is no tab bar: no room at the bottom, and the page leaves out its own sidebar (D3).
        // A bar on the side (duo-side-bar) narrows the page instead.
        let bottomBar = Self.barAtBottom(hosted: hosted, tablet: tablet, side: view.side)
        // The rail's room over the page, by the page's own sides (its start is the right in a right-to-left language).
        let rtl = view.effectiveUserInterfaceLayoutDirection == .rightToLeft
        let page = view.pageInsets
        let start = Int((rtl ? page.right : page.left).rounded(.up)), end = Int((rtl ? page.left : page.right).rounded(.up))
        let frame = ShellFrame(setting: settings.nativeScreens, hosted: hosted, insetBottom: bottomBar ? Int(view.room.rounded(.up)) : 0,
                               sidebar: tablet ? true : nil, insetStart: start > 0 ? start : nil, insetEnd: end > 0 ? end : nil)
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
                self.ui.bar = c.bar
            }
        } else if !on, let id = countsSub {
            channel.unsubscribe(id)
            countsSub = nil
            counts = nil
        }
    }

    private func showChrome() {
        ui.shown = hosted && !tablet && chrome.shown && !quickAdd.shown && !taskSheet.shown && !taskPage.shown && !search.shown
        ui.minimised = chrome.minimised
        ui.add = chrome.add
        host?.view.isHidden = !ui.shown
    }

    // MARK: - Cold start

    /// A launch (D6): the last list's picture over the page, the bar with its counts, until the
    /// page has drawn with its tasks. Returns whether it drew.
    @discardableResult
    func coldStart() -> Bool {
        guard NavStack<UIImage>.framed(setting: settings.nativeScreens, phone: true, onServerPage: true),
              let kept = cold.load(server: server, today: ColdStart.day()) else { return false }
        let (picture, last) = kept
        coldRoute = cold.route
        hosted = true
        chrome = ShellChrome(shown: true, minimised: false, add: true)
        if let last {
            ui.inbox = last.inbox
            ui.today = last.today
            ui.tabs = last.tabs ?? FrameUi.defaultTabs
            ui.bar = last.bar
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

    /// The page drew (or failed): the picture fades into it.
    func endColdStart() {
        guard coldShown else { return }
        coldShown = false
        coldPainted = false
        coldDue?.cancel()
        coldDue = nil
        view.over.isUserInteractionEnabled = false
        UIView.animate(withDuration: Double(Tokens.Duration.ui) / 1000, animations: { self.view.over.alpha = 0 }) { [weak self] _ in
            guard let self, !self.coldShown, !self.dragging, self.animator == nil else { return }
            self.view.over.isHidden = true
            self.view.over.image = nil
            self.view.over.alpha = 1
        }
    }

    /// A tap on the launch's picture (it takes every touch while it shows): once the page has drawn
    /// the same screen, the picture goes and the page takes the next tap, even before its tasks are
    /// all loaded; before that there is nothing under it to tap.
    @objc func coldTapped() {
        if coldPainted { endColdStart() }
    }

    /// The app is leaving the screen: a fresh picture of it, which `stopped` keeps.
    func paused() { capture(force: true) }

    /// The app is in the background: the list on screen is kept for the next launch, if it may be (D6).
    func stopped() {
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
        guard hosted, onServerPage, let top = stack.top else { return nil }
        // A task in the detail pane: its list stays beside it (D3).
        if top.depth > 0 {
            guard detail, top.route.hasPrefix(Self.taskRoute), let below = paneList else { return nil }
            return FrameUi.tabOf(below) == .today ? today : listFor(below)
        }
        guard peek != top.route else { return nil }
        if FrameUi.tabOf(top.route) == .today { return today }
        return topList ? listFor(top.route) : nil
    }

    /// The page see-through over the list while the drawer is open, its own colours back after.
    private func seeThroughPage(_ on: Bool) {
        if on {
            if pageColors == nil { pageColors = (webView.backgroundColor, webView.scrollView.backgroundColor, webView.underPageBackgroundColor) }
            webView.isOpaque = false
            webView.backgroundColor = .clear
            webView.scrollView.backgroundColor = .clear
            webView.underPageBackgroundColor = .clear
        } else if let (bg, scroll, under) = pageColors {
            pageColors = nil
            webView.backgroundColor = bg
            webView.scrollView.backgroundColor = scroll
            webView.underPageBackgroundColor = under
        }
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
        // The pane: a task beside its list; on the list itself, the pane is empty (D3).
        let paneTask = detail && (stack.top?.depth ?? 0) > 0
        // A sheet or a dialog of the task in the pane opens inside the pane: the list stays, and the
        // page keeps its width, which would otherwise grow to the whole window and draw the page
        // anew without the sheet (#3881).
        // The phone's drawer: the list stays, under the see-through page that draws the drawer (#3642).
        let drawerOverList = covered && coveredByDrawer && !tablet
        let shown = wanted.map { ($0.drawable || waiting) && (!covered || paneTask || drawerOverList) } ?? false
        // Still waiting for its first view: the page shows if none comes in time.
        listWaitDue?.cancel()
        listWaitDue = nil
        if waiting {
            listWaitDue = later(ListSurface.wait) { [weak self] in self?.showToday() }
        }
        // While a swipe moves its picture, the live list stays hidden (#4197).
        view.list?.isHidden = !shown || listHeld
        // Beside a pane task's sheet or dialog the list stays in view, under the panel's scrim for a
        // tap (which closes the pane), and VoiceOver leaves it out until the sheet closes (#3881).
        let pageOverList = drawerOverList && shown
        view.list?.accessibilityElementsHidden = (paneTask && covered) || pageOverList
        view.pageOverList = pageOverList
        seeThroughPage(pageOverList)
        applyTablet(listShown: shown)
        webView.alpha = detail && shown && !paneTask ? 0 : 1
        listCoversPage = shown && !paneTask && !pageOverList
        webView.accessibilityElementsHidden = listCoversPage || search.shown
        let open = paneTask ? stack.top?.route : nil
        for s in [today] + lists.map(\.surface) where s.openRoute != (s === wanted ? open : nil) { s.openRoute = s === wanted ? open : nil }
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
    func tab(_ t: ShellTab, hold: Bool, text: String? = nil) {
        // Search on a phone: the native search where the page answers it (native-search D3).
        if t == .search, !hold, text == nil, !tablet, channel.connected, search.open() { return }
        // Search focuses the page's field: the page takes the keyboard first, so a hardware keyboard
        // types there even though the tap was on the rail, not in the page (#3623).
        if t == .search && tablet { webView.becomeFirstResponder() }
        guard let args = try? ContractRaw(encoding: ShellTabPress(tab: t, hold: hold ? true : nil, text: text)) else { return }
        barPressedAt = hold || t == .search ? nil : CACurrentMediaTime()
        intent("tab", args: args)
    }

    /// A tap on a place that is not a built-in tab (tab-bar-places D6): the web app opens it (`item`).
    func item(_ id: String) {
        guard let args = try? ContractRaw(encoding: ShellBarPress(id: id)) else { return }
        barPressedAt = CACurrentMediaTime()
        intent("item", args: args)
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

    /// Hands the page what the bar asked for. While the page opens again (iOS ended it in the
    /// background) the last tap waits for its chrome: sent earlier, the page would refuse it (#3746).
    private func intent(_ name: String, args: ContractRaw? = nil) {
        capture(force: true)
        guard channel.connected, !chromeDue else {
            waitingTap = (name, args, CACurrentMediaTime())
            return
        }
        waitingTap = nil
        sendTap(name, args: args, at: CACurrentMediaTime())
    }

    /// Sends a tap of the bar. A page that answers it had no chrome to take it (it was mounting its
    /// shell) gets it again with its chrome, once, unless a later tap waits by then (#4198).
    private func sendTap(_ name: String, args: ContractRaw?, at: CFTimeInterval) {
        channel.intent(name, args: args) { [weak self] answer in
            guard let self, case .failed(.notFound, _) = answer, self.waitingTap == nil, self.retried != at else { return }
            self.retried = at
            self.waitingTap = (name, args, at)
            // The chrome came before the answer: the tap goes now.
            if !self.chromeDue && self.channel.connected { self.sendWaitingTap() }
        }
    }

    private func sendWaitingTap() {
        guard let tap = waitingTap else { return }
        waitingTap = nil
        guard CACurrentMediaTime() - tap.at < Self.tapWait else { return }
        // A press of the bar that waited for the page counts from when it reaches it.
        if barPressedAt != nil { barPressedAt = CACurrentMediaTime() }
        sendTap(tap.name, args: tap.args, at: tap.at)
    }

    // MARK: - Moving between screens

    private func navigated(_ n: ShellNavigated) {
        let leaving = stack.top?.picture
        let depth = n.depth ?? 0
        let move = stack.navigated(n.route, depth: depth, step: n.step)
        // A place chosen in the bar starts Back over from it: at its root the edge opens the menu (#4197).
        if NavStack<UIImage>.startsOver(pressedAt: barPressedAt, now: CACurrentMediaTime(), step: n.step, depth: depth,
                                        barPlace: n.barItem != nil || FrameUi.tabOf(n.route) != nil) {
            stack.startOver()
        }
        barPressedAt = nil
        // The launch opened another screen than the one pictured: the next launch will not show it.
        if let coldRoute, depth == 0, n.route != coldRoute { cold.forget() }
        // The page is on another screen than the launch's picture: the picture would show the wrong one.
        if coldShown && n.route != (coldRoute ?? stack.top?.route) { endColdStart() }
        coldRoute = nil
        topLaunch = n.launch
        ui.current = FrameUi.tabOf(n.route)
        ui.barItem = n.barItem
        coldList = nil
        topList = n.list == true
        if depth == 0 { paneList = (topList || FrameUi.tabOf(n.route) == .today) ? n.route : nil }
        if peek != n.route { peek = nil }
        showToday()
        if n.painted == true {
            // The page has drawn in the web app; WebKit shows it a frame or two later (D3).
            afterWebDraw { [weak self] in
                guard let self else { return }
                if self.loaded { self.endColdStart() } else { self.coldPainted = self.coldShown }
                // The page a swipe went back to is drawn: its picture goes.
                if self.backing {
                    self.backPainted = true
                    if self.backDue != nil { self.settle() }
                    return self.captureSoon()
                }
                // What the page looks like now, for the screen above it to slide over later.
                if !self.reveal(then: { [weak self] in self?.captureSoon() }) { self.captureSoon() }
            }
            return
        }
        // A tablet moves its panes in place, without the phone's slides (D1). A swipe's Back was
        // its own move: the page does not slide off a second time (#4197).
        if !hosted || tablet || dragging || backing || reduceMotion() {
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
        // Not while a Back is on its way: one swipe sends one `back` (#4197).
        hosted && !tablet && !coldShown && !quickAdd.shown && !taskSheet.shown && !taskPage.shown && !search.shown
            && !backing && coverDue == nil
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
        // A native list is the screen that leaves: only its picture moves, over the screen below (#4197).
        if let list = view.list, !list.isHidden {
            listHeld = true
            list.isHidden = true
        }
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
        backing = true
        backPainted = false
        animate(Tokens.Duration.ui, from: view.over.transform.tx / width, to: 1, step: { [weak self] in self?.backProgress($0) }) { [weak self] in
            guard let self else { return }
            self.dragging = false
            self.view.over.isHidden = true
            // The page below shows as its picture until the web app reports it drawn, or for `backWait`
            // if it never does (a leave guard kept the page): then the page shows as it is.
            if self.backPainted { return self.settle() }
            self.backDue = self.later(Self.backWait) { [weak self] in self?.settle() }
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
        if animator != nil || revealDue != nil || dragging || backing {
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
        guard hosted, !dragging, !backing, animator == nil, revealDue == nil, !coldShown else { return }
        let now = CACurrentMediaTime()
        if !force && now - lastCapture < Self.captureEvery { return }
        lastCapture = now
        guard let route = stack.top?.route, webView.bounds.width > 0 else { return }
        // The native Today is what shows: its picture is the layer's, drawn at half the scale.
        if let list = view.list, !list.isHidden {
            let format = UIGraphicsImageRendererFormat()
            format.scale = max(list.window?.screen.scale ?? 2, 1) / 2
            // Only the part where the pictures are drawn, so no picture is squeezed into it (#4197).
            let rect = list.bounds.intersection(view.pageFrame)
            guard !rect.isEmpty else { return }
            let image = UIGraphicsImageRenderer(bounds: rect, format: format).image { _ in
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
        if let animator {
            self.animator = nil
            animator.stopAnimation(true)
        }
        revealDue?.cancel()
        revealDue = nil
        coverDue?.cancel()
        coverDue = nil
        // However the move ended (an animation stopped, a new page), no flag stays set (#4197).
        backDue?.cancel()
        backDue = nil
        backing = false
        backPainted = false
        dragging = false
        edgeBack = false
        webView.transform = .identity
        webView.isHidden = false
        for layer in [view.under, view.over] {
            layer.layer.removeAllAnimations()
            layer.transform = .identity
            layer.alpha = 1
            layer.isHidden = true
            layer.image = nil
        }
        if listHeld {
            listHeld = false
            showToday()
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

    /// The width of what moves: the page's frame, which a side bar's strip makes narrower than the window (#4197).
    private var width: CGFloat { max(view.pageFrame.width > 0 ? view.pageFrame.width : view.bounds.width, 1) }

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
    /// The room the rail keeps over the list (`FrameHostView.listInsets`).
    @Published var insets = EdgeInsets()
    /// The room the tab bar keeps at the list's end: none when it is on the side or absent (#4200).
    @Published var bottom: CGFloat = FrameBar.room
    /// The tablet layout: the rail has the menu, so the list's header leaves its own out.
    @Published var tablet = false
    /// The web app's bar ends with Projects (calm-mobile D2); an older one's ends with Search.
    @Published var projects = true
    /// Search, from a phone list's header (#3793): the web app's own Search tab.
    var onSearch: (() -> Void)?
}

/// The layer's content: the current list's screen, keyed by its surface, so each list keeps its own scroll.
struct ListLayerView: View {
    @ObservedObject var layer: ListLayer

    var body: some View {
        if let s = layer.current {
            // Search beside the menu on a phone (#3793): a tablet's rail has it, and an older web app's bar.
            ListScreen(surface: s, bottom: layer.bottom, drawer: !layer.tablet,
                       search: layer.tablet || !layer.projects ? nil : layer.onSearch).id(ObjectIdentifier(s))
                .modifier(RoomForRail(insets: layer.insets))
        }
    }
}

/// The rail's room as safe area: the rows keep clear of it, the list's background fills it.
private struct RoomForRail: ViewModifier {
    let insets: EdgeInsets

    func body(content: Content) -> some View {
        if #available(iOS 17, *) {
            content.safeAreaPadding(insets)
        } else {
            content.padding(insets)
        }
    }
}

/// What the sidebar's host reads of the tablet layout (native-tablet-ios D1).
@MainActor
final class TabletUi: ObservableObject {
    @Published var rail = false
}

/// The sidebar in the frame, a rail when the window is narrow (D1, D2).
struct TabletSidebar: View {
    @ObservedObject var surface: SidebarSurface
    @ObservedObject var ui: TabletUi
    let onAdd: () -> Void

    var body: some View {
        SidebarScreen(surface: surface, rail: ui.rail, addLabel: "Add task", onAdd: onAdd)
    }
}
