import SwiftUI

/// A project in its Board layout on a phone (native-board D2): the view's sections are its
/// columns, side by side, most of the screen wide and snapping, each with its own cards that
/// scroll on their own. A card opens and completes as a list's row does; its hold menu has the
/// row's actions. A column's heading has its count, its menu and its add.
struct BoardColumns: View {
    let view: ShellListView
    @ObservedObject var surface: ListSurface
    var bottom: CGFloat = 0
    @Environment(\.kit) private var kit
    /// The column a dragged card is over, lit while it is (native-board D3).
    @State private var over: String?

    /// A column's share of the screen, as the web board's on a phone (sections-and-boards "Board on a phone").
    static let share: CGFloat = 0.88

    var body: some View {
        GeometryReader { g in
            let width = min(g.size.width * Self.share, 420)
            VStack(alignment: .leading, spacing: 0) {
                PageTitle(title: view.title, lead: view.subtitle, mark: ListLook.hue(view.mark))
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(alignment: .top, spacing: 12) {
                        ForEach(view.sections, id: \.id) { s in
                            column(s).frame(width: width, height: g.size.height)
                        }
                        // Add a section, as the web board's last column, while the menu offers it.
                        if let add = view.menu.first(where: { $0.id == "add-section" }) {
                            addSection(add).frame(width: width)
                        }
                    }
                    .padding(.horizontal, Tokens.Space.pageGutter)
                    .modifier(SnapTargets())
                }
                .modifier(SnapScroll())
            }
        }
    }

    private func column(_ s: ShellListSection) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            heading(s)
            ScrollView(.vertical, showsIndicators: false) {
                LazyVStack(spacing: 8) {
                    ForEach(s.rows, id: \.id) { r in card(r, section: s.id) }
                    if let more = s.more, more > 0 {
                        KitTextButton(label: ListLook.more(view.words, more)) { surface.open(surface.route ?? "/today") }
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    // Room under the last card for the tab bar and the toast.
                    Color.clear.frame(height: bottom + 160).accessibilityHidden(true)
                }
            }
            .refreshable { await surface.syncNow() }
        }
        .background(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard).fill(kit.color("selected")).opacity(over == s.id ? 1 : 0).padding(-4))
        .modifier(CardDrop(enabled: s.across == true) { id in drop(id, into: s) } targeted: { on in over = on ? s.id : (over == s.id ? nil : over) })
        .accessibilityElement(children: .contain)
    }

    /// A card dropped on a column: it goes last there, written as the web board's drop into that section.
    private func drop(_ id: String, into s: ShellListSection) {
        let ids = s.rows.map(\.id).filter { $0 != id } + [id]
        playHaptic("tick")
        surface.reorder(section: s.id, ids: ids, id: id, across: true)
    }

    private func addSection(_ add: ShellRowAction) -> some View {
        Button { surface.act(add) } label: {
            HStack(spacing: 8) {
                Image(systemName: "plus").font(.system(size: 15, weight: .medium))
                Text(add.label).kitFont(Tokens.TypeScale.meta, weight: 500)
                Spacer(minLength: 0)
            }
            .foregroundColor(kit.color("muted"))
            .padding(.horizontal, 14)
            .frame(minHeight: Tokens.Size.hitTarget + 8)
            .background(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard).strokeBorder(kit.color("border"), style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.top, Tokens.Size.hitTarget + 4)
    }

    private func heading(_ s: ShellListSection) -> some View {
        HStack(spacing: 8) {
            HStack(spacing: 8) {
                Text(s.title ?? "").kitFont(Tokens.TypeScale.meta, weight: 600).foregroundColor(kit.color("textStrong")).lineLimit(1)
                if let n = s.count {
                    Text("\(n)").kitFont(Tokens.TypeScale.hint, tabular: true).foregroundColor(kit.color("muted"))
                        .padding(.horizontal, 7).frame(minHeight: 18).background(Capsule().fill(kit.color("selected")))
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(s.a11y ?? s.title ?? "")
            .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            if let menu = s.menu {
                HeaderButton(icon: "ellipsis", label: menu.label) { surface.act(menu) }
            }
            if let add = surface.addWanted, let label = s.add {
                HeaderButton(icon: "plus", label: label) { add(s.id) }
            }
        }
        .padding(.leading, 4)
        .frame(minHeight: Tokens.Size.hitTarget)
    }

    private func card(_ r: ShellRowView, section: String) -> some View {
        let complete = r.actions.first { $0.id == "complete" }
        return TaskRow(
            row: ListLook.rowModel(r),
            onCheck: { ask in
                let id = ask == .complete ? "complete" : "reopen"
                if let a = r.actions.first(where: { $0.id == id }) ?? complete { surface.act(a, section: section) }
            },
            onOpen: { surface.openRow(r) },
            onAction: { id in if let a = r.actions.first(where: { $0.id == id }) { surface.act(a, section: section) } }
        )
        .background(RowCard(first: true, last: true, indent: 0, selected: r.route == surface.openRoute))
        .modifier(CardDrag(id: r.id, enabled: view.sections.contains { $0.across == true }))
        .contextMenu {
            ForEach(r.actions, id: \.id) { a in
                Button(role: a.destructive == true ? .destructive : nil) { surface.act(a, section: section) } label: { Text(a.label) }
            }
        }
    }
}

/// Columns snap to the leading edge where the system can (iOS 17); before, the board scrolls freely.
private struct SnapScroll: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 17, *) { content.scrollTargetBehavior(.viewAligned) } else { content }
    }
}

private struct SnapTargets: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 17, *) { content.scrollTargetLayout() } else { content }
    }
}

/// A card lifts to move to another column where the board takes one (native-board D3).
private struct CardDrag: ViewModifier {
    let id: String
    let enabled: Bool
    func body(content: Content) -> some View {
        if enabled { content.draggable(id) } else { content }
    }
}

private struct CardDrop: ViewModifier {
    let enabled: Bool
    let onDrop: (String) -> Void
    let targeted: (Bool) -> Void
    init(enabled: Bool, onDrop: @escaping (String) -> Void, targeted: @escaping (Bool) -> Void) {
        self.enabled = enabled
        self.onDrop = onDrop
        self.targeted = targeted
    }
    func body(content: Content) -> some View {
        if enabled {
            content.dropDestination(for: String.self) { ids, _ in
                guard let id = ids.first else { return false }
                onDrop(id)
                return true
            } isTargeted: { targeted($0) }
        } else { content }
    }
}
