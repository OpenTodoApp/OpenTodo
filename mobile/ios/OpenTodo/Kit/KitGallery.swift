#if DEBUG
import SwiftUI

/// The kit's gallery (native-kit D5): every component in every state, photographed by
/// `KitGalleryShots` at iPhone and iPad widths, light and dark, `.large` and `.accessibility3`.
/// A component task adds its states here. Debug builds only.
struct GalleryState: Identifiable {
    let name: String
    let content: @MainActor () -> AnyView
    var id: String { name }
}

enum KitGallery {
    /// Every weight of the bundled Inter (the variable face draws each one).
    static let everyWeight = [100, 200, 300, 400, 500, 600, 650, 700, 800, 900]

    /// The task rows of the gallery: long titles, every tone and mark, overdue, done, read-only (as on Android).
    static let rows: [RowModel] = [
        RowModel(id: "1", title: "Call the dentist", priority: 1, facts: [RowFact(id: "date", text: "Yesterday", tone: "danger"), RowFact(id: "project", text: "Health", mark: "hueRedSolid")], checkLabel: "Complete task", actions: [RowAction(id: "reschedule", label: "Reschedule")]),
        RowModel(id: "2", title: "Write the quarterly report for the board, with the numbers from finance and the notes from the offsite in Lisbon", priority: 2, facts: [RowFact(id: "time", text: "14:30", tone: "accent"), RowFact(id: "project", text: "Work", mark: "hueBlueSolid"), RowFact(id: "labels", text: "writing, deep work")], checkLabel: "Complete task"),
        RowModel(id: "3", title: "Water the plants", priority: 3, facts: [RowFact(id: "repeat", text: "Every 3 days")], checkLabel: "Complete task"),
        RowModel(id: "4", title: "Buy oat milk", priority: 4, checkLabel: "Complete task"),
        RowModel(id: "5", title: "Book the train to Turin", priority: 2, done: true, facts: [RowFact(id: "date", text: "Today")], checkLabel: "Reopen task"),
        RowModel(id: "7", title: "Renew the old passport", priority: 3, done: true, wontDo: true, checkLabel: "Reopen task"),
        RowModel(id: "6", title: "A task shared read-only", priority: 1, facts: [RowFact(id: "project", text: "Family", mark: "hueGreenSolid"), RowFact(id: "date", text: "Fri"), RowFact(id: "time", text: "9:00"), RowFact(id: "labels", text: "home"), RowFact(id: "extra", text: "hidden: fifth fact")], checkLabel: "Complete task", readOnly: true),
    ]

    static let states: [GalleryState] = [
        GalleryState(name: "inter-weights") { AnyView(InterWeights()) },
        GalleryState(name: "type-scale") { AnyView(TypeScaleState()) },
        GalleryState(name: "priority-circle") { AnyView(PriorityCircles()) },
        GalleryState(name: "task-row") {
            AnyView(VStack(spacing: 0) { ForEach(KitGallery.rows) { TaskRow(row: $0, onCheck: { _ in }, onOpen: {}) } })
        },
        GalleryState(name: "page-header") {
            AnyView(VStack(alignment: .leading, spacing: 16) {
                ZStack(alignment: .top) {
                    PageGlow()
                    VStack(spacing: 0) {
                        PageHeader(title: "Today", shown: false)
                        PageTitle(title: "Today", lead: "Friday 5 December · 4 open")
                    }
                }
                .frame(height: 220, alignment: .top).clipped()
                ZStack(alignment: .top) {
                    VStack(spacing: 0) { ForEach(KitGallery.rows.prefix(2)) { TaskRow(row: $0, onCheck: { _ in }, onOpen: {}) } }.padding(.top, 24)
                    PageHeader(title: "Today", shown: true)
                }
                .frame(height: 160, alignment: .top).clipped()
            })
        },
        GalleryState(name: "sheet") {
            AnyView(Sheet(onDismiss: {}, header: { SectionHeader(title: "Reschedule 3 tasks") }) {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(["Today", "Tomorrow", "Next week", "Pick a date"], id: \.self) { Text($0).padding(12) }
                }
                .frame(maxWidth: .infinity, alignment: .leading).padding(8)
            }
            .frame(height: 320))
        },
        // native-task-sheet: a task's quick sheet over a list, and one shared read-only.
        GalleryState(name: "task-sheet") {
            AnyView(TaskSheetView(surface: TaskSheetSurface(showing: galleryTaskSheet(readOnly: false)), still: true).frame(height: 440))
        },
        GalleryState(name: "task-sheet-read-only") {
            AnyView(TaskSheetView(surface: TaskSheetSurface(showing: galleryTaskSheet(readOnly: true)), still: true).frame(height: 360))
        },
        GalleryState(name: "section-header") {
            AnyView(VStack(spacing: 0) {
                SectionHeader(title: "Earlier", count: 3, countLabel: "3 open tasks", action: "Reschedule")
                SectionHeader(title: "Morning", count: 12, countLabel: "12 open tasks")
                SectionHeader(title: "A project with a name long enough to be cut at the end of the line", count: 128, countLabel: "128 open tasks")
                SectionHeader(title: "No count")
            })
        },
        GalleryState(name: "empty-state") {
            AnyView(VStack(spacing: 0) {
                EmptyState(title: "All clear", detail: "Nothing is due today.", action: "Show completed")
                EmptyState(title: "No tasks")
            })
        },
        GalleryState(name: "tab-bar") { AnyView(TabBarStates()) },
        GalleryState(name: "tablet-rail") { AnyView(RailStates()) },
        // calm-mobile 4.3: Upcoming's week, nothing chosen, a busy day chosen, an empty day chosen (pinned), an older web app's.
        GalleryState(name: "week-strip") {
            AnyView(VStack(spacing: 16) {
                WeekStrip(days: galleryWeek, nothing: "Nothing planned") { _ in }
                WeekStrip(days: galleryWeek, picked: "d1", nothing: "Nothing planned") { _ in }
                WeekStrip(days: galleryWeek, picked: "d2", nothing: "Nothing planned", pinned: true) { _ in }
                WeekStrip(days: galleryWeek) { _ in }
            })
        },
        GalleryState(name: "undo-toast") {
            AnyView(VStack(spacing: 8) {
                UndoToast(message: "Completed “Call the dentist”", undoLabel: "Undo", duration: .seconds(3600), onUndo: {}, onGone: {})
                UndoToast(message: "Moved 12 tasks to Tomorrow, the day after the long weekend, before the holidays", undoLabel: "Undo", duration: .seconds(3600), onUndo: {}, onGone: {})
            })
        },
    ]
}

