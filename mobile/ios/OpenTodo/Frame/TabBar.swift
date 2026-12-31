import SwiftUI
import UIKit

/// What the frame's tab bar shows (native-chrome-ios D5, as Android's `FrameUi`): set from the
/// channel, read by `FrameTabBar`.
final class FrameUi: ObservableObject {
    /// The frame draws the chrome and the page wants its bar (`chrome.shown`).
    @Published var shown = false
    @Published var minimised = false
    @Published var add = false
    @Published var tabs: [ShellTab] = FrameUi.defaultTabs
    @Published var inbox = 0
    @Published var today = 0
    /// The tab whose list is open, if any.
    @Published var current: ShellTab?
    /// The bar ends with Projects (calm-mobile D2): false only for a web app whose `chrome` does not say so.
    @Published var projects = true
    /// Where the bar or the rail is drawn: the system's side for bars on an iPhone Duo (duo-side-bar).
    @Published var side: FrameSide = .bottom
    /// The person's places (tab-bar-places D6): nil while the web app sends none, then `tabs` and Projects.
    @Published var bar: [ShellBarItem]?
    /// The id of the place whose screen is open, from `navigated.barItem`.
    @Published var barItem: String?

    /// What the bar draws: the person's places, else the built-in tabs (see `order`).
    var entries: [FrameEntry] {
        if let bar, !bar.isEmpty {
            return bar.map { b in
                let tab = ShellTab(rawValue: b.id).flatMap { $0 == .search ? nil : $0 }
                return FrameEntry(id: b.id, tab: tab, icon: FrameTabBar.icon(b.icon, tab: tab), name: b.name, active: b.id == barItem)
            }
        }
        return FrameUi.order(tabs, projects: projects).map {
            FrameEntry(id: $0.rawValue, tab: $0, icon: FrameTabBar.icon($0), name: nil, active: $0 == current)
        }
    }

    /// The count a place shows: open tasks of the Inbox and Today, none on the place that is open.
    func count(of e: FrameEntry) -> Int {
        guard !e.active else { return 0 }
        switch e.tab {
        case .inbox: return inbox
        case .today: return today
        default: return 0
        }
    }

    static let defaultTabs: [ShellTab] = [.inbox, .today, .upcoming]

    /// The tab a route belongs to: the three lists by their addresses, and Projects with a project's page.
    static func tabOf(_ route: String) -> ShellTab? {
        let path = route.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false).first
            .flatMap { $0.split(separator: "#", maxSplits: 1, omittingEmptySubsequences: false).first }
            .map(String.init) ?? route
        switch path {
        case "/": return .inbox
        case "/today": return .today
        case "/upcoming": return .upcoming
        case "/projects": return .projects
        case let p where p.hasPrefix("/project/"): return .projects
        default: return nil
        }
    }

    /// The bar's destinations: the person's order of the lists, then Projects (calm-mobile D2); on a
    /// web app from before it, Search in its place, as that web app has no Search of its own.
    static func order(_ tabs: [ShellTab]?, projects: Bool = true) -> [ShellTab] {
        var seen = Set<ShellTab>()
        let lists = (tabs ?? []).filter { $0 != .search && $0 != .projects && seen.insert($0).inserted }
        return (lists.isEmpty ? defaultTabs : lists) + [projects ? .projects : .search]
    }

    /// The count a tab shows: open tasks of the Inbox and Today, none on the tab that is open (its screen lists them).
    static func count(of tab: ShellTab, current: ShellTab?, inbox: Int, today: Int) -> Int {
        guard tab != current else { return 0 }
        switch tab {
        case .inbox: return inbox
        case .today: return today
        default: return 0
        }
    }
}

/// One place of the bar: a built-in tab (its own intent, label and holds) or a place the web app
/// names, opened with the `item` intent.
struct FrameEntry: Identifiable, Equatable {
    let id: String
    let tab: ShellTab?
    let icon: String
    let name: String?
    let active: Bool

    var label: String { tab.map(FrameTabBar.label) ?? name ?? "" }

    /// The place's spoken name: its label, and its open tasks when it has some.
    func spokenName(count: Int) -> String {
        guard count > 0 else { return label }
        let tasks = count == 1 ? String(localized: "1 task") : String(localized: "\(count) tasks")
        return "\(label), \(tasks)"
    }
}

