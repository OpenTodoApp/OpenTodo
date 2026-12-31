#if canImport(UIKit)
import SwiftUI

/*
 * The parts of the phone's Today drawn natively (native-today-ios D2, the Android `TodayParts`):
 * the glance as a bento of cards, each group's heading with its fold and its actions, the cards
 * that stay web, a day's events and the header's buttons. Every word comes from the view; only
 * the drawing is here.
 */

enum ListLook {
    /// Above this text size the glance's cards stack, each the width of the page.
    static let stackSize: DynamicTypeSize = .xxLarge

    /// The phone's card fill: the surface, raised in the dark (`bg-surface dark:bg-raised`).
    static func card(_ kit: KitValues) -> Color { kit.color(kit.dark ? "raised" : "surface") }

    /// A tone's role.
    static func role(_ tone: ShellListTone?) -> String {
        switch tone {
        case .danger: return "danger"
        case .accent: return "accent"
        default: return "muted"
        }
    }

    /// A list's `#rrggbb` colour (`hue`), or nil for the accent.
    static func hue(_ hex: String?) -> Color? {
        guard let hex, hex.count == 7, hex.hasPrefix("#"), let v = UInt32(hex.dropFirst(), radix: 16) else { return nil }
        return Color(rgba: v << 8 | 0xFF)
    }

    /// The row as the kit draws it, from the view's row.
    static func rowModel(_ row: ShellRowView) -> RowModel {
        RowModel(
            id: row.id, title: row.title, priority: row.priority, done: row.done, wontDo: row.wontDo == true, waiting: row.waiting == true,
            facts: row.facts.map { RowFact(id: $0.kind, text: $0.text, tone: $0.tone?.rawValue, mark: nil) },
            accessibleName: row.a11y,
            checkLabel: row.actions.first { $0.id == (row.done ? "reopen" : "complete") }?.label
                ?? row.actions.first { $0.id == "complete" }?.label ?? "",
            actions: row.actions.map { RowAction(id: $0.id, label: $0.label) },
            readOnly: row.contextual == true || row.actions.isEmpty,
            detailed: row.detailed == true,
            fullTitle: row.fullTitle == true,
            notes: row.notes
        )
    }

    /// The `more` words with their count.
    static func more(_ words: ShellListWords, _ count: Int) -> String {
        words.more.replacingOccurrences(of: "{count}", with: "\(count)")
    }
}

/// Today at a glance (TodayGlance): Up next the wide card on top, its time large, how soon and its
/// title; under it Done today with its ring, and Late in the danger tone. Either of the two takes
/// the whole row when the other is not there.
struct Glance: View {
    let tiles: [ShellListTile]
    let onTap: (ShellListTile) -> Void
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let stacked = size >= ListLook.stackSize
        let next = tiles.first { $0.kind == "next" }
        let rest = tiles.filter { $0.kind != "next" }
        VStack(spacing: 10) {
            if let next { NextCard(tile: next, stacked: stacked) { onTap(next) } }
            if stacked || rest.count < 2 {
                ForEach(rest, id: \.kind) { t in SmallCard(tile: t) { onTap(t) } }
            } else {
                // Side by side only while each card fits its half whole; else one under the other (#4199).
                HalvesOrStack(spacing: 10) {
                    ForEach(rest, id: \.kind) { t in SmallCard(tile: t) { onTap(t) } }
                }
            }
        }
        .padding(.bottom, 6)
    }
}

/// Cards side by side in equal halves when each one's ideal width fits its half, else stacked (#4199):
/// the choice follows the width the list has, so a narrow window or a Duo's outer display never cuts a count.
struct HalvesOrStack: Layout {
    var spacing: CGFloat = 10

    /// Whether `ideals` fit side by side in `width`, each in an equal share.
    static func fits(_ ideals: [CGFloat], width: CGFloat, spacing: CGFloat) -> Bool {
        guard ideals.count > 1 else { return true }
        let half = (width - spacing * CGFloat(ideals.count - 1)) / CGFloat(ideals.count)
        return ideals.allSatisfy { $0 <= half }
    }

