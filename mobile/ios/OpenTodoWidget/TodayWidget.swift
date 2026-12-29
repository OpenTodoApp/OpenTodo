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
    /// What was done today, for the ring (widget-ring-dial D1); nil from an older web app.
    var completed: WidgetPublication.Completed? = nil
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
        TodayEntry(date: date, publication: WidgetPublication.load(), hidden: WidgetPublication.hidden(now: date), completed: WidgetPublication.loadCompleted())
    }

    func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
        completion(entry(at: Date()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
        // Reloaded whenever the app publishes or a row is ticked; a second entry shows a
        // hidden row again once its 30 minutes are over (ios-widget-complete D3).
        let now = Date()
        var entries = [entry(at: now)]
        // The dial's hands and the minutes to the next task move each minute for the next hour
        // (widget-ring-dial D2, D4); WidgetKit asks again after the last entry.
        let minute = Calendar.current.dateInterval(of: .minute, for: now)?.start ?? now
        for step in 1...60 { entries.append(entry(at: minute.addingTimeInterval(Double(step) * 60))) }
        if let back = WidgetPublication.nextReturn(after: now) { entries.append(entry(at: back)) }
        // The rows' deadline countdowns move at the start of the app's next day (widget-rows-like-app D2),
        // and WidgetKit asks again after it, so they keep moving on the days the app does not run.
        if let next = WidgetPublication.load()?.nextDayStart(after: now), next < minute.addingTimeInterval(3600) { entries.append(entry(at: next)) }
        completion(Timeline(entries: entries.sorted { $0.date < $1.date }, policy: .atEnd))
    }
}

/// The day as the Today widget draws it (widget-ring-dial D1, D2): what is done and open, the next
/// task and the dots of the dial, from the publication and the rows ticked on the widget.
struct TodayDay {
    let entry: TodayEntry

    var publication: WidgetPublication.Publication? { entry.publication }
    var locked: Bool { publication?.locked ?? false }
    var rows: [WidgetPublication.Task] { publication?.visibleTasks(hidden: entry.hidden) ?? [] }
    var open: Int { publication?.visibleCount(hidden: entry.hidden) ?? 0 }
    var overdue: Int { publication?.visibleOverdue(hidden: entry.hidden) ?? 0 }
    var now: Int { DayDial.minutes(of: entry.date) }

    /// Done today: the published count plus the rows ticked here and not yet confirmed (D1); nil
    /// from an older web app, which then gets no ring.
    var done: Int? {
        guard let completed = entry.completed else { return nil }
        let ticked = (publication?.tasks ?? []).filter { entry.hidden.contains($0.id) }.count
        return completed.today + ticked
    }

    var fraction: Double { DayDial.fraction(done: done ?? 0, open: open) }
    var total: Int { (done ?? 0) + open }

    /// The next task (D2), among the rows still shown; none while locked.
    var next: WidgetPublication.Task? {
        let today = rows.filter { !$0.overdue }
        let i = DayDial.next(times: today.map { DayDial.minutes($0.time) }, done: today.map { _ in false }, now: now)
        return i.map { today[$0] } ?? rows.first
    }

    /// The words for the minutes to the next task, nil without a time still ahead.
    var wait: String? {
        guard let next, !next.overdue, let left = DayDial.until(DayDial.minutes(next.time), now: now) else { return nil }
        return DayDial.inWords(left)
    }

    /// Today's tasks with a time (D4): a ticked one drawn done.
    var dots: [DayDot] {
        guard !locked else { return [] }
        let nextID = next?.id
        return (publication?.tasks ?? []).filter { !$0.overdue }.compactMap { t in
            DayDial.minutes(t.time).map { DayDot(minutes: $0, done: entry.hidden.contains(t.id), next: t.id == nextID && !entry.hidden.contains(t.id)) }
        }
    }
}