/// The edge the system keeps for an app's bars (`UITraitCollection.verticalBarEdge`, iOS 27.1):
/// none on most devices and poses, leading or trailing on an iPhone Duo's outer display and on
/// its inner display held sideways.
enum FrameSystemEdge: Equatable {
    case none, leading, trailing
}

/// Where the frame draws its bar (duo-side-bar, as Apple's iPhone Duo guidance): on the edge the
/// system names when it names one; else the phone's bar at the bottom and the tablet's rail on
/// the left, except on an iPhone's inner display held upright (a phone idiom with the tablet
/// layout, taller than wide), where the rail lies along the bottom as horizontal bars stay there.
enum FrameSide: Equatable {
    case bottom, left, right

    static func of(edge: FrameSystemEdge, rtl: Bool, tablet: Bool, phone: Bool, portrait: Bool) -> FrameSide {
        switch edge {
        case .leading: return rtl ? .right : .left
        case .trailing: return rtl ? .left : .right
        case .none: return tablet ? (phone && portrait ? .bottom : .left) : .bottom
        }
    }

    var vertical: Bool { self != .bottom }
}

/// The bar's measures, shared with the frame: a 56 pt tab with 4 pt padding each side, 8 pt above
/// the home indicator. The page keeps `room` plus the bottom safe area free (`frame.insetBottom`).
enum FrameBar {
    static let room: CGFloat = 72
    static let gap: CGFloat = 2
    /// The least strip the bar takes on the side of an iPhone Duo's outer display: the system's own
    /// column there (its safe area, under the status bar's items) when that is wider.
    static let strip: CGFloat = 80
}

/// Where the bar stands in its host: at the foot. On the side (duo-side-bar) its strip is the
/// system's own column beside the status bar's items, which is all safe area: the host offers
/// the bar only what is left (nothing, at the column's leading edge), and `ignoresSafeArea`
/// cannot widen that. So the bar is given the whole strip's width and moved back over the safe
/// area on its leading side (iPhone Duo simulator, iOS 27.3).
struct FrameBarPlacement: ViewModifier {
    @ObservedObject var ui: FrameUi

    func body(content: Content) -> some View {
        GeometryReader { geo in
            let vertical = ui.side.vertical
            let lead = vertical ? geo.safeAreaInsets.leading : 0
            let width = geo.size.width + (vertical ? geo.safeAreaInsets.leading + geo.safeAreaInsets.trailing : 0)
            content
                .frame(width: width, height: geo.size.height, alignment: .bottom)
                .offset(x: -lead)
        }
        .ignoresSafeArea(.keyboard)
    }
}

/// The native tab bar (app-shell "Phone navigation", as `web/src/app/TabBar.tsx` and the Android
/// frame draw it): a capsule 12 pt in from the sides and 8 pt above the home indicator, four icons
/// (calm-mobile D2: the name is the tab's spoken name), the current one in the accent on a raised
/// pill, one accent dot where a list has open tasks, shorter while minimised, and the add button
/// beside it where the page offers quick add. Under Reduce Motion nothing minimises.
struct FrameTabBar: View {
    @ObservedObject var ui: FrameUi
    let onTap: (ShellTab) -> Void
    let onHold: (ShellTab) -> Void
    let onAdd: () -> Void
    /// A place that is not a built-in tab (tab-bar-places): the `item` intent.
    var onItem: (String) -> Void = { _ in }