    private func row(_ proposal: ProposedViewSize, _ subviews: Subviews) -> Bool {
        guard let width = proposal.width, width.isFinite else { return true }
        return Self.fits(subviews.map { $0.sizeThatFits(.unspecified).width }, width: width, spacing: spacing)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? subviews.map { $0.sizeThatFits(.unspecified).width }.reduce(0, +)
        if row(proposal, subviews) {
            let share = (width - spacing * CGFloat(max(subviews.count - 1, 0))) / CGFloat(max(subviews.count, 1))
            let height = subviews.map { $0.sizeThatFits(ProposedViewSize(width: share, height: nil)).height }.max() ?? 0
            return CGSize(width: width, height: height)
        }
        let heights = subviews.map { $0.sizeThatFits(ProposedViewSize(width: width, height: nil)).height }
        return CGSize(width: width, height: heights.reduce(0, +) + spacing * CGFloat(max(heights.count - 1, 0)))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        if row(ProposedViewSize(width: bounds.width, height: nil), subviews) {
            let share = (bounds.width - spacing * CGFloat(max(subviews.count - 1, 0))) / CGFloat(max(subviews.count, 1))
            let size = ProposedViewSize(width: share, height: bounds.height)
            for (i, v) in subviews.enumerated() {
                v.place(at: CGPoint(x: bounds.minX + CGFloat(i) * (share + spacing), y: bounds.minY), proposal: size)
            }
        } else {
            var y = bounds.minY
            for v in subviews {
                let h = v.sizeThatFits(ProposedViewSize(width: bounds.width, height: nil)).height
                v.place(at: CGPoint(x: bounds.minX, y: y), proposal: ProposedViewSize(width: bounds.width, height: h))
                y += h + spacing
            }
        }
    }
}

/// A glance card's frame: the card's fill and shadow, a button when it opens something, read as the view words it.
private struct GlanceCard<Content: View>: View {
    let tile: ShellListTile
    let tappable: Bool
    let fill: LinearGradient
    let onTap: () -> Void
    @ViewBuilder var content: () -> Content
    @Environment(\.kit) private var kit

    var body: some View {
        let card = content()
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard, style: .continuous).fill(fill)
                .shadow(color: kit.color("scrim").opacity(0.25), radius: 2, y: 1))
            .contentShape(RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard, style: .continuous))
        Group {
            if tappable {
                Button(action: onTap) { card }.buttonStyle(CardPress())
            } else {
                card
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(tile.a11y)
        .accessibilityAddTraits(tappable ? .isButton : [])
    }
}

/// A card that dims a little while pressed.
private struct CardPress: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.opacity(configuration.isPressed ? 0.7 : 1)
    }
}

/// A card's name above its figure: small capitals.
private struct Kicker: View {
    let text: String
    let role: String
    @Environment(\.kit) private var kit
    @Environment(\.locale) private var locale

    var body: some View {
        Text(text.uppercased(with: locale)).kitFont(Tokens.TypeScale.hint, weight: 600).tracking(0.6)
            .foregroundColor(kit.color(role)).lineLimit(2)
    }
}

