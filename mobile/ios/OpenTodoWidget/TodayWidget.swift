import AppIntents
import SwiftUI
import UIKit
import WidgetKit

/// The Today widget (ios-shell design D8): today's and overdue open tasks from the last
/// publication, the count in the header, the update time in the footer, and counts only
/// when the account is locked. It reads the App Group file and never makes a request.
/// On iOS 17 each row has a completion circle (ios-widget-complete D1).
struct TodayEntry: TimelineEntry {
    let date: Date
    let publication: WidgetPublication.Publication?
    /// The rows ticked on the widget that no publication has confirmed yet.
    var hidden: Set<String> = []
}

struct TodayProvider: TimelineProvider {
    func placeholder(in context: Context) -> TodayEntry {
        TodayEntry(date: Date(), publication: WidgetPublication.Publication(
            updatedAt: Date().timeIntervalSince1970 * 1000, locked: false, count: 3, overdue: 1,
            tasks: [
                .init(id: "1", title: "Call the plumber", time: "09:00", priority: 2, overdue: true),
                .init(id: "2", title: "Send the invoice", time: "11:30", priority: 1, overdue: false),
                .init(id: "3", title: "Water the plants", time: nil, priority: 4, overdue: false),
            ],
            inbox: .init(count: 2, tasks: [
                .init(id: "4", title: "Plan the trip", time: nil, priority: 4, overdue: false),
                .init(id: "5", title: "Read the article", time: nil, priority: 3, overdue: false),
            ])))
    }

    private func entry(at date: Date) -> TodayEntry {
        TodayEntry(date: date, publication: WidgetPublication.load(), hidden: WidgetPublication.hidden(now: date))
    }

    func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
        completion(entry(at: Date()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
        // Reloaded whenever the app publishes or a row is ticked; a second entry shows a
        // hidden row again once its 30 minutes are over (ios-widget-complete D3).
        let now = Date()
        var entries = [entry(at: now)]
        if let back = WidgetPublication.nextReturn(after: now) { entries.append(entry(at: back)) }
        // The rows' deadline countdowns move at the start of the app's next day (widget-rows-like-app D2),
        // and WidgetKit asks again after it, so they keep moving on the days the app does not run.
        guard let next = WidgetPublication.load()?.nextDayStart(after: now) else {
            return completion(Timeline(entries: entries, policy: .never))
        }
        entries.append(entry(at: next))
        completion(Timeline(entries: entries.sorted { $0.date < $1.date }, policy: .atEnd))
    }
}

/// The completion circle's action (ios-widget-complete D1, D2): hides the row and queues the
/// tick for the web app, which completes the task as its own op the next time the app runs.
/// Runs in the widget's process, writes no task data and makes no request.
struct CompleteTaskIntent: AppIntent {
    static let title: LocalizedStringResource = "Complete task"
    static let isDiscoverable = false

    @Parameter(title: "Task")
    var taskID: String

    init() {}

    init(taskID: String) {
        self.taskID = taskID
    }

    func perform() async throws -> some IntentResult {
        WidgetPublication.complete(taskID: taskID)
        return .result()
    }
}

struct TodayWidgetView: View {
    let entry: TodayEntry
    var rowLimit = 5

    private var rows: [WidgetPublication.Task] {
        Array((entry.publication?.visibleTasks(hidden: entry.hidden) ?? []).prefix(rowLimit))
    }

    private var updated: String {
        guard let at = entry.publication?.updatedAt, at > 0 else { return "" }
        let date = Date(timeIntervalSince1970: at / 1000)
        return String(localized: "Updated \(date.formatted(date: .omitted, time: .shortened))")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text("Today").font(.headline)
                Spacer()
                Text(header).font(.subheadline).foregroundStyle(.secondary)
            }
            if entry.publication == nil {
                Text("Open OpenTodo to fill this widget.").font(.caption).foregroundStyle(.secondary)
            } else if rows.isEmpty {
                Text(entry.publication?.locked == true && count > 0 ? "Locked. Open OpenTodo to see your tasks." : "Nothing left for today.")
                    .font(.caption).foregroundStyle(.secondary)
            } else {
                TaskRows(tasks: rows, publication: entry.publication, now: entry.date)
            }
            Spacer(minLength: 0)
            if !updated.isEmpty { Text(updated).font(.caption2).foregroundStyle(.tertiary) }
        }
        .modifier(WidgetBackground())
    }

    private var count: Int { entry.publication?.visibleCount(hidden: entry.hidden) ?? 0 }

    private var header: String {
        let overdue = entry.publication?.visibleOverdue(hidden: entry.hidden) ?? 0
        return overdue > 0 ? String(localized: "\(count) today · \(overdue) overdue") : String(localized: "\(count) today")
    }
}