    @Environment(\.kit) private var kit
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        // In the side strip (duo-side-bar) the bar stands upright at the strip's foot and never minimises.
        let vertical = ui.side.vertical
        let minimised = ui.minimised && !reduceMotion && !vertical
        let entries = ui.entries
        let outer = vertical ? AnyLayout(VStackLayout(spacing: 12)) : AnyLayout(HStackLayout(alignment: .bottom, spacing: 8))
        let inner = vertical ? AnyLayout(VStackLayout(spacing: FrameBar.gap)) : AnyLayout(HStackLayout(spacing: FrameBar.gap))
        FrameGlassGroup {
            outer {
                inner {
                    ForEach(entries) { e in
                        let tab = e.tab
                        FrameTab(entry: e, count: ui.count(of: e), minimised: minimised, vertical: vertical,
                                 onTap: { if let tab { onTap(tab) } else { onItem(e.id) } },
                                 onHold: tab == .inbox || tab == .today ? { onHold(tab!) } : nil)
                    }
                }
                .padding(4)
                .modifier(FrameMaterial())
                .accessibilityElement(children: .contain)
                .accessibilityLabel(Text("Primary destinations"))
                .accessibilityIdentifier("frame-tab-bar")
                if ui.add && !minimised {
                    FrameAddButton(onAdd: onAdd)
                }
            }
        }
        .padding(.horizontal, vertical ? 0 : 12)
        .padding(.bottom, 8)
        .background(alignment: .bottom) {
            if FrameGlass.on && !vertical { FrameEdgeFade() }
        }
        .animation(reduceMotion ? nil : .easeOut(duration: Double(Tokens.Duration.ui) / 1000), value: minimised)
    }

    /// Inbox and Upcoming have the bar's own keys (GitHub issue #2267), as the web tab bar's `tab` context:
    /// a language whose full name is too long for a tab gives the short word its phone apps use there.
    static func label(_ tab: ShellTab) -> String {
        switch tab {
        case .inbox: return String(localized: "Inbox|tab", defaultValue: "Inbox")
        case .today: return String(localized: "Today")
        case .upcoming: return String(localized: "Upcoming|tab", defaultValue: "Upcoming")
        case .search: return String(localized: "Search")
        case .projects: return String(localized: "Projects")
        }
    }

    static func icon(_ tab: ShellTab) -> String {
        switch tab {
        case .inbox: return "FrameInbox"
        case .today: return "FrameToday"
        case .upcoming: return "FrameUpcoming"
        case .search: return "FrameSearch"
        case .projects: return "FrameProjects"
        }
    }

    /// A place's icon (tab-bar-places D5): a built-in tab's own, else the one the web app names.
    static func icon(_ icon: ShellBarIcon?, tab: ShellTab?) -> String {
        if let tab { return self.icon(tab) }
        switch icon {
        case .inbox: return "FrameInbox"
        case .today: return "FrameToday"
        case .upcoming: return "FrameUpcoming"
        case .anytime: return "FrameAnytime"
        case .calendar: return "FrameCalendar"
        case .projects: return "FrameProjects"
        case .notes: return "FrameNotes"
        case .habits: return "FrameHabits"
        case .project: return "FrameProject"
        case .view, .none: return "FrameView"
        }
    }

    /// A tab's spoken name: its label, and its open tasks when it has some.
    static func spokenName(_ tab: ShellTab, count: Int) -> String {
        let label = label(tab)
        guard count > 0 else { return label }
        let tasks = count == 1 ? String(localized: "1 task") : String(localized: "\(count) tasks")
        return "\(label), \(tasks)"
    }
}

private struct FrameTab: View {
    let entry: FrameEntry
    let count: Int
    let minimised: Bool
    var vertical = false
    let onTap: () -> Void
    let onHold: (() -> Void)?

    @Environment(\.kit) private var kit

    var body: some View {
        let active = entry.active
        Image(entry.icon)
            .renderingMode(.template)
            .resizable()
            .frame(width: 22, height: 22)
            .foregroundColor(kit.color(active ? FrameGlass.currentTint : "muted"))
            // Open tasks there: one accent dot on the icon, never a filled count; the name says the number.
            .overlay(alignment: .topTrailing) {
                if count > 0 { Circle().fill(kit.color("accent")).frame(width: 6, height: 6).offset(x: 4, y: -2) }
            }
            .frame(maxWidth: vertical ? 56 : .infinity, minHeight: minimised ? 40 : 56, maxHeight: minimised ? 40 : 56)
            .background(active ? FrameCurrentPill(shape: Capsule()) : nil)
            .contentShape(Capsule())
            .onTapGesture(perform: onTap)
            .onLongPressGesture(minimumDuration: 0.5) {
                guard let onHold else { return onTap() }
                UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                onHold()
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(entry.spokenName(count: count)))
            .accessibilityAddTraits(active ? [.isButton, .isSelected] : .isButton)
            .accessibilityAction { onTap() }
            .accessibilityIdentifier("frame-tab-\(entry.id)")
    }
}