private struct NextCard: View {
    let tile: ShellListTile
    let stacked: Bool
    let onTap: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        let card = ListLook.card(kit)
        GlanceCard(tile: tile, tappable: tile.route != nil,
                   fill: LinearGradient(colors: [kit.color("accentSoft"), card, card], startPoint: .top, endPoint: .bottom), onTap: onTap) {
            // At the larger text sizes the title goes under the time, so it keeps its words whole
            // ("Buy paint sampl / es" beside it on a narrow screen).
            if stacked {
                HStack(spacing: 16) {
                    VStack(alignment: .leading, spacing: 8) {
                        lead
                        title.lineLimit(4)
                    }
                    if tile.route != nil { Chevron(role: "faint") }
                }
            } else {
                HStack(spacing: 16) {
                    lead
                    Capsule().fill(kit.color("accent").opacity(0.3)).frame(width: 2).frame(minHeight: 56)
                    title.lineLimit(2)
                    if tile.route != nil { Chevron(role: "faint") }
                }
                .frame(minHeight: 56)
            }
        }
    }

    /// The card's name, the time (or the sun) and how soon.
    private var lead: some View {
        VStack(alignment: .leading, spacing: 2) {
            Kicker(text: tile.label, role: "accent")
            if !tile.value.isEmpty {
                Text(tile.value).kitFont(Tokens.TypeScale.display, tabular: true, relativeTo: .largeTitle)
                    .foregroundColor(kit.color("textStrong")).lineLimit(1)
            } else {
                // No time: the web card's sun badge.
                Image(systemName: "sun.max.fill").font(.system(size: 16, weight: .semibold)).foregroundColor(kit.color("onAccent"))
                    .frame(width: 36, height: 36).background(Circle().fill(kit.color("accent"))).padding(.top, 4)
            }
            if let note = tile.note {
                Text(note).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("muted")).lineLimit(1)
            }
        }
    }

    private var title: some View {
        Text(tile.detail ?? "").kitFont(Tokens.TypeScale.title).foregroundColor(kit.color("textStrong"))
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct SmallCard: View {
    let tile: ShellListTile
    let onTap: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        let late = tile.kind == "late"
        let card = ListLook.card(kit)
        GlanceCard(tile: tile, tappable: tile.route != nil || tile.section != nil,
                   fill: LinearGradient(colors: late ? [kit.color("dangerSoft"), card] : [card, card], startPoint: .top, endPoint: .bottom), onTap: onTap) {
            VStack(alignment: .leading, spacing: 8) {
                Kicker(text: tile.label, role: late ? "danger" : "muted")
                HStack(spacing: 12) {
                    if late {
                        Image(systemName: "exclamationmark.circle").font(.system(size: 20, weight: .semibold)).foregroundColor(kit.color("onAccent"))
                            .frame(width: 48, height: 48).background(Circle().fill(kit.color("danger")))
                        Text(tile.value).kitFont(Tokens.TypeScale.display, tabular: true, relativeTo: .largeTitle).foregroundColor(kit.color("danger")).lineLimit(1)
                            // A long count shrinks before it is cut ("250", not "2…").
                            .minimumScaleFactor(0.5).layoutPriority(1)
                    } else {
                        Ring(done: tile.done ?? 0, total: tile.total ?? 0).frame(width: 48, height: 48)
                        HStack(alignment: .lastTextBaseline, spacing: 0) {
                            Text(tile.total != nil ? "\(tile.done ?? 0)" : tile.value).kitFont(Tokens.TypeScale.display, tabular: true, relativeTo: .largeTitle)
                                .foregroundColor(kit.color("textStrong")).lineLimit(1)
                                .minimumScaleFactor(0.5)
                            if let total = tile.total {
                                Text("/\(total)").kitFont(Tokens.TypeScale.h2, tabular: true).foregroundColor(kit.color("faint")).lineLimit(1)
                            }
                        }
                        // A fraction reads left to right in every language ("1/3", never "/31").
                        .environment(\.layoutDirection, .leftToRight)
                        // The count keeps its room before the note gives up any (#4199).
                        .layoutPriority(1)
                    }
                    Spacer(minLength: 0)
                    if late {
                        Chevron(role: "faint")
                    } else if let note = tile.note {
                        Text(note).kitFont(Tokens.TypeScale.meta, tabular: true).foregroundColor(kit.color("muted")).lineLimit(1)
                    }
                }
            }
            .frame(minHeight: 72, alignment: .top)
        }
    }
}

/// The day's progress (Ring): a faint track and the done share in the accent.
struct Ring: View {
    let done: Int
    let total: Int
    @Environment(\.kit) private var kit