/// The Today and Inbox widgets' rows, as the app's compact row (widget-rows-like-app D1, D4): the
/// priority circle, the title and, on the same line, the muted details (overdue mark, time,
/// deadline, subtasks done of all). One line each, closely spaced, so the medium size holds five.
struct TaskRows: View {
    let tasks: [WidgetPublication.Task]
    let publication: WidgetPublication.Publication?
    let now: Date

    private var canComplete: Bool { publication?.canComplete ?? false }
    private var today: String { publication?.logicalToday(now: now) ?? WidgetPublication.day(now, calendar: .current) }

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            ForEach(tasks, id: \.id) { task in
                HStack(spacing: 6) {
                    circle(task)
                    // No force unwrap: the id is the server's data, and a widget that crashes
                    // shows nothing at all. A row without a usable link is shown, not tappable.
                    if let link = task.link {
                        Link(destination: link) { row(task) }
                    } else {
                        row(task)
                    }
                }
            }
        }
    }

    /// The circle completes the task on iOS 17 when the web app can (ios-widget-complete D1); otherwise it
    /// only marks the priority, as below iOS 17 a widget cannot run an intent.
    @ViewBuilder
    private func circle(_ task: WidgetPublication.Task) -> some View {
        if #available(iOS 17.0, *) {
            if canComplete {
                // 24 pt wide, the whole width tappable (WCAG 2.5.8), the row's height unchanged.
                Button(intent: CompleteTaskIntent(taskID: task.id)) {
                    PriorityCircle(priority: task.priority).frame(width: 24).contentShape(Rectangle())
                }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text("Complete \(task.title ?? String(localized: "Task"))"))
            } else {
                PriorityCircle(priority: task.priority).frame(width: 24).accessibilityHidden(true)
            }
        } else {
            PriorityCircle(priority: task.priority).frame(width: 24).accessibilityHidden(true)
        }
    }

    private func row(_ task: WidgetPublication.Task) -> some View {
        let deadline = deadlineText(task)
        return HStack(spacing: 6) {
            Text(task.title ?? "Task").lineLimit(1).font(.caption)
            Spacer(minLength: 4)
            if task.overdue { Image(systemName: "exclamationmark.circle").font(.caption2).foregroundStyle(PriorityColour.overdue) }
            if let time = task.time { Text(time).font(.caption2).foregroundStyle(.secondary) }
            if let deadline {
                Label(deadline.shown, systemImage: "hourglass").labelStyle(.compact)
                    .foregroundStyle(deadline.late ? PriorityColour.overdue : Color.secondary)
            }
            if let sub = task.subtasks {
                // Numbers, never a catalog key: a String, not a literal.
                let count = "\(sub.done)/\(sub.total)"
                Label(count, systemImage: "checklist").labelStyle(.compact).foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(label(task, deadline: deadline)))
    }

    /// The deadline as the app's row writes it (lib/dates describeDeadline, deadline-dates D1): the countdown, or
    /// the date when the account shows deadlines as dates; late on and after its day (widget-rows-like-app D2).
    private func deadlineText(_ task: WidgetPublication.Task) -> (shown: String, countdown: String, late: Bool)? {
        guard let deadline = task.deadline, let days = WidgetPublication.deadlineDays(deadline, today: today) else { return nil }
        let countdown = days > 0 ? String(localized: "\(days)d") : days == 0 ? String(localized: "Today") : String(localized: "\(-days)d over")
        let shown = publication?.deadlineDates == true ? Self.date(deadline, template: "MMMd") : countdown
        return (shown, countdown, WidgetPublication.deadlineLate(days: days, deadline: deadline, due: task.due))
    }

    /// The row's accessible name (widget-rows-like-app D5): every part in words, priority and deadline included.
    private func label(_ task: WidgetPublication.Task, deadline: (shown: String, countdown: String, late: Bool)?) -> String {
        var parts = [task.title ?? String(localized: "Task")]
        if task.flagged { parts.append(String(localized: "Priority \(task.priority)")) }
        // Said in words, not by the red mark alone (D5).
        if task.overdue { parts.append(String(localized: "Overdue")) }
        if let time = task.time { parts.append(time) }
        if let deadline, let day = task.deadline { parts.append(String(localized: "Deadline \(Self.date(day, template: "EEEMMMd")), \(deadline.countdown)")) }
        if let sub = task.subtasks { parts.append(String(localized: "\(sub.done) of \(sub.total) subtasks completed")) }
        return parts.joined(separator: ", ")
    }

    /// `YYYY-MM-DD` in the phone's own pattern for `template` ("Oct 25", "Sun, Oct 25").
    private static func date(_ day: String, template: String) -> String {
        let utc = TimeZone(identifier: "UTC")!
        let parser = DateFormatter()
        parser.locale = Locale(identifier: "en_US_POSIX")
        parser.timeZone = utc
        parser.dateFormat = "yyyy-MM-dd"
        guard let date = parser.date(from: day) else { return day }
        let out = DateFormatter()
        out.timeZone = utc
        out.setLocalizedDateFormatFromTemplate(template)
        return out.string(from: date)
    }
}