private struct FrameAddButton: View {
    let onAdd: () -> Void
    @Environment(\.kit) private var kit

    var body: some View {
        Button(action: onAdd) {
            Image("FrameAdd")
                .renderingMode(.template)
                .resizable()
                .frame(width: 24, height: 24)
                .foregroundColor(kit.color("onAccent"))
                .frame(width: 64, height: 64)
                .modifier(FrameAddMaterial())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text("Add task"))
        .accessibilityIdentifier("frame-add")
    }
}

/// The tablet rail's measures (calm-mobile, as the web's `TabletRail` and the Android frame's): a
/// 60 pt pill 12 pt in from the leading edge, so the content starts 84 pt in; the task's panel is
/// 480 pt wide at most, 12 pt in, and leaves at least 112 pt of the list beside it.
enum FrameRail {
    static let width: CGFloat = 60
    static let room: CGFloat = 84
    static let panelInset: CGFloat = 12
    static func panelWidth(_ window: Double) -> Double { min(480, window - Double(room) - 112) }
}

/// The tablet's rail (calm-mobile "Tablet bar and panel"): a pill that floats on the leading edge
/// with the menu (the sidebar as a drawer), Search, the phone's four tabs with the current one in
/// the accent on a raised pill, and Add. On a web app from before calm-mobile the tabs end with
/// Search, so the rail has no Search of its own.
struct FrameTabletRail: View {
    @ObservedObject var ui: FrameUi
    let onMenu: () -> Void
    let onTap: (ShellTab) -> Void
    let onAdd: () -> Void
    var onItem: (String) -> Void = { _ in }

    @Environment(\.kit) private var kit

    var body: some View {
        // Along the bottom on an iPhone's inner display held upright (duo-side-bar), else upright.
        let across = ui.side == .bottom
        let stack = across ? AnyLayout(HStackLayout(spacing: 4)) : AnyLayout(VStackLayout(spacing: 4))
        stack {
            RailButton(icon: "FrameMenu", name: String(localized: "Open menu"), id: "frame-rail-menu", tint: kit.color("muted"), action: onMenu)
            if ui.projects {
                RailButton(icon: "FrameSearch", name: String(localized: "Search"), id: "frame-rail-search", tint: kit.color("muted")) { onTap(.search) }
            }
            RailRule(across: across)
            ForEach(ui.entries) { e in
                let count = ui.count(of: e)
                RailButton(icon: e.icon, name: e.spokenName(count: count), id: "frame-rail-\(e.id)",
                           tint: kit.color(e.active ? FrameGlass.currentTint : "muted"), tab: true, active: e.active, dot: count > 0) {
                    if let tab = e.tab { onTap(tab) } else { onItem(e.id) }
                }
            }
            RailRule(across: across)
            RailButton(icon: "FrameAdd", name: String(localized: "Add task"), id: "frame-rail-add", tint: kit.color("onAccent"), fill: kit.color("accent"), action: onAdd)
        }
        .padding(6)
        .frame(width: across ? nil : FrameRail.width, height: across ? FrameRail.width : nil)
        .modifier(FrameMaterial())
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text("Primary destinations"))
        .accessibilityIdentifier("frame-rail")
    }
}

/// The rule between the rail's groups: across an upright rail, upright across a lying one.
private struct RailRule: View {
    let across: Bool

    var body: some View {
        if across {
            Divider().frame(height: 24).padding(.horizontal, 2)
        } else {
            Divider().frame(width: 24).padding(.vertical, 2)
        }
    }
}

private struct RailButton: View {
    let icon: String
    let name: String
    let id: String
    let tint: Color
    var tab = false
    var active = false
    var dot = false
    var fill: Color?
    let action: () -> Void

    @Environment(\.kit) private var kit

