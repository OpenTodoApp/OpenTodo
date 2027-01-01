import Foundation

/// A toast: the web app's words for a change, and the token that undoes it.
struct ListToast: Equatable {
    let message: String
    let undo: String?
    let serial: Int
}

/// A native list's state and its way to the web app (native-today-ios D1, a port of the Android
/// `ListSurface`): it subscribes to its view while shown (`today`, or `list` for `route`), sends
/// each action's `task` intent as the view prepared it, keeps the optimistic overlay and shows the
/// answer's toast. It decides nothing about tasks: every word and every intent comes from the view.
@MainActor
final class ListSurface: ObservableObject {
    /// How long a list waits for its first view on the canvas before the page shows.
    static let wait: TimeInterval = 0.4
    static let viewName = "today"
    static let listName = "list"
    static let task = "task"
    static let navigate = "navigate"
    static let sync = "sync"
    static let drawerIntent = "open-drawer"
    static let projectIntent = "project"

    /// The list's route for the `list` view; nil for Today's own `today` view.
    let route: String?
    private let now: () -> TimeInterval

    @Published private(set) var view: ShellListView?
    /// Bumped when the overlay changes what is drawn.
    @Published private(set) var revision = 0
    @Published private(set) var toast: ListToast?
    @Published private(set) var syncing = false
    /// Folded sections the person opened, and open ones they folded, on this device while shown.
    @Published private(set) var opened: Set<String> = []
    @Published private(set) var closed: Set<String> = []
    /// The web app has no such view (an older server): the frame keeps the web page.
    @Published private(set) var unavailable = false
    /// Parents folded (false) or opened (true) here, until a view shows them so.
    @Published private(set) var rowFolds: [String: Bool] = [:]
    /// Sections a drag reordered, in their new order, until a view after the web app's answer.
    @Published private(set) var order: [String: [String]] = [:]
    private var orderAnswered = false
    /// The ticked rows while the list selects on the native screen (native-list-select); nil: it does not.
    @Published private(set) var ticked: Set<String>?

    /// Called when the view arrives or the web app refuses it, so the frame can show or hide the screen.
    var changed: () -> Void = {}
    /// Called before a page opens over the screen: the frame keeps a picture of it to slide over.
    var leaving: () -> Void = {}
    /// The list's own page is wanted over this screen: the frame shows the page.
    var pageWanted: () -> Void = {}
    /// A section's add: the frame opens quick add over this list for the section; nil hides the `+`.
    var addWanted: ((String) -> Void)?
    /// The task the tablet's detail pane shows, marked in the list (native-tablet-ios D3).
    @Published var openRoute: String?
    /// Whether a task opened now takes the place of the one in the pane (`navigate` `replace`).
    var replacing: () -> Bool = { false }
    /// A task row's quick sheet (native-task-sheet D3): true when the frame opened it, so the
    /// row's page does not open too; nil or false on a tablet and with a web app without it.
    var sheetWanted: ((ShellRowView) -> Bool)?
    /// The menu button's way to the web app's menu, set by the frame: it waits for the page's
    /// chrome as a tab does (#4198). Nil outside a frame: straight to the channel.
    var drawerWanted: (() -> Void)?

    let overlay: ListOverlay
    private var channel: SurfaceChannel?
    private var sub: String?
    private var serial = 0
    private var startedAt: TimeInterval = 0
    /// Views received since the screen was attached: the frame keeps every tenth.
    private(set) var views = 0

    init(route: String? = nil, now: @escaping () -> TimeInterval = { ProcessInfo.processInfo.systemUptime }) {
        self.route = route
        self.now = now
        overlay = ListOverlay(now: now)
    }

    /// The view this surface follows.
    var name: String { route == nil ? Self.viewName : Self.listName }

    /// A new channel (a new web view): the view is asked again once shown.
    func attach(_ ch: SurfaceChannel?) {
        if ch === channel { return }
        stop()
        // The first channel finds the launch's kept view on screen, and replaces it once the web app sends its own.
        if channel != nil { view = nil }
        channel = ch
        unavailable = false
    }

