import Foundation

/// The iPad's native sidebar (native-tablet-ios D2, a port of the Android `SidebarSurface`): it
/// follows the web app's `sidebar` view while shown, opens an entry's route, and folds a group or a
/// parent project through the `task` intent with route `sidebar`, shown at once until the next view
/// says so. It decides nothing: every entry, word and count comes from the view.
@MainActor
final class SidebarSurface: ObservableObject {
    static let viewName = "sidebar"
    static let route = "sidebar"

    @Published private(set) var view: ShellSidebarView?
    /// The web app has no `sidebar` view (an older server): the frame keeps the phone's rules.
    @Published private(set) var unavailable = false
    /// Folds made here, by group id or `project:<id>`, until a view shows them (true: folded).
    @Published private(set) var folds: [String: Bool] = [:]
    /// The view arrived or the web app refused it.
    var changed: () -> Void = {}
    /// An entry's route is about to open.
    var opening: (String) -> Void = { _ in }

    private var channel: SurfaceChannel?
    private var sub: String?

    func attach(_ ch: SurfaceChannel?) {
        if ch === channel { return }
        stop()
        channel = ch
        view = nil
        unavailable = false
    }

    func start() {
        guard let ch = channel, sub == nil else { return }
        sub = ch.subscribe(Self.viewName, onFailed: { [weak self] _ in
            guard let self else { return }
            self.sub = nil
            self.unavailable = true
            self.changed()
        }) { [weak self] d in self?.received(d) }
    }

    func stop() {
        if let sub { channel?.unsubscribe(sub) }
        sub = nil
    }

    func received(_ d: ContractRaw) {
        guard let v = try? d.decode(ShellSidebarView.self) else { return }
        var shown: [String: Bool] = [:]
        for g in v.groups {
            if let f = g.folded { shown[g.id] = f }
            for e in g.entries { if let f = e.folded { shown[e.id] = f } }
        }
        folds = folds.filter { shown[$0.key] != $0.value }
        view = v
        changed()
    }

    /// Whether the group or project `id` shows folded now: the local fold first, then the view's.
    func folded(_ id: String, view viewFolded: Bool?) -> Bool { folds[id] ?? (viewFolded == true) }

    /// Folds or opens the group or parent project `id` (`project:<id>` for a project).
    func toggle(_ id: String, view viewFolded: Bool?) {
        let fold = !folded(id, view: viewFolded)
        folds[id] = fold
        let task = ShellTaskIntent(action: "fold", ids: [], section: id, open: !fold, route: Self.route)
        guard let args = try? ContractRaw(encoding: task) else { return }
        channel?.intent(ListSurface.task, args: args) { _ in }
    }

    func open(_ route: String) {
        opening(route)
        guard let args = try? ContractRaw(encoding: ShellNavigate(route: route)) else { return }
        channel?.intent(ListSurface.navigate, args: args) { _ in }
    }

    /// The entries of a group without the children of a parent folded on this device.
    func visible(_ entries: [ShellSidebarEntry]) -> [ShellSidebarEntry] {
        var out: [ShellSidebarEntry] = []
        var hideBelow = Int.max
        for e in entries {
            let depth = e.depth ?? 0
            if depth > hideBelow { continue }
            hideBelow = .max
            out.append(e)
            if e.folded != nil && folded(e.id, view: e.folded) { hideBelow = depth }
        }
        return out
    }
}

/// The tablet layout's widths (native-tablet-ios D1, the Android `NavStack.tablet` and `SidebarScreen`'s):
/// the same numbers as the web app's tablet layout, so a pane never moves when the setting changes.
enum TabletLayout {
    static let from: Double = 600
    static let detailFrom: Double = 900
    static let sidebar: Double = 280
    static let rail: Double = 72
    static let listMin: Double = 400

    /// The frame draws the tablet layout: the setting on, the server's pages, a window 600 pt or wider.
    static func tablet(setting: Bool, width: Double, onServerPage: Bool) -> Bool {
        setting && onServerPage && width >= from
    }

    /// The sidebar's width: the full column, or its rail when the list would keep less than `listMin`.
    static func sidebarWidth(_ width: Double) -> Double { width - sidebar < listMin ? rail : sidebar }

    /// The list's width beside the detail pane, in a content area `content` wide.
    static func listWidth(_ content: Double) -> Double { max(listMin, (content * 2 / 5).rounded(.down)) }
}

#if canImport(UIKit)
import SwiftUI

