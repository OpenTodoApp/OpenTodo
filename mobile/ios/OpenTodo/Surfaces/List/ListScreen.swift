#if canImport(UIKit)
import SwiftUI

/// Keep the full-swipe slot distinct. Only an absent side uses the old default.
struct RowSwipes {
    let actions: [ShellRowAction]
    let allowsFullSwipe: Bool

    init(_ row: ShellRowView, leading: Bool) {
        if let side = leading ? row.swipeRight : row.swipeLeft {
            allowsFullSwipe = side.primary.map { $0.destructive != true && $0.action != "delete" } ?? false
            actions = ((side.primary.map { [$0] } ?? []) + side.more).map {
                ShellRowAction(id: $0.id, label: $0.label, destructive: $0.destructive,
                               task: ShellTaskIntent(action: $0.action, ids: [row.id], sheet: $0.sheet))
            }
        } else {
            actions = row.actions.filter { $0.id == (leading ? "complete" : "schedule") }
            allowsFullSwipe = !actions.isEmpty
        }
    }
}

/// A native list on iPhone (native-today-ios D2): the page header over the accent light, Today's
/// glance, the cards, the groups with their events and rows, the empty state and the undo toast,
/// in the platform's own list, so its scrolling, swipe actions, context menu, drag to reorder and
/// VoiceOver apply. `bottom` is the room the frame's tab bar takes. Every word and every intent
/// comes from the surface's view.
struct ListScreen: View {
    @ObservedObject var surface: ListSurface
    var bottom: CGFloat = 0
    /// The header has the menu button when the view offers one (not on a tablet: the rail has it).
    var drawer = true
    /// Search beside the menu on the tab bar's three lists (app-shell "Phone navigation", #3793); the frame gives it on a phone only.
    var search: (() -> Void)?
    @Environment(\.kit) private var kit
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var titleShown = true
    @State private var titleBottom: CGFloat = .infinity
    /// Upcoming's week (calm-mobile): the chosen day, and whether the strip's own place has
    /// scrolled away, when it stays under the header.
    @State private var picked: String?
    @State private var stripGone = false
    /// New project's name dialog (native-projects D1): shown, and the name as typed.
    @State private var creating = false
    @State private var newName = ""

    /// The lists whose header has Search: the three lists of the tab bar, as the web phone's bar.
    static let headerSearch: Set<ShellTab?> = [.inbox, .today, .upcoming]