    var body: some View {
        let share = total > 0 ? min(max(Double(done) / Double(total), 0), 1) : 0
        GeometryReader { g in
            let s = min(g.size.width, g.size.height)
            let w = s * 3.5 / 36
            let inset = w / 2 + s * 1.5 / 36
            ZStack {
                Circle().stroke(kit.color("muted").opacity(0.15), lineWidth: w)
                if share > 0 {
                    Circle().trim(from: 0, to: share)
                        .stroke(LinearGradient(colors: [kit.color("accent"), kit.color("info")], startPoint: .topLeading, endPoint: .bottomTrailing),
                                style: StrokeStyle(lineWidth: w, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                }
            }
            .padding(inset)
        }
        .accessibilityHidden(true)
    }
}

/// A chevron pointing right (`chevron-right`), turned down when `down`.
struct Chevron: View {
    var role = "muted"
    var size: CGFloat = 13
    var down = false
    @Environment(\.kit) private var kit
    @Environment(\.layoutDirection) private var direction

    var body: some View {
        // Forward: it points left in a right-to-left language, and turns down the same way.
        Image(systemName: "chevron.forward").font(.system(size: size, weight: .semibold)).foregroundColor(kit.color(role))
            .rotationEffect(.degrees(down ? (direction == .rightToLeft ? -90 : 90) : 0))
            .accessibilityHidden(true)
    }
}

/// A round header button: an icon in the hit target, named for VoiceOver.
struct HeaderButton: View {
    let icon: String
    let label: String
    let action: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 17, weight: .regular)).foregroundColor(kit.color("muted"))
                .frame(width: Tokens.Size.hitTarget, height: Tokens.Size.hitTarget).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}

/// The header's menu (`•••`): the view's actions in the platform's menu, destructive ones in red.
struct ActionsMenu<Label: View>: View {
    let actions: [ShellRowAction]
    let onPick: (ShellRowAction) -> Void
    @ViewBuilder var label: () -> Label

    var body: some View {
        Menu {
            ForEach(actions, id: \.id) { a in
                Button(role: a.destructive == true ? .destructive : nil) { onPick(a) } label: { Text(a.label) }
            }
        } label: { label() }
    }
}

/// The selection's bar (native-list-select): the view's buttons for the ticked rows, each its word,
/// a destructive one in red, on a floating card over the tab bar. Off while nothing is ticked.
struct SelectBar: View {
    let actions: [ShellRowAction]
    let enabled: Bool
    let onPick: (ShellRowAction) -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        HStack(spacing: 0) {
            ForEach(actions, id: \.id) { a in
                Button { onPick(a) } label: {
                    Text(a.label).kitFont(Tokens.TypeScale.meta, weight: 500)
                        .foregroundColor(kit.color(a.destructive == true ? "danger" : "accent"))
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity, minHeight: Tokens.Size.hitTarget)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("list-select-\(a.id)")
            }
        }
        .padding(.horizontal, 4)
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.5)
        .background(RoundedRectangle(cornerRadius: Tokens.Radius.control).fill(kit.color("surface")))
        .overlay(RoundedRectangle(cornerRadius: Tokens.Radius.control).stroke(kit.color("border"), lineWidth: 1))
        .shadow(color: .black.opacity(0.12), radius: 8, y: 2)
    }
}

