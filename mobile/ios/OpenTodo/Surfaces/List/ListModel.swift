import Foundation

/// What a native list draws, one item at a time, from the web app's `today` or `list` view
/// (native-today-ios D1, the Android `ListItem`): the tiles, Upcoming's week, the cards before the
/// list, each section's heading, events and rows, the empty state and the cards after the list.
/// Every word comes from the view; this only orders the parts and keeps their keys stable, so the
/// lazy stack animates moves, not redraws.
enum ListItem: Identifiable, Equatable {
    case tiles([ShellListTile])
    /// Upcoming's week.
    case strip([ShellListStripDay])
    /// A day's calendar events, above its rows.
    case events(section: String, [ShellListEvent])
    case card(ShellListCard)
    case heading(ShellListSection, open: Bool)
    /// A row; `first` and `last` in its section, where its group's card rounds its corners; `open`
    /// whether a parent's subtasks show (nil: it has none to fold).
    case row(ShellRowView, section: String, reorderable: Bool, first: Bool, last: Bool, open: Bool?)
    case more(section: String, count: Int)
    case hint(section: String, String)
    case empty(ShellListEmpty)

    var id: String {
        switch self {
        case .tiles: return "tiles"
        case .strip: return "strip"
        case .events(let s, _): return "events:\(s)"
        case .card(let c): return "card:\(c.kind):\(c.title)"
        case .heading(let s, _): return "head:\(s.id)"
        case .row(let r, _, _, _, _, _): return "row:\(r.id)"
        case .more(let s, _): return "more:\(s)"
        case .hint(let s, _): return "hint:\(s)"
        case .empty: return "empty"
        }
    }
}

/// The items as the list draws them: each a part on its own, or a section's run of rows, which
/// a drag reorders among themselves.
enum ListBlock: Identifiable, Equatable {
    case item(ListItem)
    case rows(section: String, reorderable: Bool, [ListItem])

    var id: String {
        switch self {
        case .item(let i): return i.id
        case .rows(let s, _, _): return "rows:\(s)"
        }
    }

    /// The row ids of a run, in order.
    var rowIds: [String] {
        guard case .rows(_, _, let items) = self else { return [] }
        return items.compactMap { if case .row(let r, _, _, _, _, _) = $0 { return r.id } else { return nil } }
    }
}

enum ListModel {
    /// The blocks of `items`: the rows of a section together, everything else on its own.
    static func blocks(_ items: [ListItem]) -> [ListBlock] {
        var out: [ListBlock] = []
        for item in items {
            guard case .row(_, let section, let reorderable, _, _, _) = item else {
                out.append(.item(item))
                continue
            }
            if case .rows(let s, let r, var run)? = out.last, s == section {
                run.append(item)
                out[out.count - 1] = .rows(section: s, reorderable: r, run)
            } else {
                out.append(.rows(section: section, reorderable: reorderable, [item]))
            }
        }
        return out
    }

    static let briefing = "briefing"
    private static let leaving: Set<String> = ["complete", "delete", "reschedule", "clear-date"]

    /// The items of `view`. `opened` holds the folded sections the person opened on this device and
    /// `closed` the open ones they folded; `hidden` the rows the overlay keeps out until the view
    /// agrees; `rowFolds` the parents folded (false) or opened (true) here until the view agrees, a
    /// folded one's subtasks left out. A locked view draws nothing but its title.
    static func items(
        _ view: ShellListView,
        opened: Set<String> = [],
        closed: Set<String> = [],
        order: [String: [String]] = [:],
        rowFolds: [String: Bool] = [:],
        hidden: (String, String) -> Bool = { _, _ in false }
    ) -> [ListItem] {
        if view.locked { return [] }
        var out: [ListItem] = []
        // The briefing is the header's line on the phone, above the tiles.
        let before = view.cards.filter { $0.end != true }
        before.filter { $0.kind == briefing }.forEach { out.append(.card($0)) }
        if !view.tiles.isEmpty { out.append(.tiles(view.tiles)) }
        if let strip = view.strip, !strip.isEmpty { out.append(.strip(strip)) }
        before.filter { $0.kind != briefing }.forEach { out.append(.card($0)) }
        for s in view.sections {
            let rows = unfolded(reordered(s.rows.filter { !hidden($0.id, s.id) }, order[s.id]), rowFolds)
            let open = s.folded == true ? opened.contains(s.id) : !closed.contains(s.id)
            if s.title != nil { out.append(.heading(s, open: open)) }
            if !open { continue }
            if let hint = s.hint { out.append(.hint(section: s.id, hint)) }
            if let events = s.events, !events.isEmpty { out.append(.events(section: s.id, events)) }
            for (i, r) in rows.enumerated() {
                out.append(.row(r, section: s.id, reorderable: s.reorderable, first: i == 0, last: i == rows.count - 1,
                                open: r.fold.map { rowFolds[r.id] ?? $0.open }))
            }
            if let more = s.more, more > 0 { out.append(.more(section: s.id, count: more)) }
        }
        if let empty = view.empty { out.append(.empty(empty)) }
        view.cards.filter { $0.end == true }.forEach { out.append(.card($0)) }
        // Keys stay unique, as the lazy stack needs: a repeated card or row keeps its first place.
        var seen = Set<String>()
        return out.filter { seen.insert($0.id).inserted }
    }