struct TodayWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TodayEntry

    private var day: TodayDay { TodayDay(entry: entry) }

    var body: some View {
        switch family {
        case .systemSmall: small.modifier(WidgetBackground()).tint(WidgetLook.accent)
        case .systemLarge: large.modifier(WidgetBackground()).tint(WidgetLook.accent)
        case .accessoryCircular: TodayLockCircular(day: day)
        case .accessoryRectangular: TodayLockRectangular(day: day)
        case .accessoryInline: TodayLockInline(day: day)
        default: medium.modifier(WidgetBackground()).tint(WidgetLook.accent)
        }
    }

    // MARK: Home Screen (D1, D2, D3)

    @ViewBuilder
    private func ring(_ size: CGFloat, line: CGFloat, @ViewBuilder label: @escaping () -> some View) -> some View {
        if day.done != nil {
            DayRing(fraction: day.fraction, lineWidth: line, label: label).frame(width: size, height: size)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text("\(day.done ?? 0) of \(day.total) done today"))
        } else {
            label().frame(width: size, height: size)
        }
    }

    private var empty: Text? {
        if entry.publication == nil { return Text("Open OpenTodo to fill this widget.") }
        if day.rows.isEmpty { return Text(day.locked && day.open > 0 ? "Locked. Open OpenTodo to see your tasks." : "Nothing left for today.") }
        return nil
    }

    private var small: some View {
        VStack(spacing: 6) {
            ring(92, line: 11) {
                VStack(spacing: 0) {
                    Text(day.open, format: .number).font(.title.weight(.bold)).monospacedDigit()
                    Text("to do").font(.caption2).foregroundStyle(.secondary)
                }
            }
            .frame(maxHeight: .infinity)
            if let next = day.next {
                (Text(next.time.map { "\($0) " } ?? "").foregroundColor(WidgetLook.accent).fontWeight(.semibold) + Text(next.title ?? String(localized: "Task")))
                    .font(.caption).lineLimit(1)
            } else if let empty {
                empty.font(.caption2).foregroundStyle(.secondary).lineLimit(2).multilineTextAlignment(.center)
            }
        }
        .widgetURL(WidgetPublication.todayLink)
    }

    private var medium: some View {
        HStack(spacing: 16) {
            ring(108, line: 10) {
                VStack(spacing: 1) {
                    if let done = day.done {
                        Text(verbatim: "\(done)/\(day.total)").font(.title2.weight(.bold)).monospacedDigit()
                        Text("done today").font(.caption2).foregroundStyle(.secondary)
                    } else {
                        Text(day.open, format: .number).font(.title.weight(.bold)).monospacedDigit()
                        Text("to do").font(.caption2).foregroundStyle(.secondary)
                    }
                }
            }
            VStack(alignment: .leading, spacing: 3) {
                if let next = day.next {
                    Text("Next").font(.caption2.weight(.semibold)).textCase(.uppercase).foregroundStyle(.secondary)
                    Text(next.title ?? String(localized: "Task")).font(.headline).lineLimit(2)
                    if let line = nextLine(next) { Text(line).font(.footnote).foregroundStyle(.secondary).lineLimit(1) }
                    doneButton(next).padding(.top, 4)
                } else if let empty {
                    empty.font(.caption).foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .widgetURL(day.next?.link(in: WidgetPublication.todayLink) ?? WidgetPublication.todayLink)
    }

    private func nextLine(_ next: WidgetPublication.Task) -> String? {
        if next.overdue { return String(localized: "Overdue") }
        switch (next.time, day.wait) {
        case let (time?, wait?): return "\(time) · \(wait)"
        case let (time?, nil): return time
        default: return nil
        }
    }

    /// Done completes the next task as its circle does (D3), on iOS 17 and when the web app can.
    @ViewBuilder
    private func doneButton(_ next: WidgetPublication.Task) -> some View {
        if #available(iOS 17.0, *), entry.publication?.canComplete == true {
            Button(intent: CompleteTaskIntent(taskID: next.id)) {
                Text("Done").font(.footnote.weight(.semibold)).padding(.horizontal, 14).padding(.vertical, 6)
                    .background(Capsule().fill(WidgetLook.accent)).foregroundStyle(WidgetLook.onAccent)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text("Complete \(next.title ?? String(localized: "Task"))"))
        }
    }

    private var large: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 12) {
                ring(64, line: 9) {
                    if let done = day.done {
                        Text(verbatim: "\(Int((Double(done) / Double(max(1, day.total)) * 100).rounded()))%").font(.subheadline.weight(.bold)).monospacedDigit()
                    } else {
                        Text(day.open, format: .number).font(.headline.weight(.bold))
                    }
                }
                VStack(alignment: .leading, spacing: 1) {
                    Text("Today").font(.title3.weight(.semibold))
                    Text(summary).font(.footnote).foregroundStyle(.secondary)
                }
            }
            if let empty {
                empty.font(.caption).foregroundStyle(.secondary)
            } else {
                TaskRows(tasks: Array(day.rows.prefix(9)), list: WidgetPublication.todayLink, publication: entry.publication, now: entry.date)
            }
            Spacer(minLength: 0)
            Link(destination: URL(string: "opentodo://add")!) {
                Label("Add task", systemImage: "plus").font(.footnote).foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 12).padding(.vertical, 8)
                    .background(Capsule().fill(.primary.opacity(0.07)))
            }
        }
    }

    private var summary: String {
        guard let done = day.done else {
            return day.overdue > 0 ? String(localized: "\(day.open) today · \(day.overdue) overdue") : String(localized: "\(day.open) today")
        }
        return String(localized: "\(done) of \(day.total) done · \(day.open) to do")
    }
}