/// The task-sheet fixture's sheet (mobile/contract/fixtures/task-sheet.json), by hand.
private func galleryTaskSheet(readOnly: Bool) -> ShellTaskSheet {
    let ids = ["t-dentist"]
    func pick(_ id: String, _ label: String, _ icon: String, _ task: ShellTaskIntent, _ on: Bool = false) -> ShellRowAction {
        ShellRowAction(id: id, label: label, icon: icon, task: task, selected: on ? true : nil)
    }
    let picks = readOnly ? [] : [
        pick("today", "Today", "calendar-check", ShellTaskIntent(action: "reschedule", ids: ids, date: "2026-10-22")),
        pick("tomorrow", "Tomorrow", "sunrise", ShellTaskIntent(action: "reschedule", ids: ids, date: "2026-10-23"), true),
        pick("next-week", "Next week", "calendar-range", ShellTaskIntent(action: "reschedule", ids: ids, date: "2026-10-25")),
        pick("no-date", "No date", "calendar-x", ShellTaskIntent(action: "clear-date", ids: ids)),
    ]
    let choices = (1...4).map { p in
        pick("priority:\(p)", p == 4 ? "No priority" : "Priority \(p)", "flag", ShellTaskIntent(action: "priority", ids: ids, priority: p), p == 2)
    }
    return ShellTaskSheet(
        id: "t-dentist", title: "Call the dentist", done: false, readOnly: readOnly ? true : nil, route: "/task/t-dentist", when: "Tomorrow",
        picks: picks,
        choose: readOnly ? nil : pick("choose", "Choose…", "calendar-days", ShellTaskIntent(action: "sheet", ids: ids, sheet: .date)),
        rows: [
            ShellTaskSheetRow(id: "project", label: "Project", value: "Home", color: "#64748b",
                              action: readOnly ? nil : pick("move", "Move to project", "folder-input", ShellTaskIntent(action: "sheet", ids: ids, sheet: .move))),
            ShellTaskSheetRow(id: "priority", label: "Priority", value: "Priority 2", choices: readOnly ? nil : choices),
        ],
        words: ShellTaskSheetWords(when: "When", details: "Open details", title: "Title", done: "Done"))
}

private let galleryWeek: [ShellListStripDay] = [("Fri", 2), ("Sat", 0), ("Sun", 1), ("Mon", 0), ("Tue", 4), ("Wed", 0), ("Thu", 0)].enumerated().map { i, d in
    ShellListStripDay(id: "d\(i)", label: d.0, day: String(23 + i), count: d.1, a11y: "\(d.0) \(23 + i)")
}

/// The frame's tab bar (native-chrome-ios D5): counts, the current tab, the add button, minimised, another order.
private struct TabBarStates: View {
    private static func ui(current: ShellTab?, add: Bool, minimised: Bool = false, tabs: [ShellTab] = FrameUi.defaultTabs) -> FrameUi {
        let ui = FrameUi()
        ui.shown = true
        ui.current = current
        ui.add = add
        ui.minimised = minimised
        ui.tabs = tabs
        ui.inbox = 3
        ui.today = 12
        return ui
    }