    /// The rows without the subtasks of a parent folded here: the rows after it that are deeper.
    private static func unfolded(_ rows: [ShellRowView], _ rowFolds: [String: Bool]) -> [ShellRowView] {
        guard rowFolds.values.contains(false) else { return rows }
        var under: Int?
        return rows.filter { r in
            let depth = r.depth ?? 0
            let inside = under.map { depth > $0 } ?? false
            if !inside { under = rowFolds[r.id] == false ? depth : nil }
            return !inside
        }
    }

    /// A section's rows in the order a drag left them, until the view says it (rows it does not name keep their place after).
    private static func reordered(_ rows: [ShellRowView], _ order: [String]?) -> [ShellRowView] {
        guard let order else { return rows }
        var at: [String: Int] = [:]
        for (i, id) in order.enumerated() where at[id] == nil { at[id] = i }
        return rows.enumerated().sorted { a, b in
            let x = at[a.element.id] ?? Int.max, y = at[b.element.id] ?? Int.max
            return x != y ? x < y : a.offset < b.offset
        }.map(\.element)
    }

    /// The order of `ids` after the row `id` moved `steps` places (down when positive), clamped to
    /// the section; nil when it does not move.
    static func moved(_ ids: [String], id: String, steps: Int) -> [String]? {
        guard let from = ids.firstIndex(of: id) else { return nil }
        let to = min(max(from + steps, 0), ids.count - 1)
        if to == from { return nil }
        var out = ids
        out.remove(at: from)
        out.insert(id, at: to)
        return out
    }

    /// Whether sending `intent` takes its rows out of the section they are in until the view agrees.
    static func leaves(_ intent: ShellTaskIntent) -> Bool { leaving.contains(intent.action) }
}

/// The optimistic overlay (the Android `Overlay`): a row a person completed, deleted or moved
/// leaves its section at once, before the web app's view says so. The overlay drops an entry when
/// a view no longer lists the row in that section (confirmed), when the intent failed
/// (contradicted: the row comes back), or after `restore` (timed out: the view is the truth).
final class ListOverlay {
    /// A row the view still lists after this long comes back.
    static let restore: TimeInterval = 10

    private struct Entry {
        let section: String
        let at: TimeInterval
        let sent: String
    }

    private let now: () -> TimeInterval
    private var hidden: [String: Entry] = [:]

    init(now: @escaping () -> TimeInterval) { self.now = now }

    var count: Int { hidden.count }

    /// Rows hidden now, for the list.
    func hides(_ id: String, section: String) -> Bool {
        guard let e = hidden[id] else { return false }
        return e.section == section && now() - e.at < Self.restore
    }

    /// Takes `ids` out of `section` for intent `token` (an id the caller chooses per send).
    func hide(_ ids: [String], section: String, token: String) {
        let at = now()
        for id in ids { hidden[id] = Entry(section: section, at: at, sent: token) }
    }

    /// The web app refused intent `token`: its rows come back.
    func failed(_ token: String) {
        hidden = hidden.filter { $0.value.sent != token }
    }

    /// A new view: rows it no longer lists in their section are confirmed; old entries time out.
    func viewed(_ view: ShellListView) {
        let t = now()
        var listed: [String: Set<String>] = [:]
        for s in view.sections { for r in s.rows { listed[r.id, default: []].insert(s.id) } }
        hidden = hidden.filter { id, e in t - e.at < Self.restore && listed[id]?.contains(e.section) == true }
    }

    /// Drops what timed out; true when a row came back (the list draws again).
    func expire() -> Bool {
        let t = now()
        let before = hidden.count
        hidden = hidden.filter { t - $0.value.at < Self.restore }
        return hidden.count != before
    }
}