    var body: some View {
        let view = surface.view
        // The sections a row is dragged into from another (native-list-move).
        let across = Set(view?.sections.filter { $0.across == true && $0.reorderable }.map(\.id) ?? [])
        let blocks = ListModel.blocks(surface.items, across: across)
        // While the list selects (native-list-select): the sections where ticked rows lift together.
        let together = Set(view?.sections.filter { $0.together == true && $0.reorderable }.map(\.id) ?? [])
        Group {
        if let view, view.board == true {
            // A board (native-board D2): its columns side by side under the same header.
            BoardColumns(view: view, surface: surface, bottom: bottom)
                .safeAreaInset(edge: .top, spacing: 0) { header(view) }
        } else {
        ScrollViewReader { proxy in
            List {
                PageTitle(title: view?.title ?? "", lead: view?.subtitle, mark: ListLook.hue(view?.mark))
                    .background(GeometryReader { g in
                        Color.clear.preference(key: TitleBottom.self, value: g.frame(in: .named(Self.space)).maxY)
                    })
                    .onAppear { titleShown = true }
                    .onDisappear { titleShown = false }
                    .plainRow(insets: EdgeInsets())
                    .id("title")
                // The Projects tab (native-projects D1): its cards and places, before any section.
                // As the web cards draw it (phone-steady-places D2): the places first, as tiles, so they
                // keep their place whatever the number of projects; then the cards; then New project.
                if let cards = view?.projects {
                    if let places = view?.places, !places.isEmpty {
                        PlaceTiles(places: places) { surface.open($0.route) }.plainRow().padding(.bottom, 7)
                    }
                    ForEach(cards, id: \.id) { c in
                        ProjectCardView(card: c, onOpen: { surface.open(c.route) }, onPick: { surface.project($0.project) })
                            .plainRow().padding(.vertical, 5)
                    }
                    if let create = view?.create {
                        NewProjectRow(label: create.label) { creating = true }.plainRow().padding(.top, 7)
                    }
                }
                let apart = Self.apart(blocks)
                ForEach(blocks) { block in
                    switch block {
                    case .item(let item):
                        part(item, view: view, blocks: blocks, proxy: proxy)
                    case .rows(let section, let reorderable, let rows):
                        // Two groups' cards one after the other keep apart.
                        if apart.contains(block.id) {
                            Color.clear.frame(height: 12).plainRow().accessibilityHidden(true)
                        }
                        ForEach(rows) { item in row(item, together: together) }
                            .onMove(perform: reorderable ? mover(rows, section: section, ids: block.rowIds) : nil)
                    case .span(let items):
                        // Headings and rows of the sections a row moves across: only the rows lift.
                        ForEach(items) { item in
                            if case .row = item { row(item, together: together) } else { part(item, view: view, blocks: blocks, proxy: proxy).moveDisabled(true) }
                        }
                        .onMove { from, to in if surface.selecting { gather(items, from: from, to: to) } else { carry(items, from: from, to: to) } }
                    }
                }
                // Room under the last row for the tab bar, the toast and the selection's bar.
                Color.clear.frame(height: bottom + 72 + (surface.selecting ? 56 : 0)).plainRow().accessibilityHidden(true)
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
            .environment(\.defaultMinListRowHeight, 0)
            .coordinateSpace(name: Self.space)
            .onPreferenceChange(TitleBottom.self) { titleBottom = $0 }
            .refreshable { await surface.syncNow() }
            .animation(reduceMotion ? nil : .timingCurve(Tokens.Ease.calm.x1, Tokens.Ease.calm.y1, Tokens.Ease.calm.x2, Tokens.Ease.calm.y2,
                                                         duration: Double(Tokens.Duration.emphasis) / 1000),
                       value: blocks.map(\.id) + blocks.flatMap(\.rowIds))
            // The pinned week strip lies over the list, as on Android: as part of the top inset it
            // changed the list's geometry, which brought the strip row back and unpinned it, so
            // the list fought the finger near the top (#3939).
            .overlay(alignment: .top) {
                if stripGone, let days = view?.strip, !days.isEmpty {
                    WeekStrip(days: days, picked: picked, nothing: view?.words.nothing, pinned: true) { d in pick(d, proxy: proxy) }
                        .padding(.horizontal, Tokens.Space.pageGutter)
                        .background(kit.color("canvas"))
                }
            }
            .safeAreaInset(edge: .top, spacing: 0) { header(view) }
            .alert(view?.create?.title ?? "", isPresented: $creating) {
                TextField(view?.create?.field ?? "", text: $newName)
                Button(view?.create?.confirm ?? "") {
                    let name = newName.trimmingCharacters(in: .whitespacesAndNewlines)
                    newName = ""
                    if !name.isEmpty { surface.project(ShellProjectIntent(action: "create", name: name)) }
                }
                Button(view?.create?.cancel ?? "", role: .cancel) { newName = "" }
            }
        }
        }
        }
        .background(alignment: .top) {
            ZStack(alignment: .top) {
                kit.color("canvas")
                PageGlow(hue: ListLook.hue(surface.view?.hue))
            }
            .ignoresSafeArea()
        }
        .overlay(alignment: .bottom) {
            VStack(spacing: 8) {
                toast(view)
                if surface.selecting, let select = view?.select {
                    SelectBar(actions: select.actions, enabled: !(surface.ticked?.isEmpty ?? true)) { surface.actOnTicked($0) }
                }
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, 16).padding(.bottom, bottom + 12)
        }
        .task {
            // The overlay's rows come back if the web app never says they left.
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                surface.tick()
            }
        }
    }

    static let space = "list"

    /// The runs of rows that follow another run directly (no heading between their cards).
    static func apart(_ blocks: [ListBlock]) -> Set<String> {
        var out = Set<String>()
        for (i, b) in blocks.enumerated() where i > 0 {
            if case .rows = b, case .rows = blocks[i - 1] { out.insert(b.id) }
        }
        return out
    }