// MARK: Lock Screen (widget-ring-dial D4)

struct TodayLockCircular: View {
    let day: TodayDay

    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            if day.locked || day.publication == nil {
                Text(day.open, format: .number).font(.title2.weight(.bold))
            } else {
                DayDialView(dots: day.dots, now: day.now, ticks: false).padding(4)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(TodayLockInline.words(day)))
        .widgetURL(WidgetPublication.todayLink)
    }
}

struct TodayLockRectangular: View {
    let day: TodayDay

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            if let next = day.next, !day.locked {
                HStack(spacing: 4) {
                    if let wait = day.wait { Text(wait).fontWeight(.semibold).widgetAccentableIfAvailable() }
                    Text(next.title ?? String(localized: "Task")).lineLimit(1).privacySensitive()
                }
                .font(.headline)
                if !day.dots.isEmpty { DayLineView(dots: day.dots, now: day.now) }
                else { Text("\(day.open) today").font(.caption).foregroundStyle(.secondary) }
            } else {
                Text("\(day.open) today").font(.headline)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .widgetURL(day.next?.link(in: WidgetPublication.todayLink) ?? WidgetPublication.todayLink)
    }
}

struct TodayLockInline: View {
    let day: TodayDay

    static func words(_ day: TodayDay) -> String {
        guard !day.locked, let next = day.next else { return String(localized: "\(day.open) today") }
        let title = next.title ?? String(localized: "Task")
        return day.wait.map { "\($0) · \(title)" } ?? title
    }

    var body: some View {
        Text(Self.words(day)).privacySensitive(!day.locked && day.next != nil)
    }
}

/// The Today and Inbox widgets' rows, as the app's compact row (widget-rows-like-app D1, D4): the
/// priority circle, the title and, on the same line, the muted details (overdue mark, time,
/// deadline, subtasks done of all). One line each, closely spaced, so the medium size holds five.
struct TaskRows: View {
    let tasks: [WidgetPublication.Task]
    /// The widget's own list, which a row's task opens over (task-back-returns D2).
    let list: URL?
    let publication: WidgetPublication.Publication?
    let now: Date
    /// The muted details at the end of the line; the Today list's small size has room for the title only.
    var details: Bool = true

    private var canComplete: Bool { publication?.canComplete ?? false }
    private var today: String { publication?.logicalToday(now: now) ?? WidgetPublication.day(now, calendar: .current) }

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            ForEach(tasks, id: \.id) { task in
                HStack(spacing: 6) {
                    circle(task)
                    // No force unwrap: the id is the server's data, and a widget that crashes
                    // shows nothing at all. A row without a usable link is shown, not tappable.
                    if let link = task.link(in: list) {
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
            if details { detailViews(task, deadline: deadline) }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(label(task, deadline: deadline)))
    }

    @ViewBuilder
    private func detailViews(_ task: WidgetPublication.Task, deadline: (shown: String, countdown: String, late: Bool)?) -> some View {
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

/// iOS 17 paints the widget's own background; iOS 16 still shows the system's. With a theme of the
/// account's own, the theme's surface (glow-and-widget-colours D2).
struct WidgetBackground: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 17.0, *) {
            if let surface = WidgetLook.surface {
                content.containerBackground(surface, for: .widget)
            } else {
                content.containerBackground(.fill.tertiary, for: .widget)
            }
        } else {
            content.padding()
        }
    }
}