/// The header's own action (the Inbox's Process): a quiet pill with the icon and its word.
struct PrimaryButton: View {
    let label: String
    let action: () -> Void
    @Environment(\.kit) private var kit
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        // A large text size keeps the icon alone, so the title and the menu keep their room.
        let iconOnly = size >= ListLook.stackSize
        Button(action: action) {
            HStack(spacing: 6) {
                Image(systemName: "tray").font(.system(size: 14)).foregroundColor(kit.color("text"))
                if !iconOnly { Text(label).kitFont(Tokens.TypeScale.meta, weight: 500).foregroundColor(kit.color("text")).lineLimit(1) }
            }
            .padding(.horizontal, iconOnly ? 10 : 12).frame(minHeight: 32)
            .background(Capsule().fill(kit.color("raised")))
            .overlay(Capsule().stroke(kit.color("border"), lineWidth: 1))
            .frame(minHeight: Tokens.Size.hitTarget)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}

/// A group's heading (ListGroups on the phone): the fold chevron, the name and its count; its
/// actions on the right, several of them as one menu (Earlier's "Reschedule ▾").
struct GroupHeading: View {
    let section: ShellListSection
    let open: Bool
    let onToggle: () -> Void
    let onAction: (ShellRowAction) -> Void
    var onAdd: (() -> Void)?
    @Environment(\.kit) private var kit

    var body: some View {
        let actions = section.actions ?? []
        HStack(spacing: 8) {
            Button(action: onToggle) {
                HStack(spacing: 8) {
                    Chevron(role: "muted", size: 11, down: open)
                    Text(section.title ?? "").kitFont(Tokens.TypeScale.meta, weight: 600).foregroundColor(kit.color("textStrong")).lineLimit(1)
                    if let n = section.count {
                        Text("\(n)").kitFont(Tokens.TypeScale.hint, tabular: true).foregroundColor(kit.color("muted"))
                            .padding(.horizontal, 7).frame(minHeight: 18).background(Capsule().fill(kit.color("selected")))
                    }
                    Spacer(minLength: 0)
                }
                .frame(minHeight: Tokens.Size.hitTarget).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            // Read as the web heading is: its title and count in words, a button that folds, its state.
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(section.a11y ?? section.title ?? "")
            .accessibilityAddTraits([.isHeader, .isButton])
            if open && !actions.isEmpty {
                if let label = section.actionsLabel, actions.count > 1 {
                    ActionsMenu(actions: actions, onPick: onAction) {
                        HStack(spacing: 4) {
                            Text(label).kitFont(Tokens.TypeScale.meta, weight: 500).foregroundColor(kit.color("danger")).lineLimit(1)
                            Chevron(role: "danger", size: 9, down: true)
                        }
                        .padding(.horizontal, 12).frame(minHeight: 32)
                        .background(Capsule().fill(kit.color("dangerSoft")))
                        .frame(minHeight: Tokens.Size.hitTarget)
                    }
                } else if let first = actions.first {
                    KitTextButton(label: first.label) { onAction(first) }
                }
            }
            if let onAdd, let add = section.add {
                HeaderButton(icon: "plus", label: add, action: onAdd)
            }
            // The section's own menu, the web heading's over the list (native-list-menus D2).
            if let menu = section.menu {
                HeaderButton(icon: "ellipsis", label: menu.label) { onAction(menu) }
            }
        }
        .padding(.top, 16).padding(.bottom, 2)
    }
}

/// A part that stays web as a compact card: its title and summary; a tap opens it.
struct CardRow: View {
    let card: ShellListCard
    let onTap: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        if card.kind == "close-day" {
            CloseDay(card: card, onTap: onTap)
        } else if card.kind == "habits" {
            HabitsRow(card: card, onTap: onTap)
        } else {
            let shape = RoundedRectangle(cornerRadius: Tokens.Radius.control, style: .continuous)
            let content = HStack(spacing: 8) {
                Text(card.title).kitFont(Tokens.TypeScale.body).foregroundColor(kit.color("text")).lineLimit(2)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let summary = card.summary {
                    Text(summary).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color(ListLook.role(card.tone))).lineLimit(1)
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 8).frame(minHeight: 44)
            .background(shape.fill(kit.color(card.kind == "event" ? "canvas" : "surface")))
            .overlay(shape.stroke(kit.color("borderSoft"), lineWidth: 1))
            .contentShape(shape)
            Group {
                if card.route != nil {
                    Button(action: onTap) { content }.buttonStyle(CardPress())
                } else {
                    content
                }
            }
            .padding(.vertical, 4)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel([card.title, card.summary].compactMap { $0 }.joined(separator: ", "))
            .accessibilityAddTraits(card.route != nil ? .isButton : [])
        }
    }
}

/// The end of the day (`CloseDayRow`): a line, then what was closed and a small ☾ button at the end.
private struct CloseDay: View {
    let card: ShellListCard
    let onTap: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        VStack(spacing: 8) {
            kit.color("border").frame(height: 1)
            HStack(spacing: 8) {
                Text(card.summary ?? "").kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("muted")).lineLimit(2)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    // Read with the button, not on its own.
                    .accessibilityHidden(true)
                Button(action: onTap) {
                    HStack(spacing: 6) {
                        Image(systemName: "moon").font(.system(size: 13)).foregroundColor(kit.color("muted"))
                        Text(card.title).kitFont(Tokens.TypeScale.body, weight: 500).foregroundColor(kit.color("text")).lineLimit(1)
                    }
                    .padding(.horizontal, 10).frame(minHeight: Tokens.Size.hitTarget).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(card.route == nil)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel([card.title, card.summary].compactMap { $0 }.joined(separator: ", "))
                .accessibilityAddTraits(.isButton)
            }
            .padding(.horizontal, 8)
        }
        .padding(.top, 16)
    }
}