    /// The bar frosts once the large title has scrolled under it.
    private var barShown: Bool { !titleShown || titleBottom < 8 }

    // MARK: - The header and the toast

    @ViewBuilder
    private func header(_ view: ShellListView?) -> some View {
        if surface.selecting, let select = view?.select {
            // The selection's header (native-list-select): how many are ticked, and Done.
            PageHeader(title: surface.selectTitle, shown: true, leading: {
                Color.clear.frame(width: Tokens.Size.hitTarget, height: Tokens.Size.hitTarget)
            }, trailing: {
                KitTextButton(label: select.done) { surface.select(false) }
                    .accessibilityIdentifier("list-select-done")
            })
        } else {
            plainHeader(view)
        }
    }

    private func plainHeader(_ view: ShellListView?) -> some View {
        PageHeader(title: view?.title ?? "", shown: barShown && view?.board != true, leading: {
            if self.drawer, let drawer = view?.words.drawer {
                HeaderButton(icon: "line.3.horizontal", label: drawer) { surface.drawer() }
            }
            if let search, Self.headerSearch.contains(FrameUi.tabOf(surface.route ?? "/today")) {
                HeaderButton(icon: "magnifyingglass", label: String(localized: "Search"), action: search)
                    .accessibilityIdentifier("list-header-search")
            }
        }, trailing: {
            // The header's own action before its menu: the Inbox's Process.
            if let b = view?.primary { PrimaryButton(label: b.label) { surface.open(b.route) } }
            // The Projects tab's New project and its menu (native-projects D1).
            if let create = view?.create {
                HeaderButton(icon: "plus", label: create.label) { creating = true }
                    .accessibilityIdentifier("projects-new")
            }
            if let view, let more = view.projectMenu, !more.isEmpty {
                Menu {
                    ForEach(more, id: \.id) { a in Button { surface.project(a.project) } label: { Text(a.label) } }
                } label: {
                    Image(systemName: "ellipsis").font(.system(size: 17)).foregroundColor(kit.color("muted"))
                        .frame(width: Tokens.Size.hitTarget, height: Tokens.Size.hitTarget).contentShape(Rectangle())
                }
                .accessibilityLabel(view.words.menu)
            }
            if let view, !view.menu.isEmpty {
                ActionsMenu(actions: view.menu, onPick: { surface.act($0) }) {
                    Image(systemName: "ellipsis").font(.system(size: 17)).foregroundColor(kit.color("muted"))
                        .frame(width: Tokens.Size.hitTarget, height: Tokens.Size.hitTarget).contentShape(Rectangle())
                }
                .accessibilityLabel(view.words.menu)
            }
        })
    }

    @ViewBuilder
    private func toast(_ view: ShellListView?) -> some View {
        if let t = surface.toast {
            UndoToast(message: t.message, undoLabel: view?.words.undo ?? "", onUndo: { surface.undo(t) }, onGone: { surface.toastGone(t) })
                .id(t.serial)
        }
    }

    // MARK: - The parts