    var body: some View {
        Button(action: action) {
            Image(icon)
                .renderingMode(.template)
                .resizable()
                .frame(width: 22, height: 22)
                .foregroundColor(tint)
                // Open tasks there: one accent dot on the icon, as on the phone's bar.
                .overlay(alignment: .topTrailing) {
                    if dot { Circle().fill(kit.color("accent")).frame(width: 6, height: 6).offset(x: 4, y: -2) }
                }
                .frame(width: 48, height: 48)
                .background {
                    if let fill { Circle().fill(fill) } else if active { FrameCurrentPill(shape: Circle()) }
                }
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(name))
        .accessibilityAddTraits(tab && active ? [.isSelected] : [])
        .accessibilityIdentifier(id)
    }
}

/// The material of the bar and the rail (ios-liquid-glass-bar): Apple's Liquid Glass from iOS 26,
/// which reacts to a touch and takes the colours of the page under it; before, the capsule of the
/// Android and web bars, a little see-through, with a soft border and shadow.
private struct FrameMaterial: ViewModifier {
    @Environment(\.kit) private var kit

    func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content.glassEffect(.regular.interactive(), in: Capsule())
        } else {
            capsule(content)
        }
        #else
        capsule(content)
        #endif
    }

    private func capsule(_ content: Content) -> some View {
        content
            .background(Capsule().fill(kit.color(kit.dark ? "raised" : "surface").opacity(0.9)))
            .overlay(Capsule().strokeBorder(kit.color("borderSoft"), lineWidth: 1))
            .clipShape(Capsule())
            .shadow(color: .black.opacity(kit.dark ? 0.4 : 0.12), radius: 8, y: 2)
    }
}

/// The add button's material: the accent as tinted Liquid Glass from iOS 26, else a filled circle.
private struct FrameAddMaterial: ViewModifier {
    @Environment(\.kit) private var kit

    func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content.glassEffect(.regular.tint(kit.color("accent")).interactive(), in: Circle())
        } else {
            filled(content)
        }
        #else
        filled(content)
        #endif
    }

    private func filled(_ content: Content) -> some View {
        content
            .background(Circle().fill(kit.color("accent")))
            .shadow(color: .black.opacity(0.18), radius: 8, y: 2)
    }
}

/// The pill under the current place: on glass a faint wash, as the system's tab bar marks its
/// current tab; before iOS 26 the raised pill of the Android and web bars.
private struct FrameCurrentPill<S: Shape>: View {
    let shape: S
    @Environment(\.kit) private var kit

    var body: some View {
        if FrameGlass.on {
            shape.fill(kit.dark ? Color.white.opacity(0.14) : Color.black.opacity(0.07))
        } else {
            shape.fill(kit.color("raised")).shadow(color: .black.opacity(kit.dark ? 0.3 : 0.1), radius: 2, y: 1)
        }
    }
}

/// Whether the bar is drawn in Liquid Glass: iOS 26 and later, built with an SDK that has it.
enum FrameGlass {
    static var on: Bool {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) { return true }
        #endif
        return false
    }

    /// The current place's icon: on glass the accent's text tone, which the dark themes lighten so the
    /// icon stands out on the wash; before iOS 26 the accent, as on Android and the web.
    static var currentTint: String { on ? "accentText" : "accent" }
}

/// Groups the bar and the add button so their glass blends and morphs as one, as Apple's own bars do.
private struct FrameGlassGroup<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            GlassEffectContainer(spacing: 8) { content() }
        } else {
            content()
        }
        #else
        content()
        #endif
    }
}

/// What scrolls under the glass bar fades into the page's background (ios-liquid-glass-bar D4), as
/// the system's bars soften the scroll edge: without it a row's text reads through the clear glass.
/// It starts a little above the bar and is the page's colour from the bar's top edge down, across the
/// whole width (also between the bar and the add button); it takes no
/// touches and is not read by VoiceOver.
private struct FrameEdgeFade: View {
    @Environment(\.kit) private var kit

    var body: some View {
        let canvas = kit.color("canvas")
        LinearGradient(stops: [
            .init(color: canvas.opacity(0), location: 0),
            .init(color: canvas.opacity(0.7), location: 0.16),
            .init(color: canvas, location: 0.3),
        ], startPoint: .top, endPoint: .bottom)
            // Full strength from about the bar's top edge: the glass bends in what lies just beyond it.
            .padding(.top, -36)
            .ignoresSafeArea(edges: .bottom)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}