/// A day's calendar events above its rows (UpcomingDayEvents): each its time, then its title.
struct DayEvents: View {
    let events: [ShellListEvent]
    @Environment(\.kit) private var kit

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(Array(events.enumerated()), id: \.offset) { _, e in
                HStack(spacing: 8) {
                    Capsule().fill(kit.color("info")).frame(width: 3, height: 16)
                    Text(e.when).kitFont(Tokens.TypeScale.meta, tabular: true).foregroundColor(kit.color("muted")).lineLimit(1)
                    Text(e.title).kitFont(Tokens.TypeScale.body).foregroundColor(kit.color("text")).lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(.horizontal, 4)
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.bottom, 8)
    }
}

/// Upcoming's week (WeekStrip, calm-mobile): seven fixed circles, each under its weekday with one
/// dot when the day holds tasks. A tap marks the day in the accent (`picked`); a day with tasks
/// scrolls the list to it, a day without reads `nothing` under the strip. Without `nothing` (an
/// older web app) a day without tasks cannot be chosen. A day is named by the view's words (its
/// weekday and date, then its tasks). `pinned` draws it on the canvas with a hairline below.
struct WeekStrip: View {
    let days: [ShellListStripDay]
    var picked: String? = nil
    var nothing: String? = nil
    var pinned = false
    let onDay: (ShellListStripDay) -> Void
    @Environment(\.kit) private var kit

    /// Past this text size "Wed" no longer fits a seventh of the width: the days' words stop
    /// growing there, while each day's name, the days' headings and the rows grow in full.
    static let largest: DynamicTypeSize = .xxLarge