    @ViewBuilder
    private func part(_ item: ListItem, view: ShellListView?, blocks: [ListBlock], proxy: ScrollViewProxy) -> some View {
        switch item {
        case .tiles(let tiles):
            Glance(tiles: tiles) { t in
                if let route = t.route {
                    surface.open(route)
                } else if let s = t.section {
                    // Late opens its group, folded or not, and scrolls to it.
                    go(to: s, proxy: proxy)
                }
            }
            .plainRow()
        case .strip(let days):
            WeekStrip(days: days, picked: picked, nothing: view?.words.nothing) { d in pick(d, proxy: proxy) }
                .onAppear { stripGone = false }
                .onDisappear { stripGone = true }
                .plainRow()
        case .events(_, let events):
            DayEvents(events: events).plainRow()
        case .card(let card):
            if card.kind == ListModel.briefing {
                // On the phone the briefing is the header's line, under the date.
                Text(card.title).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("muted"))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.leading, 4).padding(.bottom, 16)
                    .plainRow()
            } else {
                CardRow(card: card) { if let route = card.route { surface.open(route) } }.plainRow()
            }
        case .heading(let section, let open):
            GroupHeading(section: section, open: open,
                         onToggle: { surface.toggle(section.id, folded: section.folded == true, open: open) },
                         onAction: { surface.act($0) },
                         onAdd: surface.addWanted.map { add in { add(section.id) } })
                .plainRow()
                .id(item.id)
        case .hint(_, let text):
            Text(text).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("muted"))
                .frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 4)
                .plainRow()
        case .more(_, let count):
            if let view {
                KitTextButton(label: ListLook.more(view.words, count)) { surface.open(surface.route ?? "/today") }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .plainRow()
            }
        case .empty(let empty):
            EmptyState(title: empty.title, detail: empty.body).plainRow()
        case .row:
            row(item)
        }
    }

    @ViewBuilder
    private func swipeButtons(_ side: RowSwipes, row: ShellRowView, section: String) -> some View {
        ForEach(side.actions, id: \.id) { action in
            Button {
                if action.id == "complete" { playHaptic("success") }
                // The existing quick sheet on a phone, otherwise the web date picker.
                if action.id != "schedule" || !surface.quickSheet(row) {
                    surface.act(action, section: section)
                }
            } label: {
                if action.id == "complete" {
                    Label(action.label, systemImage: row.done ? "arrow.uturn.backward" : "checkmark")
                } else if action.id == "schedule" {
                    Label(action.label, systemImage: "calendar")
                } else {
                    Text(action.label)
                }
            }
            .tint(kit.color(action.destructive == true ? "danger" : action.id == "complete" ? "success" : "accent"))
        }
    }

    /// A row on its group's card: a swipe uses the configured actions, a hold shows its menu (and
    /// a move after the hold drags it in a reorderable section), a tap opens the task's quick
    /// sheet on a phone (native-task-sheet), else its page.
    @ViewBuilder
    private func row(_ item: ListItem, together: Set<String> = []) -> some View {
        if surface.selecting, case .row(let r, let section, _, let first, let last, _) = item {
            selectRow(r, section: section, first: first, last: last, together: together)
        } else if case .row(let r, let section, _, let first, let last, let open) = item {
            let indent = CGFloat(min(r.depth ?? 0, 4) * 24)
            let complete = r.actions.first { $0.id == "complete" }
            let right = RowSwipes(r, leading: true)
            let left = RowSwipes(r, leading: false)
            TaskRow(
                row: ListLook.rowModel(r),
                onCheck: { ask in
                    let id = ask == .complete ? "complete" : "reopen"
                    if let a = r.actions.first(where: { $0.id == id }) ?? complete { surface.act(a, section: section) }
                },
                onOpen: { surface.openRow(r) },
                onAction: { id in if let a = r.actions.first(where: { $0.id == id }) { surface.act(a, section: section) } },
                trailing: open.map { o in
                    AnyView(FoldButton(open: o, label: r.fold.map { o ? $0.collapse : $0.expand } ?? "") { surface.foldRow(r) })
                }
            )
            .padding(.leading, indent)
            .listRowInsets(EdgeInsets(top: 0, leading: Tokens.Space.pageGutter, bottom: 0, trailing: Tokens.Space.pageGutter))
            .listRowSeparator(.hidden)
            .listRowBackground(RowCard(first: first, last: last, indent: indent, selected: r.route == surface.openRoute).padding(.horizontal, Tokens.Space.pageGutter))
            // A hardware keyboard on a focused row: Space completes, Delete deletes (native-tablet-ios D4).
            .modifier(RowKeys(complete: complete.map { a in { surface.act(a, section: section) } },
                              delete: r.actions.first { $0.id == "delete" }.map { a in { surface.act(a, section: section) } }))
            .swipeActions(edge: .leading, allowsFullSwipe: right.allowsFullSwipe) {
                swipeButtons(right, row: r, section: section)
            }
            .swipeActions(edge: .trailing, allowsFullSwipe: left.allowsFullSwipe) {
                swipeButtons(left, row: r, section: section)
            }
            .contextMenu {
                ForEach(r.actions, id: \.id) { a in
                    Button(role: a.destructive == true ? .destructive : nil) { surface.act(a, section: section) } label: { Text(a.label) }
                }
            }
        }
    }

    /// A row while the list selects (native-list-select): its mark in place of the check, a tap ticks
    /// it, no swipe and no hold menu; a ticked row of a section that takes ticked rows lifts and
    /// carries the others.
    private func selectRow(_ r: ShellRowView, section: String, first: Bool, last: Bool, together: Set<String>) -> some View {
        let indent = CGFloat(min(r.depth ?? 0, 4) * 24)
        let on = surface.ticked?.contains(r.id) == true
        return TaskRow(row: ListLook.rowModel(r), onCheck: { _ in }, onOpen: { surface.tick(r.id) }, ticked: on)
            .padding(.leading, indent)
            .listRowInsets(EdgeInsets(top: 0, leading: Tokens.Space.pageGutter, bottom: 0, trailing: Tokens.Space.pageGutter))
            .listRowSeparator(.hidden)
            .listRowBackground(RowCard(first: first, last: last, indent: indent, selected: on).padding(.horizontal, Tokens.Space.pageGutter))
            .moveDisabled(!(on && together.contains(section)))
    }

    /// A section's drag: its new order, or while the list selects, the ticked rows it carries.
    private func mover(_ rows: [ListItem], section: String, ids: [String]) -> (IndexSet, Int) -> Void {
        return { from, to in
            if surface.selecting {
                gather(rows, home: section, from: from, to: to)
            } else {
                drop(section: section, ids: ids, from: from, to: to)
            }
        }
    }

    /// Ticked rows dragged together left the run `items` (native-list-select): they show where the
    /// dragged row landed, and the web app writes them there; above the first heading they go back.
    private func gather(_ items: [ListItem], home: String? = nil, from: IndexSet, to: Int) {
        guard let at = from.first else { return }
        let ids = surface.tickedIds
        guard ids.count > 0, let g = ListModel.gathered(items, from: at, to: to > at ? to - 1 : to, home: home, ticked: ids) else { return }
        // Nothing moved: the section shows its rows as they were.
        let own = surface.items.compactMap { x -> String? in if case .row(let r, let s, _, _, _, _) = x, s == g.section { return r.id } else { return nil } }
        guard g.ids != own else { return }
        playHaptic("tick")
        surface.gather(g, ticked: ids)
    }

    /// Opens the section `id` if it is folded and scrolls to its heading.
    /// A day of the week: marked, and its tasks scrolled to just under the strip.
    private func pick(_ d: ShellListStripDay, proxy: ScrollViewProxy) {
        picked = d.id
        if d.count > 0 { go(to: d.id, proxy: proxy) }
    }

    private func go(to id: String, proxy: ScrollViewProxy) {
        let heading = surface.items.first { $0.id == "head:\(id)" }
        if case .heading(let section, let open)? = heading, !open {
            surface.toggle(section.id, folded: section.folded == true, open: false)
        }
        withAnimation(reduceMotion ? nil : .default) { proxy.scrollTo("head:\(id)", anchor: .top) }
    }

    /// A drag left a row in a run of sections (native-list-move): in its own section the new order,
    /// in another the section with its new neighbours goes to the web app; above the first heading
    /// the row goes back.
    private func carry(_ items: [ListItem], from: IndexSet, to: Int) {
        guard let at = from.first, case .row(let r, let section, _, _, _, _)? = items.indices.contains(at) ? items[at] : nil else { return }
        // `to` counts the places before the row moved; once it is out, one fewer below it.
        guard let landed = ListModel.landed(items, from: at, to: to > at ? to - 1 : to) else { return }
        if landed.section == section {
            let own = items.compactMap { x -> String? in if case .row(let o, let s, _, _, _, _) = x, s == section { return o.id } else { return nil } }
            guard landed.ids != own else { return }
        }
        playHaptic("tick")
        surface.reorder(section: landed.section, ids: landed.ids, id: r.id, across: landed.section != section)
    }

    /// A drag left a row in its section's run: the new order goes to the web app.
    private func drop(section: String, ids: [String], from: IndexSet, to: Int) {
        guard let at = from.first, at < ids.count else { return }
        let id = ids[at]
        var next = ids
        next.move(fromOffsets: from, toOffset: to)
        guard next != ids else { return }
        playHaptic("tick")
        surface.reorder(section: section, ids: next, id: id)
    }
}