/// The widgets' colours: the account's theme when it has one of its own (`WidgetColours`), each side
/// following the phone's light or dark; otherwise the widgets' own Calma accent and the system's fill.
enum WidgetLook {
    private static var colours: WidgetColours.Pair? { WidgetColours.load() }

    static var accent: Color { colours.map { dynamic($0.light.accent, $0.dark.accent) } ?? CalmaAccent.color }
    static var onAccent: Color { colours.map { dynamic($0.light.onAccent, $0.dark.onAccent) } ?? CalmaAccent.on }
    static var surface: Color? { colours.map { dynamic($0.light.surface, $0.dark.surface) } }

    private static func dynamic(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? rgb(dark) : rgb(light) })
    }

    private static func rgb(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetPublication.kind, provider: TodayProvider()) { entry in
            TodayWidgetView(entry: entry)
        }
        .configurationDisplayName("Today")
        .description("Today's and overdue tasks from your own server.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

/// The Inbox widget (inbox-widget D1): the app's Inbox from the same publication, in the app's
/// order, with the Today widget's circles and row links; a tap elsewhere opens the Inbox.
struct InboxWidgetView: View {
    let entry: TodayEntry

    private var rows: [WidgetPublication.Task] {
        Array((entry.publication?.visibleInbox(hidden: entry.hidden) ?? []).prefix(5))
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
                TaskRows(tasks: rows, list: WidgetPublication.inboxLink, publication: entry.publication, now: entry.date)
            }
            Spacer(minLength: 0)
            if !updated.isEmpty { Text(updated).font(.caption2).foregroundStyle(.tertiary) }
        }
        .modifier(WidgetBackground())
        .widgetURL(WidgetPublication.inboxLink)
    }
}

struct InboxWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetPublication.inboxKind, provider: TodayProvider()) { entry in
            InboxWidgetView(entry: entry)
        }
        .configurationDisplayName("Inbox")
        .description("Your tasks without a project or a date")
        .supportedFamilies([.systemMedium])
    }
}

// MARK: Today list (today-list-widget)

/// The Today list widget (today-list-widget D1): today's and overdue tasks as a plain list with the
/// completion circles, in every size, like a reminders list; the ring stays the Today widget's.
/// Same publication, rows and taps as the Today widget's large size.
struct TodayListWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TodayEntry

    private var day: TodayDay { TodayDay(entry: entry) }

    /// The lines that fit under the header (D2), the last one taken by "+N more" when tasks are left over.
    private var capacity: Int { family == .systemLarge ? 13 : 5 }

    private var shown: [WidgetPublication.Task] {
        Array(day.rows.prefix(day.open > capacity ? capacity - 1 : capacity))
    }

    private var more: Int { max(0, day.open - shown.count) }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text("Today").font(.headline).lineLimit(1)
                Spacer(minLength: 4)
                if entry.publication != nil {
                    Text(day.open, format: .number).font(.headline.weight(.bold)).monospacedDigit().foregroundStyle(WidgetLook.accent)
                }
            }
            if entry.publication == nil {
                Text("Open OpenTodo to fill this widget.").font(.caption).foregroundStyle(.secondary)
            } else if shown.isEmpty {
                Text(day.locked && day.open > 0 ? "Locked. Open OpenTodo to see your tasks." : "Nothing left for today.")
                    .font(.caption).foregroundStyle(.secondary)
            } else {
                TaskRows(tasks: shown, list: WidgetPublication.todayLink, publication: entry.publication, now: entry.date, details: family != .systemSmall)
                if more > 0 {
                    Text("+\(more) more").font(.caption2).foregroundStyle(.secondary).padding(.leading, 30)
                }
            }
            Spacer(minLength: 0)
        }
        .modifier(WidgetBackground())
        .tint(WidgetLook.accent)
        .widgetURL(WidgetPublication.todayLink)
    }
}