/// A task's circle in its priority's colour, as the app's priority ring (rowTone PRIORITY_RING,
/// widget-rows-like-app D3): P1 filled more than P2, P3 a ring, P4 neutral.
struct PriorityCircle: View {
    let priority: Int

    var body: some View {
        let colour = PriorityColour.of(priority)
        ZStack {
            if let fill = PriorityColour.fill(priority) { Circle().fill(colour.opacity(fill)) }
            Circle().strokeBorder(colour, lineWidth: 1.5)
        }
        .frame(width: 13, height: 13)
    }
}

/// The web app's priority tokens `--ot-p1` to `--ot-p3` (web/src/index.css) in light and dark, as the
/// Android app's `priority_1` to `priority_3`; P4 is the system's secondary colour. `overdue` is the
/// Android widgets' `overdue` pair, readable as small text on the widget (4.5:1), unlike the system red.
enum PriorityColour {
    static let light: [Int: UInt32] = [1: 0xDC2626, 2: 0xEA580C, 3: 0x2563EB]
    static let dark: [Int: UInt32] = [1: 0xF87171, 2: 0xFB923C, 3: 0x60A5FA]
    static let overdueLight: UInt32 = 0xBF3530
    static let overdueDark: UInt32 = 0xFF7A73

    static func of(_ priority: Int) -> Color {
        guard let l = light[priority], let d = dark[priority] else { return .secondary }
        return dynamic(light: l, dark: d)
    }

    /// A late deadline and an overdue task's mark.
    static let overdue = dynamic(light: overdueLight, dark: overdueDark)

    private static func dynamic(light: UInt32, dark: UInt32) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? rgb(dark) : rgb(light) })
    }

    /// How much of the circle is filled: P1 more than P2, so the levels differ by more than hue.
    static func fill(_ priority: Int) -> Double? { priority == 1 ? 0.55 : priority == 2 ? 0.25 : nil }

    private static func rgb(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}

/// An icon and its text at the details' size, closer together than a Label's default.
private struct CompactLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 2) {
            configuration.icon.imageScale(.small)
            configuration.title
        }
        .font(.caption2)
    }
}

private extension LabelStyle where Self == CompactLabelStyle {
    static var compact: CompactLabelStyle { CompactLabelStyle() }
}

/// iOS 17 paints the widget's own background; iOS 16 still shows the system's.
struct WidgetBackground: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 17.0, *) {
            content.containerBackground(.fill.tertiary, for: .widget)
        } else {
            content.padding()
        }
    }
}

/// Small has a single destination and no task links or completion controls.
private struct CompactTaskWidget: View {
    @Environment(\.dynamicTypeSize) private var typeSize

    let title: LocalizedStringKey
    let empty: LocalizedStringKey
    let destination: URL?
    let hasPublication: Bool
    let locked: Bool
    let count: Int
    let tasks: [WidgetPublication.Task]
    var showHeader = true
    var rowLimit = 3