/// The keys a focused native row acts on itself, beyond Return and the arrows (native-tablet-ios D4):
/// Space completes, Delete deletes. Every other key goes on to the web app's shortcuts.
struct RowKeys: ViewModifier {
    let complete: (() -> Void)?
    let delete: (() -> Void)?

    func body(content: Content) -> some View {
        // An iPad, where a hardware keyboard is at home; an iPhone's rows keep their taps as they are.
        if #available(iOS 17, *), UIDevice.current.userInterfaceIdiom == .pad {
            content
                .focusable()
                .onKeyPress(keys: [.space, .delete, .deleteForward], phases: .down) { press in
                    guard press.modifiers.isEmpty else { return .ignored }
                    let act = press.key == .space ? complete : delete
                    guard let act else { return .ignored }
                    act()
                    return .handled
                }
        } else {
            content
        }
    }
}

/// Where the large title's bottom is, in the list's space.
private struct TitleBottom: PreferenceKey {
    static var defaultValue: CGFloat = .infinity
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

private extension View {
    /// A part of the list that is not a row: no separator, no fill, inside the page's gutter.
    func plainRow(insets: EdgeInsets = EdgeInsets(top: 0, leading: Tokens.Space.pageGutter, bottom: 0, trailing: Tokens.Space.pageGutter)) -> some View {
        listRowInsets(insets)
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }
}
/// A project's card on the native Projects tab (native-projects D1, "A · Carte, come oggi"), drawn
/// as the web card (`PhoneProjects.tsx`): the colour mark, the name and "2 of 7" on one line, the
/// progress in segments in the project's colour, and the next task. A pin when it is in the
/// sidebar; a hold offers the card's menu. Every word comes from the view.
struct ProjectCardView: View {
    let card: ShellProjectCard
    let onOpen: () -> Void
    let onPick: (ShellProjectAction) -> Void
    @Environment(\.kit) private var kit
    @Environment(\.dynamicTypeSize) private var size