    /// Shown: the view follows the web app's data.
    func start() {
        guard let ch = channel, sub == nil else { return }
        startedAt = now()
        let args: ContractRaw? = route.map { .object(["route": .string($0)]) }
        sub = ch.subscribe(name, args: args, onFailed: { [weak self] _ in
            guard let self else { return }
            self.sub = nil
            self.unavailable = true
            self.changed()
        }) { [weak self] d in self?.received(d) }
    }

    /// Hidden: no view is sent while nothing draws it.
    func stop() {
        if let sub { channel?.unsubscribe(sub) }
        sub = nil
    }

    /// Whether the surface follows its view now.
    var started: Bool { sub != nil }

    /// The view kept at the last stop, drawn at launch before the web app answers.
    func restore(_ d: ContractRaw) {
        guard let v = try? d.decode(ShellListView.self), !v.locked else { return }
        view = v
    }

    /// A value of the view; one this build cannot read keeps the last one.
    func received(_ d: ContractRaw) {
        guard let v = try? d.decode(ShellListView.self) else { return }
        views += 1
        overlay.viewed(v)
        // A fold the view now shows needs no local stand-in any more.
        var folded: [String: Bool] = [:]
        for s in v.sections { folded[s.id] = s.folded == true }
        opened = opened.filter { folded[$0] == true }
        closed = closed.filter { folded[$0] == false }
        if !rowFolds.isEmpty {
            var shown: [String: Bool] = [:]
            for s in v.sections { for r in s.rows { if let f = r.fold { shown[r.id] = f.open } } }
            rowFolds = rowFolds.filter { id, open in shown[id].map { $0 != open } ?? false }
        }
        if orderAnswered {
            order = [:]
            orderAnswered = false
        }
        // The selection keeps the rows still listed; a view without it (a web app before it) ends it.
        if let t = ticked {
            if v.select == nil || v.locked {
                ticked = nil
            } else {
                var listed = Set<String>()
                for s in v.sections { for r in s.rows { listed.insert(r.id) } }
                ticked = t.intersection(listed)
            }
        }
        view = v
        revision += 1
        changed()
    }

    /// Shown and asked for its first view, for at most `wait`: the frame draws the screen's canvas
    /// meanwhile rather than the web page it stands in for.
    var waiting: Bool { view == nil && !unavailable && sub != nil && now() - startedAt < Self.wait }

    /// Whether the screen can stand in for the web list: a view came, the account is not locked,
    /// and the web app draws this route natively.
    var drawable: Bool { !unavailable && view?.locked == false && view?.native != false }

    /// The items to draw now.
    var items: [ListItem] {
        guard let view else { return [] }
        return ListModel.items(view, opened: opened, closed: closed, order: order, rowFolds: rowFolds) { [overlay] id, s in overlay.hides(id, section: s) }
    }

    /// Sends `action`'s intent; `section` is where its row stands, for the overlay. The menu's
    /// Select selects on the native screen when the view carries the selection (native-list-select).
    func act(_ action: ShellRowAction, section: String? = nil) {
        if action.id == Self.selectAction, section == nil, view?.select != nil {
            select(true)
            return
        }
        send(action.task, section: section)
    }

    static let selectAction = "select"

    // MARK: - Selection on the native screen (native-list-select)

    /// Whether the list selects now.
    var selecting: Bool { ticked != nil }

    /// Starts (true) or ends (false) the selection, with nothing ticked.
    func select(_ on: Bool) {
        ticked = on ? [] : nil
        revision += 1
    }

    /// Ticks the row `id`, or unticks it.
    func tick(_ id: String) {
        guard var t = ticked else { return }
        if t.contains(id) { t.remove(id) } else { t.insert(id) }
        ticked = t
    }