    private var shown: ArraySlice<WidgetPublication.Task> { tasks.prefix(typeSize.isAccessibilitySize ? 1 : rowLimit) }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if showHeader {
                HStack {
                    Text(title).font(.headline).lineLimit(1)
                    Spacer(minLength: 4)
                    if hasPublication { Text(count, format: .number).font(.subheadline).foregroundStyle(.secondary) }
                }
            }
            if !hasPublication {
                Text("Open OpenTodo to fill this widget.").font(.caption).foregroundStyle(.secondary)
            } else if locked {
                Text("Locked. Open OpenTodo to see your tasks.").font(.caption).foregroundStyle(.secondary)
            } else if tasks.isEmpty {
                Text(empty).font(.caption).foregroundStyle(.secondary)
            } else {
                ForEach(shown, id: \.id) { task in
                    HStack(alignment: .top, spacing: 5) {
                        Capsule()
                            .fill(PriorityColour.of(task.priority))
                            .frame(width: 2, height: 10)
                            .padding(.top, 2)
                            .accessibilityHidden(true)
                        Text(task.title ?? "Task")
                            .font(.caption)
                            .lineLimit(2)
                    }
                }
                if count > shown.count {
                    Text("\(count - shown.count) more").font(.caption2).foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
        }
        .modifier(WidgetBackground())
        .widgetURL(destination)
    }
}

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetPublication.kind, provider: TodayProvider()) { entry in
            TodayWidgetFamilyView(entry: entry)
        }
        .configurationDisplayName("Today")
        .description("Today's and overdue tasks from your own server.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

/// The Inbox widget (inbox-widget D1): the app's Inbox from the same publication, in the app's
/// order, with the Today widget's circles and row links; a tap elsewhere opens the Inbox.
struct InboxWidgetView: View {
    let entry: TodayEntry
    var rowLimit = 5

    private var rows: [WidgetPublication.Task] {
        Array((entry.publication?.visibleInbox(hidden: entry.hidden) ?? []).prefix(rowLimit))
    }

    private var count: Int { entry.publication?.visibleInboxCount(hidden: entry.hidden) ?? 0 }

    private var updated: String {
        guard let at = entry.publication?.updatedAt, at > 0 else { return "" }
        let date = Date(timeIntervalSince1970: at / 1000)
        return String(localized: "Updated \(date.formatted(date: .omitted, time: .shortened))")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text("Inbox").font(.headline)
                Spacer()
                if entry.publication?.inbox != nil { Text(count, format: .number).font(.subheadline).foregroundStyle(.secondary) }
            }
            if entry.publication?.inbox == nil {
                Text("Open OpenTodo to fill this widget.").font(.caption).foregroundStyle(.secondary)
            } else if rows.isEmpty {
                Text(entry.publication?.locked == true && count > 0 ? "Locked. Open OpenTodo to see your tasks." : "Nothing in the Inbox.")
                    .font(.caption).foregroundStyle(.secondary)
            } else {
                TaskRows(tasks: rows, publication: entry.publication, now: entry.date)
            }
            Spacer(minLength: 0)
            if !updated.isEmpty { Text(updated).font(.caption2).foregroundStyle(.tertiary) }
        }
        .modifier(WidgetBackground())
        .widgetURL(URL(string: "opentodo://inbox"))
    }
}

struct InboxWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetPublication.inboxKind, provider: TodayProvider()) { entry in
            InboxWidgetFamilyView(entry: entry)
        }
        .configurationDisplayName("Inbox")
        .description("Your tasks without a project or a date")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

/// A separate Small Today choice that spends the header space on another task row.
struct TodayMoreWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetPublication.todayMoreKind, provider: TodayProvider()) { entry in
            CompactTaskWidget(title: "Today", empty: "Nothing left for today.",
                              destination: URL(string: "opentodo://today"),
                              hasPublication: entry.publication != nil, locked: entry.publication?.locked == true,
                              count: entry.publication?.visibleCount(hidden: entry.hidden) ?? 0,
                              tasks: entry.publication?.visibleTasks(hidden: entry.hidden) ?? [],
                              showHeader: false, rowLimit: 4)
        }
        .configurationDisplayName("Today: More")
        .description("More Today tasks, without the header")
        .supportedFamilies([.systemSmall])
    }
}

private struct TodayWidgetFamilyView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TodayEntry

    var body: some View {
        if family == .systemSmall {
            CompactTaskWidget(title: "Today", empty: "Nothing left for today.",
                              destination: URL(string: "opentodo://today"),
                              hasPublication: entry.publication != nil, locked: entry.publication?.locked == true,
                              count: entry.publication?.visibleCount(hidden: entry.hidden) ?? 0,
                              tasks: entry.publication?.visibleTasks(hidden: entry.hidden) ?? [])
        } else {
            TodayWidgetView(entry: entry, rowLimit: family == .systemLarge ? 8 : 5)
        }
    }
}

private struct InboxWidgetFamilyView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TodayEntry

    var body: some View {
        if family == .systemSmall {
            CompactTaskWidget(title: "Inbox", empty: "Nothing in the Inbox.",
                              destination: URL(string: "opentodo://inbox"),
                              hasPublication: entry.publication?.inbox != nil, locked: entry.publication?.locked == true,
                              count: entry.publication?.visibleInboxCount(hidden: entry.hidden) ?? 0,
                              tasks: entry.publication?.visibleInbox(hidden: entry.hidden) ?? [])
        } else {
            InboxWidgetView(entry: entry, rowLimit: family == .systemLarge ? 8 : 5)
        }
    }
}

@main
struct OpenTodoWidgets: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        TodayMoreWidget()
        FocusActivityWidget()
        CompletedWidget()
        InboxWidget()
    }
}