    /// More tasks than this draw the bar as this many segments, filled by share (as the web card).
    static let segments = 10

    var body: some View {
        Button(action: onOpen) {
            VStack(alignment: .leading, spacing: 12) {
                // At the accessibility text sizes the name takes the line and the count goes under it,
                // where side by side both were cut ("Groceri… 5 open tas…").
                if size.isAccessibilitySize {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack(spacing: 10) { name.lineLimit(3) }
                        count
                    }
                } else {
                    HStack(spacing: 10) {
                        name.lineLimit(1)
                        Spacer(minLength: 0)
                        count
                    }
                }
                if let done = card.done, let total = card.total, total > 0 {
                    bar(done: done, total: total)
                }
                if let next = card.next {
                    HStack(spacing: 6) {
                        Image(systemName: "arrow.forward").font(.system(size: 10, weight: .semibold)).foregroundColor(kit.color("faint"))
                        Text(next).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("muted")).lineLimit(1)
                    }
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard).fill(kit.color(kit.dark ? "raised" : "surface")))
            .overlay(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard).stroke(kit.color("border"), lineWidth: 1))
            .contentShape(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard))
        }
        .buttonStyle(.plain)
        .contextMenu {
            ForEach(card.menu, id: \.id) { a in
                Button(role: a.destructive == true ? .destructive : nil) { onPick(a) } label: { Text(a.label) }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(card.a11y)
        .accessibilityAddTraits(.isButton)
        .accessibilityActions {
            ForEach(card.menu, id: \.id) { a in Button(a.label) { onPick(a) } }
        }
    }

    @ViewBuilder private var name: some View {
        Circle().fill(ListLook.hue(card.mark) ?? kit.color("faint")).frame(width: 10, height: 10)
        Text(card.name).kitFont(Tokens.TypeScale.prose, weight: 600).foregroundColor(kit.color("textStrong"))
        if card.favourite == true {
            Image(systemName: "pin.fill").font(.system(size: 11)).foregroundColor(kit.color("muted"))
        }
    }

    @ViewBuilder private var count: some View {
        if let count = card.count {
            Text(count).kitFont(Tokens.TypeScale.meta, tabular: true).foregroundColor(kit.color("faint")).lineLimit(1)
        }
    }

    private func bar(done: Int, total: Int) -> some View {
        let n = min(total, Self.segments)
        let filled = total > Self.segments ? Int((Double(done) / Double(total) * Double(Self.segments)).rounded()) : done
        let hue = ListLook.hue(card.mark) ?? kit.color("accent")
        return HStack(spacing: 4) {
            ForEach(0..<n, id: \.self) { i in
                Capsule().fill(i < filled ? hue : kit.color("sunken")).frame(height: 6)
            }
        }
        .accessibilityHidden(true)
    }
}

