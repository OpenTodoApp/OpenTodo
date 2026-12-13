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
    /// Active vertical side rail on iPhone Duo outer display, or `.none` on horizontal/standard layouts.
    @Published var verticalEdge: VerticalBarEdge = .none

    static let defaultTabs: [ShellTab] = [.inbox, .today, .upcoming]

    /// The tab a route belongs to: the three lists, by their addresses.
    static func tabOf(_ route: String) -> ShellTab? {
        let path = route.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false).first
            .flatMap { $0.split(separator: "#", maxSplits: 1, omittingEmptySubsequences: false).first }
            .map(String.init) ?? route
        switch path {
        case "/": return .inbox
        case "/today": return .today
        case "/upcoming": return .upcoming
        default: return nil
        }
    }

    /// The bar's destinations: the person's order of the lists, Search last whatever the order.
    static func order(_ tabs: [ShellTab]?) -> [ShellTab] {
        var seen = Set<ShellTab>()
        let lists = (tabs ?? []).filter { $0 != .search && seen.insert($0).inserted }
        return (lists.isEmpty ? defaultTabs : lists) + [.search]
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

/// The bar's measures, shared with the frame: a 56 pt tab with 4 pt padding each side, 8 pt above
/// the home indicator. The page keeps `room` plus the bottom safe area free (`frame.insetBottom`).
enum FrameBar {
    static let room: CGFloat = 72
    static let maxLabelScale: CGFloat = 1.5
    static let labelInset: CGFloat = 2
    static let gap: CGFloat = 2
}

/// The native tab bar (app-shell "Phone navigation", as `web/src/app/TabBar.tsx` and the Android
/// frame draw it): a capsule 12 pt in from the sides and 8 pt above the home indicator, the
/// current tab on a pill, one accent dot where a list has open tasks, the names dropped while
/// minimised, and the add button beside it where the page offers quick add. Under Reduce Motion
/// nothing minimises.
struct FrameTabBar: View {
    @ObservedObject var ui: FrameUi
    let onTap: (ShellTab) -> Void
    let onHold: (ShellTab) -> Void
    let onAdd: () -> Void

    @Environment(\.kit) private var kit
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ScaledMetric(relativeTo: .caption) private var scaled: CGFloat = 100
    @State private var room: CGFloat = 0

    var body: some View {
        let minimised = ui.minimised && !reduceMotion
        let tabs = FrameUi.order(ui.tabs)
        if ui.verticalEdge != .none {
            verticalRail(tabs: tabs, minimised: minimised)
        } else {
            horizontalBar(tabs: tabs, minimised: minimised)
        }
    }

    private func horizontalBar(tabs: [ShellTab], minimised: Bool) -> some View {
        let scale = min(scaled / 100, FrameBar.maxLabelScale)
        let size = FrameTabBar.sharedLabelSize(labels: tabs.map(Self.label), room: room, scale: scale, kit: kit)
        return HStack(alignment: .bottom, spacing: 8) {
            HStack(spacing: FrameBar.gap) {
                ForEach(tabs, id: \.self) { tab in
                    FrameTab(tab: tab, active: tab == ui.current,
                             count: FrameUi.count(of: tab, current: ui.current, inbox: ui.inbox, today: ui.today),
                             minimised: minimised, labelSize: size, vertical: false,
                             onTap: { onTap(tab) },
                             onHold: tab == .inbox || tab == .today ? { onHold(tab) } : nil)
                }
            }
            .padding(4)
            .background(GeometryReader { g in Color.clear.preference(key: RoomKey.self, value: g.size.width - 8) })
            .onPreferenceChange(RoomKey.self) { room = $0 }
            .background(Capsule().fill(kit.color(kit.dark ? "raised" : "surface").opacity(0.9)))
            .overlay(Capsule().strokeBorder(kit.color("borderSoft"), lineWidth: 1))
            .clipShape(Capsule())
            .shadow(color: .black.opacity(kit.dark ? 0.4 : 0.12), radius: 8, y: 2)
            .accessibilityElement(children: .contain)
            .accessibilityLabel(Text("Primary destinations"))
            .accessibilityIdentifier("frame-tab-bar")
            if ui.add && !minimised {
                FrameAddButton(onAdd: onAdd, size: 64)
            }
        }
        .padding(.horizontal, 12)
        .padding(.bottom, 8)
        .animation(reduceMotion ? nil : .easeOut(duration: Double(Tokens.Duration.ui) / 1000), value: minimised)
    }

    private func verticalRail(tabs: [ShellTab], minimised: Bool) -> some View {
        VStack(spacing: 8) {
            VStack(spacing: FrameBar.gap) {
                ForEach(tabs, id: \.self) { tab in
                    FrameTab(tab: tab, active: tab == ui.current,
                             count: FrameUi.count(of: tab, current: ui.current, inbox: ui.inbox, today: ui.today),
                             minimised: true, labelSize: CGFloat(Tokens.TypeScale.hint.size), vertical: true,
                             onTap: { onTap(tab) },
                             onHold: tab == .inbox || tab == .today ? { onHold(tab) } : nil)
                }
            }
            .padding(4)
            .background(Capsule().fill(kit.color(kit.dark ? "raised" : "surface").opacity(0.92)))
            .overlay(Capsule().strokeBorder(kit.color("borderSoft"), lineWidth: 1))
            .clipShape(Capsule())
            .shadow(color: .black.opacity(kit.dark ? 0.4 : 0.12), radius: 8, y: 2)
            .accessibilityElement(children: .contain)
            .accessibilityLabel(Text("Primary destinations"))
            .accessibilityIdentifier("frame-tab-bar")
            if ui.add && !minimised {
                Spacer(minLength: 8)
                FrameAddButton(onAdd: onAdd, size: 52)
            }
        }
        .padding(.top, 4)
        .padding(.bottom, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .animation(reduceMotion ? nil : .easeOut(duration: Double(Tokens.Duration.ui) / 1000), value: minimised)
    }

    static func label(_ tab: ShellTab) -> String {
        switch tab {
        case .inbox: return String(localized: "Inbox")
        case .today: return String(localized: "Today")
        case .upcoming: return String(localized: "Upcoming")
        case .search: return String(localized: "Search")
        }
    }

    static func icon(_ tab: ShellTab) -> String {
        switch tab {
        case .inbox: return "FrameInbox"
        case .today: return "FrameToday"
        case .upcoming: return "FrameUpcoming"
        case .search: return "FrameSearch"
        }
    }

    /// A tab's spoken name: its label, and its open tasks when it has some.
    static func spokenName(_ tab: ShellTab, count: Int) -> String {
        let label = label(tab)
        guard count > 0 else { return label }
        let tasks = count == 1 ? String(localized: "1 task") : String(localized: "\(count) tasks")
        return "\(label), \(tasks)"
    }

    /// The names' one size, in points: the largest from the hint's size at `scale` down to its
    /// size at 100% at which every name fits a tab of the bar's inner width `room`; never below
    /// the 100% size (native-lists-polish D6, as on Android).
    static func sharedLabelSize(labels: [String], room: CGFloat, scale: CGFloat, kit: KitValues) -> CGFloat {
        let step = Tokens.TypeScale.hint
        let min = CGFloat(step.size)
        let max = min * scale
        guard room > 0, !labels.isEmpty else { return min }
        let fits = (room - FrameBar.gap * CGFloat(labels.count - 1)) / CGFloat(labels.count) - FrameBar.labelInset * 2
        var size = max
        while size > min {
            let font = uiFont(kit: kit, size: size, weight: step.weight)
            if labels.allSatisfy({ ($0 as NSString).size(withAttributes: [.font: font]).width <= fits }) { break }
            size -= 0.5
        }
        return Swift.max(size, min)
    }

    /// The theme's face at `size` as UIKit measures it.
    static func uiFont(kit: KitValues, size: CGFloat, weight: Int) -> UIFont {
        switch kit.typeface {
        case .inter: return KitValues.inter(size: size, weight: weight) as UIFont
        case .mono: return .monospacedSystemFont(ofSize: size, weight: uiWeight(weight))
        default: return .systemFont(ofSize: size, weight: uiWeight(weight))
        }
    }

    private static func uiWeight(_ w: Int) -> UIFont.Weight {
        switch w {
        case ..<450: return .regular
        case ..<550: return .medium
        case ..<675: return .semibold
        default: return .bold
        }
    }
}

private struct RoomKey: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

private struct FrameTab: View {
    let tab: ShellTab
    let active: Bool
    let count: Int
    let minimised: Bool
    let labelSize: CGFloat
    let vertical: Bool
    let onTap: () -> Void
    let onHold: (() -> Void)?

    @Environment(\.kit) private var kit

    var body: some View {
        let tint = kit.color(active ? "textStrong" : "muted")
        VStack(spacing: 2) {
            Image(FrameTabBar.icon(tab))
                .renderingMode(.template)
                .resizable()
                .frame(width: 20, height: 20)
                .foregroundColor(tint)
                // Open tasks there: one accent dot on the icon, never a filled count; the name says the number.
                .overlay(alignment: .topTrailing) {
                    if count > 0 { Circle().fill(kit.color("accent")).frame(width: 6, height: 6).offset(x: 4, y: -2) }
                }
            if !minimised && !vertical {
                Text(FrameTabBar.label(tab))
                    .font(kit.font(Tokens.TypeScale.hint, weight: nil, scale: labelSize / CGFloat(Tokens.TypeScale.hint.size)))
                    .foregroundColor(tint)
                    .lineLimit(1)
                    .truncationMode(.tail)
                    // Inside the pill's round ends, which would cut the first and last letters.
                    .padding(.horizontal, FrameBar.labelInset)
            }
        }
        // Room above and below inside the pill: its round ends never cut the name.
        .padding(.vertical, vertical ? 0 : 6)
        .frame(width: vertical ? 48 : nil, height: vertical ? 44 : nil)
        .frame(maxWidth: vertical ? nil : .infinity, minHeight: vertical ? nil : (minimised ? 40 : 56))
        .background(active ? Capsule().fill(kit.color("selected")) : nil)
        .contentShape(Capsule())
        .onTapGesture(perform: onTap)
        .onLongPressGesture(minimumDuration: 0.5) {
            guard let onHold else { return onTap() }
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            onHold()
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(FrameTabBar.spokenName(tab, count: count)))
        .accessibilityAddTraits(active ? [.isButton, .isSelected] : .isButton)
        .accessibilityAction { onTap() }
        .accessibilityIdentifier("frame-tab-\(tab.rawValue)")
    }
}

private struct FrameAddButton: View {
    let onAdd: () -> Void
    let size: CGFloat
    @Environment(\.kit) private var kit

    var body: some View {
        Button(action: onAdd) {
            Image("FrameAdd")
                .renderingMode(.template)
                .resizable()
                .frame(width: 24, height: 24)
                .foregroundColor(kit.color("onAccent"))
                .frame(width: size, height: size)
                .background(Circle().fill(kit.color("accent")))
                .shadow(color: .black.opacity(0.18), radius: 8, y: 2)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text("Add task"))
        .accessibilityIdentifier("frame-add")
    }
}

/// Hosts `FrameTabBar` in either the bottom horizontal slot or the vertical side rail without
/// double-insetting SwiftUI when `FrameHostView` already positions the rail inside `safeAreaInsets`.
struct FrameTabBarHost: View {
    @ObservedObject var ui: FrameUi
    let onTap: (ShellTab) -> Void
    let onHold: (ShellTab) -> Void
    let onAdd: () -> Void

    var body: some View {
        if ui.verticalEdge == .none {
            FrameTabBar(ui: ui, onTap: onTap, onHold: onHold, onAdd: onAdd)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                .ignoresSafeArea(.keyboard)
        } else {
            FrameTabBar(ui: ui, onTap: onTap, onHold: onHold, onAdd: onAdd)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                .ignoresSafeArea()
        }
    }
}