    /// The ticked rows in the order the list shows them.
    var tickedIds: [String] { ListModel.tickedInOrder(items, ticked ?? [], view: view) }

    /// The header's words for the ticked rows ("3 selected").
    var selectTitle: String {
        (view?.select?.title ?? "").replacingOccurrences(of: "{count}", with: String(ticked?.count ?? 0))
    }

    /// A button of the selection's bar: its intent with the ticked rows. Complete and Delete take
    /// the rows out at once, and the selection ends after any of them.
    func actOnTicked(_ action: ShellRowAction) {
        let ids = tickedIds
        guard !ids.isEmpty else { return }
        var task = action.task
        task.ids = ids
        var at: [String: String] = [:]
        for x in items { if case .row(let r, let s, _, _, _, _) = x, at[r.id] == nil { at[r.id] = s } }
        send(task, places: ids.compactMap { id in at[id].map { (id, $0) } })
        select(false)
    }

    /// Ticked rows dragged together landed (native-list-select): they show there at once, and the
    /// `reorder` intent names them all, their section and the unticked rows around them.
    func gather(_ g: Gathered, ticked ids: [String]) {
        guard let ch = channel, g.above != nil || g.below != nil || !ids.isEmpty else { return }
        let task = ShellTaskIntent(action: "reorder", ids: ids, section: g.section, route: route, before: g.above, after: g.below)
        guard let args = try? ContractRaw(encoding: task) else { return }
        order[g.section] = g.ids
        orderAnswered = false
        revision += 1
        ch.intent(Self.task, args: args) { [weak self] a in
            guard let self else { return }
            if case .failed = a {
                self.order[g.section] = nil
                self.revision += 1
            } else {
                self.orderAnswered = true
                self.answered("g", a)
            }
        }
    }

    func send(_ task: ShellTaskIntent, section: String? = nil) {
        send(task, places: section.map { s in task.ids.map { ($0, s) } } ?? [])
    }

    /// Sends `task`; `places` are its rows and the sections they stand in, which they leave at once
    /// when the intent takes them out (the overlay).
    private func send(_ task: ShellTaskIntent, places: [(String, String)]) {
        guard let ch = channel, let args = try? ContractRaw(encoding: task) else { return }
        serial += 1
        let token = "i\(serial)"
        if !places.isEmpty, ListModel.leaves(task) {
            for (id, section) in places { overlay.hide([id], section: section, token: token) }
            revision += 1
        }
        ch.intent(Self.task, args: args) { [weak self] a in self?.answered(token, a) }
    }

    private func answered(_ token: String, _ a: SurfaceChannel.Answer) {
        switch a {
        case .failed:
            overlay.failed(token)
            revision += 1
        case .data(let d):
            guard let r = try? d?.decode(ShellIntentResult.self), let message = r.message, !message.isEmpty else { return }
            serial += 1
            toast = ListToast(message: message, undo: r.undo, serial: serial)
        }
    }

    /// A drag left row `id` at its place in `ids` (its section's rows, in the new order): the
    /// `reorder` intent with the rows now above and below it, as the web list's drop writes it.
    /// `across`: the row came from another section (native-list-move), which may hold nothing else.
    func reorder(section: String, ids: [String], id: String, across: Bool = false) {
        guard let ch = channel, let i = ids.firstIndex(of: id) else { return }
        let above = i > 0 ? ids[i - 1] : nil
        let below = i + 1 < ids.count ? ids[i + 1] : nil
        if above == nil && below == nil && !across { return }
        let task = ShellTaskIntent(action: "reorder", ids: [id], section: section, route: route, before: above, after: below)
        guard let args = try? ContractRaw(encoding: task) else { return }
        order[section] = ids
        orderAnswered = false
        revision += 1
        ch.intent(Self.task, args: args) { [weak self] a in
            guard let self else { return }
            if case .failed = a {
                self.order[section] = nil
                self.revision += 1
            } else {
                self.orderAnswered = true
            }
        }
    }