struct TodayListWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetPublication.todayListKind, provider: TodayProvider()) { entry in
            TodayListWidgetView(entry: entry)
        }
        .configurationDisplayName("Today list")
        .description("Today's and overdue tasks to tick off")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

// MARK: List widget (widget-list-choice; once the Project widget: ios-project-widget, widget-saved-view)

/// A list the List widget can show: Today, Upcoming or the Inbox, or a project or saved view from the
/// last publication, picked in the widget's settings, never fetched. A saved view's id carries the
/// `view:` prefix, the app's own lists `list:` (widget-list-choice D1).
@available(iOS 17.0, *)
struct WidgetListEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "List"
    static let defaultQuery = WidgetListQuery()

    let id: String
    let name: String
    let isView: Bool

    var displayRepresentation: DisplayRepresentation {
        if id.hasPrefix("list:") { return DisplayRepresentation(title: "\(name)") }
        let kind: LocalizedStringResource = isView ? "Saved view" : "Project"
        return DisplayRepresentation(title: "\(name)", subtitle: kind)
    }
}

@available(iOS 17.0, *)
struct WidgetListQuery: EntityQuery {
    /// Today, Upcoming and the Inbox first, then the projects and the saved views (widget-list-choice D1).
    private func all() -> [WidgetListEntity] {
        let own = [
            WidgetListEntity(id: WidgetPublication.todayChoice, name: String(localized: "Today"), isView: false),
            WidgetListEntity(id: WidgetPublication.upcomingChoice, name: String(localized: "Upcoming"), isView: false),
            WidgetListEntity(id: WidgetPublication.inboxChoice, name: String(localized: "Inbox"), isView: false),
        ]
        return own + (WidgetPublication.load()?.pickable ?? []).map { WidgetListEntity(id: $0.choice, name: $0.name, isView: $0.isView) }
    }

    func entities(for identifiers: [WidgetListEntity.ID]) async throws -> [WidgetListEntity] {
        all().filter { identifiers.contains($0.id) }
    }

    func suggestedEntities() async throws -> [WidgetListEntity] { all() }
}

/// The List widget's settings: the list it shows (each widget its own); none picked is Today.
@available(iOS 17.0, *)
struct ProjectWidgetIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "List"
    static let description = IntentDescription("Pick the list to show.")

    @Parameter(title: "List")
    var list: WidgetListEntity?

    init() {}
}

struct ProjectEntry: TimelineEntry {
    let date: Date
    let publication: WidgetPublication.Publication?
    /// The widget's choice: `list:today`, `list:upcoming`, `list:inbox`, a project's id, or a saved
    /// view's with `view:`; nil before one is picked, which shows Today (widget-list-choice D1).
    let choice: String?
    var hidden: Set<String> = []
}

@available(iOS 17.0, *)
struct ProjectProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> ProjectEntry {
        ProjectEntry(date: Date(), publication: WidgetPublication.Publication(
            updatedAt: Date().timeIntervalSince1970 * 1000, locked: false, count: 3, overdue: 0, tasks: [
                .init(id: "1", title: "Fix the gate", time: nil, priority: 2, overdue: false),
                .init(id: "2", title: "Order seeds", time: nil, priority: 4, overdue: false),
                .init(id: "3", title: "Book the plumber", time: "09:00", priority: 4, overdue: false),
            ]), choice: nil)
    }

    private func entry(_ configuration: ProjectWidgetIntent, at date: Date) -> ProjectEntry {
        ProjectEntry(date: date, publication: WidgetPublication.load(), choice: configuration.list?.id, hidden: WidgetPublication.hidden(now: date))
    }

    func snapshot(for configuration: ProjectWidgetIntent, in context: Context) async -> ProjectEntry {
        entry(configuration, at: Date())
    }

    func timeline(for configuration: ProjectWidgetIntent, in context: Context) async -> Timeline<ProjectEntry> {
        // Reloaded whenever the app publishes or a row is ticked; a later entry shows a hidden row again.
        let now = Date()
        var entries = [entry(configuration, at: now)]
        if let back = WidgetPublication.nextReturn(after: now) { entries.append(entry(configuration, at: back)) }
        return Timeline(entries: entries, policy: .atEnd)
    }
}