/// The sidebar (native-tablet-ios D2): the add button, the destinations, then the groups (More,
/// Favourites, Projects, Labels, Views) with their folds, and the menu's entries at the end. As a
/// `rail` only the destinations show, as their first letter. Every word comes from the view.
struct SidebarScreen: View {
    @ObservedObject var surface: SidebarSurface
    let rail: Bool
    let addLabel: LocalizedStringKey
    let onAdd: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button(action: onAdd) {
                HStack(spacing: 8) {
                    Image(systemName: "plus").font(.system(size: 12, weight: .bold)).foregroundColor(kit.color("onAccent"))
                        .frame(width: 22, height: 22).background(Circle().fill(kit.color("accent")))
                    if !rail { Text(addLabel).kitFont(Tokens.TypeScale.body, weight: 500).foregroundColor(kit.color("accentText")) }
                }
                .frame(maxWidth: .infinity, minHeight: Tokens.Size.hitTarget, alignment: .leading)
                .padding(.horizontal, 8)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text(addLabel))
            if let v = surface.view {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 1) {
                        ForEach(v.destinations, id: \.id) { e in entry(e, selected: v.selected == e.route) }
                        if !rail {
                            ForEach(v.groups, id: \.id) { g in
                                let folded = surface.folded(g.id, view: g.folded)
                                header(g.title, foldable: g.folded != nil, folded: folded) { surface.toggle(g.id, view: g.folded) }
                                if !folded {
                                    ForEach(surface.visible(g.entries), id: \.id) { e in entry(e, selected: v.selected == e.route) }
                                }
                            }
                            Color.clear.frame(height: 12)
                            ForEach(v.menu, id: \.id) { e in entry(e, selected: v.selected == e.route) }
                        }
                    }
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, rail ? 8 : 12)
        .padding(.vertical, 8)
        .frame(maxHeight: .infinity, alignment: .top)
        .background(kit.color("canvas").ignoresSafeArea())
    }

    private func header(_ title: String, foldable: Bool, folded: Bool, toggle: @escaping () -> Void) -> some View {
        HStack {
            Text(title).kitFont(Tokens.TypeScale.meta, weight: 500).foregroundColor(kit.color("muted")).lineLimit(1)
            Spacer(minLength: 0)
            if foldable { Image(systemName: folded ? "chevron.right" : "chevron.down").font(.system(size: 10)).foregroundColor(kit.color("faint")) }
        }
        .frame(minHeight: 36)
        .padding(.top, 8)
        .padding(.horizontal, 8)
        .contentShape(Rectangle())
        .onTapGesture { if foldable { toggle() } }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(foldable ? [.isHeader, .isButton] : .isHeader)
    }

    private func entry(_ e: ShellSidebarEntry, selected: Bool) -> some View {
        let indent = CGFloat(12 * (e.depth ?? 0))
        let folds = e.folded != nil
        let folded = surface.folded(e.id, view: e.folded)
        return HStack(spacing: 8) {
            if let hue = ListLook.hue(e.hue) { Circle().fill(hue).frame(width: 8, height: 8) }
            if rail {
                Text(String(e.title.prefix(1))).kitFont(Tokens.TypeScale.body).foregroundColor(kit.color(selected ? "textStrong" : "text"))
                    .frame(width: 24, alignment: .leading)
            } else {
                Text(e.title).kitFont(Tokens.TypeScale.body, weight: selected ? 500 : 400)
                    .foregroundColor(kit.color(selected ? "textStrong" : "text")).lineLimit(1)
                Spacer(minLength: 0)
                if let c = e.count, c > 0 { Text("\(c)").kitFont(Tokens.TypeScale.meta, tabular: true).foregroundColor(kit.color("faint")) }
                if folds {
                    Button { surface.toggle(e.id, view: e.folded) } label: {
                        Image(systemName: folded ? "chevron.right" : "chevron.down").font(.system(size: 10)).foregroundColor(kit.color("faint"))
                            .frame(width: 28, height: 28).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(.leading, 8 + indent)
        .padding(.trailing, 8)
        .frame(maxWidth: .infinity, minHeight: Tokens.Size.rowTouch, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Tokens.Radius.control).fill(kit.color(selected ? "selected" : "canvas")))
        .contentShape(Rectangle())
        .onTapGesture { surface.open(e.route) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(e.a11y)
        .accessibilityAddTraits(selected ? [.isButton, .isSelected] : .isButton)
        .accessibilityAction { surface.open(e.route) }
    }
}
#endif