    private static func places() -> FrameUi {
        let ui = Self.ui(current: nil, add: true)
        ui.bar = [ShellBarItem(id: "today", icon: .today, name: "Today"), ShellBarItem(id: "calendar", icon: .calendar, name: "Calendar"),
                  ShellBarItem(id: "view:v1", icon: .view, name: "Next few days"), ShellBarItem(id: "notes", icon: .notes, name: "Notes")]
        ui.barItem = "view:v1"
        return ui
    }

    var body: some View {
        VStack(spacing: 12) {
            FrameTabBar(ui: Self.ui(current: .today, add: true), onTap: { _ in }, onHold: { _ in }, onAdd: {})
            FrameTabBar(ui: Self.ui(current: nil, add: false), onTap: { _ in }, onHold: { _ in }, onAdd: {})
            FrameTabBar(ui: Self.ui(current: .upcoming, add: true, tabs: [.upcoming, .today, .inbox]), onTap: { _ in }, onHold: { _ in }, onAdd: {})
            FrameTabBar(ui: Self.ui(current: .inbox, add: true, minimised: true), onTap: { _ in }, onHold: { _ in }, onAdd: {})
            // tab-bar-places: the person's places, a saved view open.
            FrameTabBar(ui: Self.places(), onTap: { _ in }, onHold: { _ in }, onAdd: {})
        }
    }
}

/// The tablet's rail (calm-mobile 4.2): Today current with counts, and an older web app's (Search among the tabs).
private struct RailStates: View {
    private static func ui(current: ShellTab?, projects: Bool) -> FrameUi {
        let ui = FrameUi()
        ui.current = current
        ui.projects = projects
        ui.inbox = 3
        ui.today = 12
        return ui
    }

    var body: some View {
        HStack(alignment: .top, spacing: 24) {
            FrameTabletRail(ui: Self.ui(current: .today, projects: true), onMenu: {}, onTap: { _ in }, onAdd: {})
            FrameTabletRail(ui: Self.ui(current: .projects, projects: true), onMenu: {}, onTap: { _ in }, onAdd: {})
            FrameTabletRail(ui: Self.ui(current: .inbox, projects: false), onMenu: {}, onTap: { _ in }, onAdd: {})
        }
    }
}

private struct InterWeights: View {
    @Environment(\.kit) private var kit

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            ForEach(KitGallery.everyWeight, id: \.self) { w in
                // The variable face at the weight itself, not the nearest system step.
                Text("\(w)  Today, 9:41 · Ångström café")
                    .kitFont(Tokens.TypeScale.prose, weight: w)
                    .foregroundColor(kit.color("textStrong"))
            }
        }
    }
}

private struct TypeScaleState: View {
    @Environment(\.kit) private var kit
    private let steps: [(String, TypeStep)] = [
        ("display", Tokens.TypeScale.display), ("h1", Tokens.TypeScale.h1), ("h2", Tokens.TypeScale.h2),
        ("title", Tokens.TypeScale.title), ("h3", Tokens.TypeScale.h3), ("prose", Tokens.TypeScale.prose),
        ("body", Tokens.TypeScale.body), ("meta", Tokens.TypeScale.meta), ("hint", Tokens.TypeScale.hint),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            ForEach(steps, id: \.0) { row in
                Text("\(row.0) — Plan the week").kitFont(row.1).foregroundColor(kit.color("textStrong"))
            }
        }
    }
}

private struct PriorityCircles: View {
    @Environment(\.kit) private var kit
    private let rows: [(String, CheckState, Bool, Bool)] = [
        ("open", .open, true, false), ("done", .done, true, false), ("won't do", .done, true, true), ("pending", .pending, true, false),
        ("read-only", .open, false, false), ("read-only done", .done, false, false),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(rows, id: \.0) { row in
                HStack(spacing: 0) {
                    ForEach(1...4, id: \.self) { p in
                        PriorityCircle(priority: p, state: row.1, label: "Complete task", enabled: row.2, wontDo: row.3) { _ in }
                            .frame(height: Tokens.Size.phoneRow)
                    }
                    Text(row.0).kitFont(Tokens.TypeScale.hint).foregroundColor(kit.color("muted"))
                }
            }
        }
    }
}

/// A state on the side's canvas, with its name above it.
struct GalleryFrame: View {
    let state: GalleryState
    @Environment(\.kit) private var kit

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(state.name).kitFont(Tokens.TypeScale.meta).foregroundColor(kit.color("muted"))
            state.content()
        }
        .padding(Tokens.Space.pageGutter)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(kit.color("canvas"))
    }
}
#endif