/// What the List widget draws for its choice (widget-list-choice D1, D2): the list's name, its rows
/// and count once the ticked ones are left out, what a tap opens and what its + opens.
struct WidgetListContent {
    let title: String
    let rows: [WidgetPublication.Task]
    let count: Int
    let link: URL?
    let add: URL?
    /// Upcoming: the rows go under a heading for their day.
    var byDay = false

    /// Nil when the choice is a project or view the publication no longer lists, or before the
    /// web app publishes the list at all (an older web app without Upcoming).
    static func of(_ entry: ProjectEntry) -> WidgetListContent? {
        guard let publication = entry.publication else { return nil }
        let hidden = entry.hidden
        let choice = entry.choice ?? WidgetPublication.todayChoice
        let add = WidgetPublication.addLink(choice)
        switch choice {
        case WidgetPublication.todayChoice:
            return WidgetListContent(title: String(localized: "Today"), rows: publication.visibleTasks(hidden: hidden),
                                     count: publication.visibleCount(hidden: hidden), link: WidgetPublication.todayLink, add: add)
        case WidgetPublication.upcomingChoice:
            guard publication.upcoming != nil else { return nil }
            return WidgetListContent(title: String(localized: "Upcoming"), rows: publication.visibleUpcoming(hidden: hidden),
                                     count: publication.visibleUpcomingCount(hidden: hidden), link: WidgetPublication.upcomingLink, add: add, byDay: true)
        case WidgetPublication.inboxChoice:
            guard publication.inbox != nil else { return nil }
            return WidgetListContent(title: String(localized: "Inbox"), rows: publication.visibleInbox(hidden: hidden),
                                     count: publication.visibleInboxCount(hidden: hidden), link: WidgetPublication.inboxLink, add: add)
        default:
            guard let list = publication.list(choice) else { return nil }
            return WidgetListContent(title: list.name ?? String(localized: "Project"), rows: publication.visibleRows(list, hidden: hidden),
                                     count: publication.visibleCount(list, hidden: hidden), link: WidgetPublication.listLink(choice), add: add)
        }
    }

    /// The rows that fit `lines` (a day's heading takes one), the last line kept for "+N more"
    /// when some are left over (widget-list-choice D3), grouped by day for Upcoming.
    func groups(lines: Int) -> (groups: [(day: String?, rows: [WidgetPublication.Task])], more: Int) {
        var groups: [(day: String?, rows: [WidgetPublication.Task])] = []
        var used = 0
        var shown = 0
        for row in rows {
            let heading = byDay && groups.last?.day != row.date
            let need = heading ? 2 : 1
            let left = rows.count - shown
            // The last line goes to "+N more" unless this row is the last one.
            let room = left > 1 || count > rows.count ? lines - 1 : lines
            guard used + need <= room else { break }
            if heading || groups.isEmpty { groups.append((day: byDay ? row.date : nil, rows: [])) }
            groups[groups.count - 1].rows.append(row)
            used += need
            shown += 1
        }
        return (groups, max(0, count - shown))
    }
}