    private var empty: Bool {
        guard let picked, nothing != nil else { return false }
        return (days.first { $0.id == picked }?.count ?? 0) == 0
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 0) {
                ForEach(days, id: \.id) { d in
                    day(d)
                    if d.id != days.last?.id { Spacer(minLength: 0) }
                }
            }
            if empty, let nothing {
                Text(nothing).kitFont(Tokens.TypeScale.prose).foregroundColor(kit.color("faint"))
                    .padding(.leading, 4)
                    .accessibilityAddTraits(.updatesFrequently)
            }
        }
        .dynamicTypeSize(...Self.largest)
        .padding(.bottom, pinned ? 10 : 12)
        .background(pinned ? kit.color("canvas") : Color.clear)
        .overlay(alignment: .bottom) { if pinned { kit.color("borderSoft").frame(height: 1) } }
    }

    @ViewBuilder
    private func day(_ d: ShellListStripDay) -> some View {
        let has = d.count > 0
        let on = d.id == picked
        let choosable = has || nothing != nil
        let content = VStack(spacing: 4) {
            Text(d.label.uppercased()).kitFont(Tokens.TypeScale.hint, weight: 600).foregroundColor(kit.color(on ? "accent" : "muted")).lineLimit(1)
            Text(d.day).kitFont(Tokens.TypeScale.title, tabular: true).foregroundColor(kit.color(on ? "onAccent" : has ? "textStrong" : "faint")).lineLimit(1)
                // A circle that grows into a capsule for a longer day name, such as "21日" (#3940).
                .fixedSize()
                .padding(.horizontal, 4)
                .frame(minWidth: 36, minHeight: 36)
                .background(Capsule().fill(on ? kit.color("accent") : Color.clear))
            Circle().fill(has ? kit.color("accent") : Color.clear).frame(width: 4, height: 4)
        }
        .frame(minWidth: 44)
        .frame(minHeight: Tokens.Size.hitTarget)
        .padding(.vertical, 2)
        .contentShape(Rectangle())
        Group {
            if choosable {
                Button { onDay(d) } label: { content }.buttonStyle(.plain)
                    .accessibilityAddTraits(.isButton)
            } else {
                content
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(d.a11y)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Today's habits as one row (TodayHabitsRow, calm-mobile): "Habits", how many are kept, and a
/// chevron; a tap opens Habits.
struct HabitsRow: View {
    let card: ShellListCard
    let onTap: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Tokens.Radius.phoneCard, style: .continuous)
        Button(action: onTap) {
            HStack(spacing: 12) {
                Text(card.title).kitFont(Tokens.TypeScale.body, weight: 600).foregroundColor(kit.color("textStrong")).lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let summary = card.summary {
                    Text(summary).kitFont(Tokens.TypeScale.body, tabular: true).foregroundColor(kit.color("muted")).lineLimit(1)
                }
                Chevron(role: "faint")
            }
            .padding(.horizontal, 16).padding(.vertical, 10).frame(minHeight: 56)
            .background(shape.fill(ListLook.card(kit)))
            .contentShape(shape)
        }
        .buttonStyle(CardPress())
        .disabled(card.route == nil)
        .padding(.bottom, 12)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([card.title, card.summary].compactMap { $0 }.joined(separator: ", "))
        .accessibilityAddTraits(.isButton)
    }
}

/// A parent's chevron (PhoneRow's fold): down while its subtasks show, right while folded; its name says what a tap does.
struct FoldButton: View {
    let open: Bool
    let label: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Chevron(role: "muted", size: 13, down: open)
                .frame(width: 44, height: Tokens.Size.hitTarget).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}

/// The card behind a row: the group's card, rounded at its first and last row, with the line
/// between rows starting after the circle (and after a subtask's indent).
struct RowCard: View {
    let first: Bool
    let last: Bool
    let indent: CGFloat
    /// The task the tablet's detail pane shows (native-tablet-ios D3).
    var selected = false
    @Environment(\.kit) private var kit

    var body: some View {
        let r = Tokens.Radius.phoneCard
        ZStack(alignment: .topLeading) {
            RowCardShape(top: first ? r : 0, bottom: last ? r : 0).fill(selected ? kit.color("selected") : ListLook.card(kit))
            if !first {
                kit.color("borderSoft").frame(height: 1 / UIScreen.main.scale).padding(.leading, 48 + indent)
            }
        }
    }
}

/// A rectangle with its top and bottom corners rounded by their own radii (iOS 16 has no UnevenRoundedRectangle).
private struct RowCardShape: Shape {
    let top: Double
    let bottom: Double

    func path(in rect: CGRect) -> Path {
        var corners: UIRectCorner = []
        if top > 0 { corners.formUnion([.topLeft, .topRight]) }
        if bottom > 0 { corners.formUnion([.bottomLeft, .bottomRight]) }
        let r = max(top, bottom)
        return Path(UIBezierPath(roundedRect: rect, byRoundingCorners: corners, cornerRadii: CGSize(width: r, height: r)).cgPath)
    }
}
#endif
