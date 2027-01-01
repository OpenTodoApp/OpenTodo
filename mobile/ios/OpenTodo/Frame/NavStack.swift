import Foundation

/// How the frame shows a route change (native-chrome-android D1, native-chrome-ios).
enum FrameMove: Equatable {
    case push, pop, none
}

/// The frame's screens (native-chrome-android D1): one record per entry of the web history,
/// mirrored from `navigated` by its `step`, each with the picture its page left. There is one
/// web view, so a screen below the top is only its picture. At most `pictures` pictures are
/// kept: older ones are handed to `drop`, and their screens redraw on return. The same rules
/// as the Android app's `NavStack`.
final class NavStack<P: AnyObject> {
    final class Screen {
        let route: String
        let depth: Int
        fileprivate(set) var picture: P?
        init(route: String, depth: Int) { self.route = route; self.depth = depth }
    }

    static var maxScreens: Int { 50 }

    private let pictures: Int
    private let drop: (P) -> Void
    private var screens: [Screen] = []

    init(pictures: Int = 8, drop: @escaping (P) -> Void = { _ in }) {
        self.pictures = pictures
        self.drop = drop
    }

    var top: Screen? { screens.last }
    /// The screen Back returns to.
    var below: Screen? { screens.count >= 2 ? screens[screens.count - 2] : nil }
    var count: Int { screens.count }

    /// The web app reported `route` at `depth`, reached by `step`: the stack follows, and says how to show it.
    @discardableResult
    func navigated(_ route: String, depth: Int, step: ShellNavStep?) -> FrameMove {
        let from = top
        switch step {
        case .push:
            if from?.route != route { screens.append(Screen(route: route, depth: depth)) }
        case .pop:
            // Back (or forward) through history: to the nearest screen below with that route, else in place.
            if let at = screens.dropLast().lastIndex(where: { $0.route == route }) {
                while screens.count > at + 1 { forget(screens.removeLast()) }
            } else {
                replaceTop(route, depth: depth)
            }
        default:
            replaceTop(route, depth: depth)
        }
        // A long history keeps its records, not its pictures.
        if screens.count > Self.maxScreens { forget(screens.removeFirst()) }
        return Self.move(from: from?.depth, to: depth, step: step, sameScreen: from != nil && top === from)
    }

    /// Keeps `picture` as what the top screen looks like now; the oldest pictures over the cap go.
    func keep(_ picture: P) {
        guard let t = top else { return drop(picture) }
        if let old = t.picture, old !== picture { drop(old) }
        t.picture = picture
        let held = screens.filter { $0.picture != nil }
        for s in held.prefix(max(0, held.count - pictures)) { forget(s) }
    }

    /// Lets every picture go (`memory-low`, a lock, a sign-out).
    func forgetPictures() { screens.forEach(forget) }

    /// A place of the bar was chosen (#4197, as android-back-tab-start-over): only the top screen
    /// stays, so the edge at its root opens the menu instead of going back to the place left.
    func startOver() {
        while screens.count > 1 { forget(screens.removeFirst()) }
    }

    /// Starts over (a new document): no screens, no pictures.
    func clear() {
        forgetPictures()
        screens.removeAll()
    }

    private func replaceTop(_ route: String, depth: Int) {
        if let t = top, t.route == route, t.depth == depth { return }
        if !screens.isEmpty { forget(screens.removeLast()) }
        screens.append(Screen(route: route, depth: depth))
    }

    private func forget(_ s: Screen) {
        if let p = s.picture { drop(p) }
        s.picture = nil
    }

    /// A move between two lists is the tab bar's switch, not a push; the first page is shown as it is.
    static func move(from: Int?, to: Int, step: ShellNavStep?, sameScreen: Bool = false) -> FrameMove {
        guard let from, !sameScreen else { return .none }
        if from == 0 && to == 0 { return .none }
        switch step {
        case .push: return .push
        case .pop: return .pop
        default: return .none
        }
    }

    /// How long after a press of the bar its place's `navigated` still starts the history over.
    static var startOverWait: TimeInterval { 1.5 }

    /// Whether a screen reached after a press of the bar starts the history over (#4197): a new
    /// screen of a place of the bar, soon after a plain press. A hold, which can open a task, never does.
    static func startsOver(pressedAt: TimeInterval?, now: TimeInterval, step: ShellNavStep?, depth: Int, barPlace: Bool) -> Bool {
        guard let pressedAt else { return false }
        let since = now - pressedAt
        return since >= 0 && since <= startOverWait && step == .push && depth == 0 && barPlace
    }

    /// The frame draws the chrome with the setting on, on an iPhone, over the server's own pages (native-chrome-ios D1).
    static func framed(setting: Bool, phone: Bool, onServerPage: Bool) -> Bool {
        setting && phone && onServerPage
    }
}