/// The places above the project cards (Notes, Habits, Calendar), as the web's tiles: three across,
/// each its icon over its name, only those whose feature is on.
struct PlaceTiles: View {
    let places: [ShellListPlace]
    let onOpen: (ShellListPlace) -> Void
    @Environment(\.kit) private var kit
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        // At the accessibility text sizes a third of the width cuts the names ("Calen…"): one a line.
        if size.isAccessibilitySize {
            VStack(spacing: 12) { ForEach(places, id: \.id) { tile($0) } }
        } else {
            HStack(spacing: 12) {
                ForEach(places, id: \.id) { tile($0) }
                // Fewer than three keep a third of the width each, as the web's grid.
                ForEach(places.count..<max(places.count, 3), id: \.self) { _ in Color.clear.frame(maxWidth: .infinity, maxHeight: 1) }
            }
        }
    }

    private func tile(_ p: ShellListPlace) -> some View {
        Button { onOpen(p) } label: {
            VStack(alignment: .leading, spacing: 8) {
                Image(systemName: PlaceRow.symbols[p.icon ?? ""] ?? "square.grid.2x2").font(.system(size: 16)).foregroundColor(kit.color("muted"))
                Text(p.label).kitFont(Tokens.TypeScale.prose, weight: 500).foregroundColor(kit.color("textStrong")).lineLimit(1).minimumScaleFactor(0.8)
            }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard).fill(kit.color(kit.dark ? "raised" : "surface")))
            .overlay(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard).stroke(kit.color("border"), lineWidth: 1))
            .contentShape(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(p.label)
    }
}

/// New project under the cards: a dashed outline the width of a card, as on the web.
struct NewProjectRow: View {
    let label: String
    let onCreate: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        Button(action: onCreate) {
            HStack(spacing: 8) {
                Image(systemName: "plus").font(.system(size: 14, weight: .medium))
                Text(label).kitFont(Tokens.TypeScale.prose)
            }
            .foregroundColor(kit.color("muted"))
            .frame(maxWidth: .infinity, minHeight: 56)
            .overlay(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard).stroke(kit.color("border"), style: StrokeStyle(lineWidth: 1, dash: [5, 4])))
            .contentShape(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard))
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("projects-new-row")
    }
}

/// A place under the project cards (Notes, Habits, Calendar): its icon, its name and a chevron.
struct PlaceRow: View {
    let place: ShellListPlace
    let onOpen: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        Button(action: onOpen) {
            HStack(spacing: 12) {
                Image(systemName: Self.symbols[place.icon ?? ""] ?? "square.grid.2x2").font(.system(size: 15)).foregroundColor(kit.color("muted"))
                    .frame(width: 24)
                Text(place.label).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("textStrong"))
                Spacer(minLength: 0)
                Chevron(role: "faint")
            }
            .frame(minHeight: Tokens.Size.hitTarget)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    /// The SF Symbols for the view's Lucide icon names.
    static let symbols: [String: String] = ["notebook-pen": "note.text", "leaf": "leaf", "calendar-days": "calendar"]
}
#endif