/// The List widget (widget-list-choice): Today, Upcoming, the Inbox, a project's open tasks or a
/// saved view's, in its order with the Today widget's circles and row links; its + adds to that
/// list, and a tap elsewhere opens it. As Android's Project widget, with the app's own lists.
struct ProjectWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: ProjectEntry

    private var content: WidgetListContent? { WidgetListContent.of(entry) }

    private var lines: Int {
        switch family {
        case .systemSmall: return 5
        case .systemLarge: return 13
        default: return 5
        }
    }

    var body: some View {
        if family == .accessoryRectangular {
            lockScreen
        } else {
            home.modifier(WidgetBackground()).tint(WidgetLook.accent).widgetURL(content?.link ?? WidgetPublication.todayLink)
        }
    }

    private var home: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(content?.title ?? String(localized: "List")).font(.headline).lineLimit(1)
                Spacer(minLength: 4)
                if let content {
                    Text(content.count, format: .number).font(.headline.weight(.bold)).monospacedDigit().foregroundStyle(WidgetLook.accent)
                    // A small widget opens one address only, so its + is the medium and large sizes' (D4).
                    if family != .systemSmall, let add = content.add {
                        Link(destination: add) {
                            Image(systemName: "plus.circle.fill").font(.title3).foregroundStyle(WidgetLook.accent)
                        }
                        .accessibilityLabel(Text("Add task"))
                    }
                }
            }
            if entry.publication == nil {
                Text("Open OpenTodo to fill this widget.").font(.caption).foregroundStyle(.secondary)
            } else if let content {
                if content.rows.isEmpty {
                    Text(entry.publication?.locked == true && content.count > 0 ? "Locked. Open OpenTodo to see your tasks." : "Nothing left here.")
                        .font(.caption).foregroundStyle(.secondary)
                } else {
                    let fit = content.groups(lines: lines)
                    ForEach(Array(fit.groups.enumerated()), id: \.offset) { _, group in
                        if let day = group.day {
                            Text(Self.heading(day, today: entry.publication?.logicalToday(now: entry.date)))
                                .font(.caption2.weight(.semibold)).foregroundStyle(.secondary).textCase(.uppercase).lineLimit(1)
                        }
                        TaskRows(tasks: group.rows, list: content.link, publication: entry.publication, now: entry.date, details: family != .systemSmall)
                    }
                    if fit.more > 0 {
                        Text("+\(fit.more) more").font(.caption2).foregroundStyle(.secondary).padding(.leading, 30)
                    }
                }
            } else {
                Text(entry.choice?.hasPrefix("list:") == true ? "Open OpenTodo to fill this widget." : "This project is no longer there. Touch and hold to pick another.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
        }
    }

    /// The Lock Screen's rectangle (D3): the list's name and count, then its first two titles.
    private var lockScreen: some View {
        VStack(alignment: .leading, spacing: 1) {
            if let content {
                Text(verbatim: "\(content.title) · \(content.count)").font(.headline).lineLimit(1)
                ForEach(content.rows.prefix(2), id: \.id) { task in
                    Label(task.title ?? String(localized: "Task"), systemImage: "circle").font(.caption).lineLimit(1)
                }
                .privacySensitive()
            } else {
                Text(content?.title ?? String(localized: "List")).font(.headline)
                Text("Open OpenTodo to fill this widget.").font(.caption).lineLimit(2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .widgetURL(content?.link ?? WidgetPublication.todayLink)
    }

    /// An Upcoming day's heading: Tomorrow, or the weekday and date.
    static func heading(_ day: String, today: String?) -> String {
        let parts = day.split(separator: "-").compactMap { Int($0) }
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(identifier: "UTC") ?? .current
        guard parts.count == 3, let date = utc.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2])) else { return day }
        if let today, let start = utc.date(from: DateComponents(year: Int(today.prefix(4)), month: Int(today.dropFirst(5).prefix(2)), day: Int(today.suffix(2)))),
           utc.dateComponents([.day], from: start, to: date).day == 1 {
            return String(localized: "Tomorrow")
        }
        var style = Date.FormatStyle(date: .omitted, time: .omitted).weekday(.wide).day().month(.abbreviated)
        style.timeZone = utc.timeZone
        return date.formatted(style)
    }
}

@available(iOS 17.0, *)
struct ProjectWidget: Widget {
    var body: some WidgetConfiguration {
        // The kind stays the Project widget's, so a widget already placed keeps its project (widget-list-choice D1).
        AppIntentConfiguration(kind: WidgetPublication.projectKind, intent: ProjectWidgetIntent.self, provider: ProjectProvider()) { entry in
            ProjectWidgetView(entry: entry)
        }
        .configurationDisplayName("List")
        .description("Today, Upcoming, Inbox, a project or a saved view")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
    }
}

@main
struct OpenTodoWidgets: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        TodayListWidget()
        FocusActivityWidget()
        CompletedWidget()
        InboxWidget()
        if #available(iOS 17.0, *) {
            ProjectWidget()
            CalendarWidget()
        }
        AddWidget()
        if #available(iOS 18.0, *) {
            AddTaskControl()
        }
    }
}