    /// A change from the native Projects tab (native-projects D2): New project, a card's hold menu,
    /// the header's menu. The answer's route (a new project) opens; its message shows as the toast.
    func project(_ p: ShellProjectIntent) {
        guard let ch = channel, let args = try? ContractRaw(encoding: p) else { return }
        ch.intent(Self.projectIntent, args: args) { [weak self] a in
            guard let self, case .data(let d) = a, let r = try? d?.decode(ShellIntentResult.self) else { return }
            if let route = r.route { self.open(route) }
            if let message = r.message, !message.isEmpty {
                self.serial += 1
                self.toast = ListToast(message: message, undo: r.undo, serial: self.serial)
            }
        }
    }

    /// The toast's Undo: the answer's token back to the web app.
    func undo(_ t: ListToast) {
        if let ch = channel, let token = t.undo { Undo.send(ch, token: token) }
        if toast?.serial == t.serial { toast = nil }
    }

    func toastGone(_ t: ListToast) {
        if toast?.serial == t.serial { toast = nil }
    }

    /// Opens a route in the web app (a row, a tile, a card): the frame pushes its page; this list's own route shows its page.
    func open(_ route: String) {
        if route == self.route { return pageWanted() }
        // The task already in the pane stays as it is.
        if route == openRoute { return }
        leaving()
        guard let args = try? ContractRaw(encoding: ShellNavigate(route: route, replace: replacing() ? true : nil)) else { return }
        channel?.intent(Self.navigate, args: args) { _ in }
    }

    /// A tap on a task row: its quick sheet on a phone, else its page.
    func openRow(_ r: ShellRowView) {
        if quickSheet(r) { return }
        open(r.route)
    }

    /// Opens row `r`'s quick sheet if the frame has one for it now.
    func quickSheet(_ r: ShellRowView) -> Bool {
        guard r.route.hasPrefix("/task/"), let wanted = sheetWanted else { return false }
        return wanted(r)
    }

    /// The header's menu button: the web app opens its menu of places, as the frame's edge swipe does.
    func drawer() {
        if let drawerWanted { return drawerWanted() }
        channel?.intent(Self.drawerIntent) { _ in }
    }

    /// The pull: the web app syncs, and the view follows. `done` once it answered.
    func sync(done: @escaping () -> Void = {}) {
        guard let ch = channel, !syncing else { return done() }
        syncing = true
        ch.intent(Self.sync) { [weak self] _ in
            self?.syncing = false
            done()
        }
    }

    /// The pull, awaited by the system's refresh control.
    func syncNow() async {
        await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
            sync { c.resume() }
        }
    }

    /// Folds the open section `section`, or opens the folded one (`open`: whether it shows open
    /// now; `folded`: whether the view folds it). The fold shows at once and goes to the web app.
    func toggle(_ section: String, folded: Bool, open: Bool) {
        if folded {
            if open { opened.remove(section) } else { opened.insert(section) }
        } else {
            if open { closed.insert(section) } else { closed.remove(section) }
        }
        fire(ShellTaskIntent(action: "fold", ids: [], section: section, open: !open, route: route))
    }

    /// A parent's chevron: its subtasks fold or show at once, and the web app keeps the fold.
    func foldRow(_ row: ShellRowView) {
        guard let f = row.fold else { return }
        let open = !(rowFolds[row.id] ?? f.open)
        rowFolds[row.id] = open
        fire(ShellTaskIntent(action: "fold-row", ids: [row.id], open: open))
    }

    /// Sends a `task` intent whose answer changes nothing here (a fold).
    private func fire(_ task: ShellTaskIntent) {
        guard let args = try? ContractRaw(encoding: task) else { return }
        channel?.intent(Self.task, args: args) { _ in }
    }

    /// Drops overlay entries that timed out; called on a timer while shown.
    func tick() {
        if overlay.expire() { revision += 1 }
    }
}
