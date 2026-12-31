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
    /// The Today list widgets show Upcoming (iphone-widgets-glance D2).
    var showsUpcoming = false

    /// The Smart Stack brings the Today widgets up in the half hour before a timed task
    /// (iphone-widgets-glance D6); otherwise it leaves them where they are.
    var relevance: TimelineEntryRelevance? {
        let day = TodayDay(entry: self)
        guard !day.locked, let next = day.next, !next.overdue, let left = DayDial.until(DayDial.minutes(next.time), now: day.now) else { return nil }
        guard left <= 30 else { return TimelineEntryRelevance(score: 0) }
        return TimelineEntryRelevance(score: Float(40 - left), duration: TimeInterval((left + 10) * 60))
    }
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
        TodayEntry(date: date, publication: WidgetPublication.load(), hidden: WidgetPublication.hidden(now: date), completed: WidgetPublication.loadCompleted(),
                   showsUpcoming: WidgetPublication.todayListShowsUpcoming())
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
                TaskRows(tasks: Array(day.rows.prefix(6)), list: WidgetPublication.todayLink, publication: entry.publication, now: entry.date)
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

/// The widgets' rows (widget-rows-like-app D1, D4; iphone-widgets-glance D1): the priority circle,
/// the title at the body's size and, under it, the muted details (overdue mark, time, the project
/// beside its colour, deadline, subtasks done of all). Fewer rows rather than smaller ones: a
/// widget lists as many as fit two lines each.
struct TaskRows: View {
    let tasks: [WidgetPublication.Task]
    /// The widget's own list, which a row's task opens over (task-back-returns D2).
    let list: URL?
    let publication: WidgetPublication.Publication?
    let now: Date
    /// The details' line; a small widget has room for the title only.
    var details: Bool = true
    var spacing: CGFloat = 5

    private var canComplete: Bool { publication?.canComplete ?? false }
    private var today: String { publication?.logicalToday(now: now) ?? WidgetPublication.day(now, calendar: .current) }

    var body: some View {
        VStack(alignment: .leading, spacing: spacing) {
            ForEach(tasks, id: \.id) { task in
                HStack(alignment: .top, spacing: 8) {
                    circle(task)
                    // No force unwrap: the id is the server's data, and a widget that crashes
                    // shows nothing at all. A row without a usable link is shown, not tappable.
                    if let link = task.link(in: list) {
                        Link(destination: link) { row(task) }
                    } else {
                        row(task)
                    }
                }
                // A ticked row leaves and the next ones rise (iphone-widgets-glance D4).
                .transition(.push(from: .bottom))
            }
        }
    }

    /// The circle completes the task on iOS 17 when the web app can (ios-widget-complete D1); otherwise it
    /// only marks the priority, as below iOS 17 a widget cannot run an intent.
    @ViewBuilder
    private func circle(_ task: WidgetPublication.Task) -> some View {
        if #available(iOS 17.0, *) {
            if canComplete {
                // 24 pt wide, the whole width tappable (WCAG 2.5.8).
                Button(intent: CompleteTaskIntent(taskID: task.id)) {
                    PriorityCircle(priority: task.priority, size: 18).frame(width: 24, height: 20).contentShape(Rectangle())
                }
                    .buttonStyle(.plain)
                    .invalidatableContent()
                    .accessibilityLabel(Text("Complete \(task.title ?? String(localized: "Task"))"))
            } else {
                PriorityCircle(priority: task.priority, size: 18).frame(width: 24, height: 20).accessibilityHidden(true)
            }
        } else {
            PriorityCircle(priority: task.priority, size: 18).frame(width: 24, height: 20).accessibilityHidden(true)
        }
    }

    private func row(_ task: WidgetPublication.Task) -> some View {
        let deadline = deadlineText(task)
        return VStack(alignment: .leading, spacing: 1) {
            Text(task.title ?? "Task").font(.subheadline.weight(.medium)).lineLimit(1)
            if details && hasDetails(task, deadline: deadline) {
                HStack(spacing: 7) { detailViews(task, deadline: deadline) }
                    .font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(label(task, deadline: deadline)))
    }

    private func hasDetails(_ task: WidgetPublication.Task, deadline: (shown: String, countdown: String, late: Bool)?) -> Bool {
        task.overdue || task.time != nil || task.project != nil || deadline != nil || task.subtasks != nil
    }

    @ViewBuilder
    private func detailViews(_ task: WidgetPublication.Task, deadline: (shown: String, countdown: String, late: Bool)?) -> some View {
        if task.overdue { Image(systemName: "exclamationmark.circle").foregroundStyle(PriorityColour.overdue) }
        if let time = task.time { Text(time).monospacedDigit() }
        if let project = task.project {
            HStack(spacing: 4) {
                if let colour = task.projectColor { Circle().fill(WidgetLook.colour(colour)).frame(width: 6, height: 6) }
                Text(project).lineLimit(1)
            }
        }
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
        if let project = task.project { parts.append(project) }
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
    var size: CGFloat = 13

    var body: some View {
        let colour = PriorityColour.of(priority)
        ZStack {
            if let fill = PriorityColour.fill(priority) { Circle().fill(colour.opacity(fill)) }
            Circle().strokeBorder(colour, lineWidth: size > 15 ? 1.7 : 1.5)
        }
        .frame(width: size, height: size)
        .widgetAccentableIfAvailable()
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

    /// A project's colour (iphone-widgets-glance D1), the same on both sides as in the app's dots.
    static func colour(_ hex: UInt32) -> Color { Color(rgb(hex)) }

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
        Array((entry.publication?.visibleInbox(hidden: entry.hidden) ?? []).prefix(3))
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

// MARK: Today list (today-list-widget, iphone-widgets-glance)

/// The Today list widget (today-list-widget D1; iphone-widgets-glance D2): today's and overdue
/// tasks as a list with the completion circles. Medium and large switch between Today and Upcoming
/// at their top without opening the app; the large size on Today is the day, timed tasks in order
/// under the parts of the day with a line at the current time, then the rest; on an iPad the extra
/// large size has the day beside Upcoming. Same publication, rows and taps as the Today widget.
struct TodayListWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.dynamicTypeSize) private var typeSize
    let entry: TodayEntry

    private var day: TodayDay { TodayDay(entry: entry) }
    private var upcoming: Bool { entry.showsUpcoming && family != .systemSmall }
    /// Bigger text, fewer rows: never smaller text (iphone-widgets-glance D1).
    private var big: Bool { typeSize >= .xLarge }

    var body: some View {
        content
            .modifier(TighterMargins())
            .modifier(WidgetBackground())
            .tint(WidgetLook.accent)
            .widgetURL(upcoming ? WidgetPublication.upcomingLink : WidgetPublication.todayLink)
    }

    @ViewBuilder
    private var content: some View {
        switch family {
        case .systemExtraLarge:
            HStack(alignment: .top, spacing: 18) {
                VStack(alignment: .leading, spacing: 6) {
                    header(title: Text("Today"), count: day.open, switcher: false)
                    dayOrEmpty(rows: 9)
                    Spacer(minLength: 0)
                }
                Divider()
                VStack(alignment: .leading, spacing: 6) {
                    header(title: Text("Upcoming"), count: entry.publication?.visibleUpcomingCount(hidden: entry.hidden) ?? 0, switcher: false, plus: false)
                    UpcomingRows(entry: entry, rows: 7)
                    Spacer(minLength: 0)
                }
            }
        default:
            VStack(alignment: .leading, spacing: 6) {
                if family == .systemSmall {
                    header(title: Text("Today"), count: day.open, switcher: false, plus: false)
                } else {
                    header(title: Text(upcoming ? "Upcoming" : "Today"), count: upcoming ? (entry.publication?.visibleUpcomingCount(hidden: entry.hidden) ?? 0) : day.open, switcher: true)
                }
                if upcoming {
                    UpcomingRows(entry: entry, rows: family == .systemLarge ? (big ? 5 : 7) : (big ? 1 : 2))
                } else if family == .systemLarge {
                    dayOrEmpty(rows: big ? 6 : 9)
                } else {
                    list
                }
                Spacer(minLength: 0)
            }
        }
    }

    /// The list's name, or on iOS 17 the Today and Upcoming switch, its count and its +.
    private func header(title: Text, count: Int, switcher: Bool, plus: Bool = true) -> some View {
        HStack(alignment: .center, spacing: 8) {
            if switcher {
                if #available(iOS 17.0, *) {
                    ListSwitch(upcoming: upcoming)
                } else {
                    title.font(.subheadline.weight(.bold)).lineLimit(1)
                }
            } else {
                title.font(.subheadline.weight(.bold)).lineLimit(1)
            }
            if entry.publication != nil {
                Text(count, format: .number).font(.subheadline.weight(.bold)).monospacedDigit().foregroundStyle(WidgetLook.accent).widgetAccentableIfAvailable()
            }
            Spacer(minLength: 4)
            if plus, let add = WidgetPublication.addLink(upcoming ? WidgetPublication.upcomingChoice : WidgetPublication.todayChoice) {
                AddButton(link: add)
            }
        }
    }

    /// Today as a list: as many rows as fit two lines each; the count in the header says the rest.
    @ViewBuilder
    private var list: some View {
        let capacity = family == .systemSmall ? (big ? 2 : 4) : (big ? 2 : 3)
        if let empty = EmptyDay(entry: entry, compact: family == .systemSmall) {
            empty
        } else {
            TaskRows(tasks: Array(day.rows.prefix(capacity)), list: WidgetPublication.todayLink, publication: entry.publication, now: entry.date,
                     details: family != .systemSmall, spacing: family == .systemSmall ? 6 : 4)
        }
    }

    @ViewBuilder
    private func dayOrEmpty(rows: Int) -> some View {
        if let empty = EmptyDay(entry: entry, compact: false) {
            empty
        } else {
            DayRows(entry: entry, rows: rows)
        }
    }
}

/// Today and Upcoming as two buttons (iphone-widgets-glance D2): a tap keeps the choice in the App
/// Group and redraws the Today list widgets.
@available(iOS 17.0, *)
struct ListSwitch: View {
    let upcoming: Bool

    var body: some View {
        HStack(spacing: 2) {
            option(Text("Today"), on: !upcoming, upcoming: false)
            option(Text("Upcoming"), on: upcoming, upcoming: true)
        }
        .padding(2)
        .background(Capsule().fill(.fill.tertiary))
    }

    private func option(_ title: Text, on: Bool, upcoming: Bool) -> some View {
        Button(intent: ShowTodayListIntent(upcoming: upcoming)) {
            title.font(.caption.weight(.semibold)).lineLimit(1)
                .padding(.horizontal, 9).padding(.vertical, 4)
                .foregroundStyle(on ? Color.primary : Color.secondary)
                .background { if on { Capsule().fill(.background) } }
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// The + in a widget's header: quick add on that widget's list (widget-list-choice D4).
struct AddButton: View {
    let link: URL

    var body: some View {
        Link(destination: link) {
            Image(systemName: "plus").font(.subheadline.weight(.bold)).foregroundStyle(WidgetLook.onAccent)
                .frame(width: 26, height: 26).background(Circle().fill(WidgetLook.accent)).widgetAccentableIfAvailable()
        }
        .accessibilityLabel(Text("Add task"))
    }
}

/// iOS 17's widget margins are 16 pt; the list widgets keep 11 above and below so a medium holds
/// three rows of two lines at the body's size (iphone-widgets-glance D1).
struct TighterMargins: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 17.0, *) {
            content.padding(.vertical, -5)
        } else {
            content
        }
    }
}

/// Nothing left for today (iphone-widgets-glance D5): a check, and what comes next, from Upcoming.
struct EmptyDay: View {
    let entry: TodayEntry
    let compact: Bool

    /// Nil while there is something to show; a message otherwise.
    init?(entry: TodayEntry, compact: Bool) {
        let day = TodayDay(entry: entry)
        guard entry.publication == nil || day.rows.isEmpty else { return nil }
        self.entry = entry
        self.compact = compact
    }

    private var day: TodayDay { TodayDay(entry: entry) }

    var body: some View {
        if entry.publication == nil {
            Text("Open OpenTodo to fill this widget.").font(.caption).foregroundStyle(.secondary)
        } else if day.locked && day.open > 0 {
            Text("Locked. Open OpenTodo to see your tasks.").font(.caption).foregroundStyle(.secondary)
        } else {
            HStack(spacing: 12) {
                Image(systemName: "checkmark.circle").font(compact ? .title2 : .largeTitle).foregroundStyle(WidgetLook.accent).widgetAccentableIfAvailable()
                VStack(alignment: .leading, spacing: 2) {
                    Text("All done for today").font(.subheadline.weight(.semibold))
                    if let next = NextDay(entry: entry) {
                        Text(next.words).font(.caption).foregroundStyle(.secondary).lineLimit(compact ? 2 : 1)
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: compact ? .leading : .center)
        }
    }
}

/// The first day after today with tasks, from the published Upcoming: "Tomorrow: 4 tasks".
struct NextDay {
    let words: String

    init?(entry: TodayEntry) {
        guard let publication = entry.publication else { return nil }
        let today = publication.logicalToday(now: entry.date)
        let rows = publication.visibleUpcoming(hidden: entry.hidden).filter { ($0.date ?? "") > today }
        guard let first = rows.first?.date else { return nil }
        let count = rows.filter { $0.date == first }.count
        words = "\(ProjectWidgetView.heading(first, today: today)) · \(count)"
    }
}

/// Upcoming in the Today list widget (iphone-widgets-glance D2): the next days' rows under their day.
struct UpcomingRows: View {
    let entry: TodayEntry
    /// The rows that fit; a day's heading takes about half of one.
    let rows: Int

    private var groups: [(day: String, rows: [WidgetPublication.Task])] {
        var out: [(day: String, rows: [WidgetPublication.Task])] = []
        for row in (entry.publication?.visibleUpcoming(hidden: entry.hidden) ?? []).prefix(rows) {
            let day = row.date ?? ""
            if out.last?.day == day { out[out.count - 1].rows.append(row) } else { out.append((day: day, rows: [row])) }
        }
        return out
    }

    var body: some View {
        if entry.publication?.upcoming == nil {
            Text("Open OpenTodo to fill this widget.").font(.caption).foregroundStyle(.secondary)
        } else if groups.isEmpty {
            Text("Nothing planned.").font(.caption).foregroundStyle(.secondary)
        } else {
            let today = entry.publication?.logicalToday(now: entry.date)
            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(groups.enumerated()), id: \.offset) { _, group in
                    Text(ProjectWidgetView.heading(group.day, today: today))
                        .font(.caption2.weight(.semibold)).foregroundStyle(.secondary).textCase(.uppercase).lineLimit(1)
                    TaskRows(tasks: group.rows, list: WidgetPublication.upcomingLink, publication: entry.publication, now: entry.date, spacing: 4)
                }
            }
        }
    }
}

/// The day (iphone-widgets-glance D2): today's timed tasks in time order under Morning, Afternoon
/// and Evening, a line at the current time, then the overdue and untimed ones under Any time.
struct DayRows: View {
    let entry: TodayEntry
    let rows: Int

    private enum Part: Int { case morning, afternoon, evening }

    private struct Line: Identifiable {
        let id: String
        let task: WidgetPublication.Task?
        let heading: Text?
        let now: Bool
        var event: WidgetPublication.Event? = nil
    }

    /// A timed task or an event of a connected calendar (iphone-widget-events D1), by its start.
    private enum Timed {
        case task(WidgetPublication.Task)
        case event(WidgetPublication.Event, Int)

        var minutes: Int {
            switch self {
            case .task(let t): return DayDial.minutes(t.time) ?? 0
            case .event(_, let i): return i
            }
        }
    }

    private var day: TodayDay { TodayDay(entry: entry) }

    private static func part(_ minutes: Int) -> Part { minutes < 12 * 60 ? .morning : minutes < 18 * 60 ? .afternoon : .evening }

    private static func name(_ part: Part) -> Text {
        switch part {
        case .morning: return Text("Morning")
        case .afternoon: return Text("Afternoon")
        case .evening: return Text("This Evening")
        }
    }

    /// The lines in order, at most `rows` tasks; the rest are counted in "+N more".
    private var plan: (lines: [Line], more: Int) {
        let all = day.rows
        let timed = all.filter { !$0.overdue && DayDial.minutes($0.time) != nil }
            .sorted { (DayDial.minutes($0.time) ?? 0) < (DayDial.minutes($1.time) ?? 0) }
        let timedIDs = Set(timed.map(\.id))
        let rest = all.filter { !timedIDs.contains($0.id) }
        let events: [Timed] = day.locked ? [] : (entry.publication?.events ?? []).compactMap { e in
            DayDial.minutes(e.start).map { Timed.event(e, $0) }
        }
        // A task before an event at the same minute; the sort keeps the published order otherwise.
        let merged = (timed.map(Timed.task) + events).enumerated().sorted { a, b in
            a.element.minutes != b.element.minutes ? a.element.minutes < b.element.minutes : a.offset < b.offset
        }.map(\.element)
        var lines: [Line] = []
        var shown = 0
        var tasksShown = 0
        var part: Part?
        var nowDrawn = false
        for item in merged where shown < rows {
            let minutes = item.minutes
            let p = Self.part(minutes)
            if p != part {
                lines.append(Line(id: "h\(p.rawValue)", task: nil, heading: Self.name(p), now: false))
                part = p
            }
            if !nowDrawn && minutes >= day.now && shown > 0 {
                lines.append(Line(id: "now", task: nil, heading: nil, now: true))
                nowDrawn = true
            }
            if minutes >= day.now { nowDrawn = true }
            switch item {
            case .task(let task):
                lines.append(Line(id: task.id, task: task, heading: nil, now: false))
                tasksShown += 1
            case .event(let event, let at):
                lines.append(Line(id: "e\(lines.count)-\(at)", task: nil, heading: nil, now: false, event: event))
            }
            shown += 1
        }
        if !rest.isEmpty && shown < rows {
            if !merged.isEmpty { lines.append(Line(id: "any", task: nil, heading: Text("Any time"), now: false)) }
            for task in rest where shown < rows {
                lines.append(Line(id: task.id, task: task, heading: nil, now: false))
                shown += 1
                tasksShown += 1
            }
        }
        return (lines, max(0, day.open - tasksShown))
    }

    var body: some View {
        let plan = self.plan
        VStack(alignment: .leading, spacing: 5) {
            ForEach(plan.lines) { line in
                if let task = line.task {
                    HStack(alignment: .center, spacing: 6) {
                        Text(task.time ?? "").font(.caption.weight(.semibold)).monospacedDigit().foregroundStyle(.secondary)
                            .frame(width: 40, alignment: .leading)
                        TaskRows(tasks: [task], list: WidgetPublication.todayLink, publication: entry.publication, now: entry.date, details: false)
                        if let colour = task.projectColor {
                            Circle().fill(WidgetLook.colour(colour)).frame(width: 6, height: 6).accessibilityHidden(true)
                        }
                    }
                    .transition(.push(from: .bottom))
                } else if let event = line.event {
                    // An event: its start, a bar in its calendar's colour, its title and end; no circle.
                    HStack(alignment: .center, spacing: 6) {
                        Text(event.start).font(.caption.weight(.semibold)).monospacedDigit().foregroundStyle(.secondary)
                            .frame(width: 40, alignment: .leading)
                        RoundedRectangle(cornerRadius: 1.5).fill(event.color.map(WidgetLook.colour) ?? WidgetLook.accent)
                            .frame(width: 3, height: 18).widgetAccentableIfAvailable().accessibilityHidden(true)
                        Text(event.title).font(.subheadline).lineLimit(1).privacySensitive()
                        Spacer(minLength: 4)
                        Text(event.end).font(.caption).monospacedDigit().foregroundStyle(.secondary)
                            .accessibilityLabel(Text("until \(event.end)"))
                    }
                } else if line.now {
                    HStack(spacing: 0) {
                        Circle().fill(WidgetLook.accent).frame(width: 6, height: 6)
                        Rectangle().fill(WidgetLook.accent).frame(height: 1.5)
                    }
                    .padding(.leading, 40)
                    .widgetAccentableIfAvailable()
                    .accessibilityHidden(true)
                } else if let heading = line.heading {
                    heading.font(.caption2.weight(.semibold)).foregroundStyle(.secondary).textCase(.uppercase).padding(.top, 2)
                } else {
                    Divider().padding(.vertical, 2)
                }
            }
            if plan.more > 0 {
                Text("+\(plan.more) more").font(.caption2).foregroundStyle(.secondary).padding(.leading, 46)
            }
        }
    }
}

struct TodayListWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetPublication.todayListKind, provider: TodayProvider()) { entry in
            TodayListWidgetView(entry: entry)
        }
        .configurationDisplayName("Today list")
        .description("Today's tasks to tick off, the day in order, or Upcoming")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge])
    }
}

// MARK: Next task (iphone-widgets-glance D2, D3)

/// The Next task widget: the next task of today with its time, Done and Tomorrow; on the Lock
/// Screen the next task and the minutes to it. Shown in StandBy as any small widget.
struct NextTaskWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TodayEntry

    private var day: TodayDay { TodayDay(entry: entry) }

    var body: some View {
        if family == .accessoryRectangular {
            lock
        } else {
            small.modifier(WidgetBackground()).tint(WidgetLook.accent)
                .widgetURL(day.next?.link(in: WidgetPublication.todayLink) ?? WidgetPublication.todayLink)
        }
    }

    private var label: Text {
        guard let next = day.next else { return Text("Next") }
        if next.overdue { return Text("Overdue") }
        if let time = next.time { return Text("Next · \(time)") }
        return Text("Next")
    }

    @ViewBuilder
    private var small: some View {
        if let empty = EmptyDay(entry: entry, compact: true) {
            empty
        } else if let next = day.next {
            VStack(alignment: .leading, spacing: 6) {
                label.font(.caption.weight(.bold)).foregroundStyle(next.overdue ? PriorityColour.overdue : WidgetLook.accent).lineLimit(1)
                    .widgetAccentableIfAvailable()
                HStack(alignment: .top, spacing: 7) {
                    PriorityCircle(priority: next.priority, size: 18).padding(.top, 1)
                    Text(next.title ?? String(localized: "Task")).font(.headline).lineLimit(3).privacySensitive()
                }
                Spacer(minLength: 0)
                buttons(next)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    /// Done and Tomorrow on iOS 17 when the web app can do them; else how many are left.
    @ViewBuilder
    private func buttons(_ next: WidgetPublication.Task) -> some View {
        if #available(iOS 17.0, *), entry.publication?.canComplete == true {
            HStack(spacing: 6) {
                Button(intent: CompleteTaskIntent(taskID: next.id)) {
                    Text("Done").font(.footnote.weight(.semibold)).lineLimit(1).frame(maxWidth: .infinity).padding(.vertical, 6)
                        .background(Capsule().fill(WidgetLook.accent)).foregroundStyle(WidgetLook.onAccent)
                }
                .buttonStyle(.plain)
                .invalidatableContent()
                .accessibilityLabel(Text("Complete \(next.title ?? String(localized: "Task"))"))
                if entry.publication?.canTomorrow == true {
                    Button(intent: TomorrowTaskIntent(taskID: next.id)) {
                        Text("Tomorrow").font(.footnote.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8).frame(maxWidth: .infinity).padding(.vertical, 6)
                            .background(Capsule().fill(.fill.tertiary))
                    }
                    .buttonStyle(.plain)
                    .invalidatableContent()
                    .accessibilityLabel(Text("Move \(next.title ?? String(localized: "Task")) to tomorrow"))
                }
            }
        } else if day.open > 1 {
            Text("then \(day.open - 1) more").font(.caption).foregroundStyle(.secondary)
        }
    }

    private var lock: some View {
        VStack(alignment: .leading, spacing: 1) {
            if let next = day.next, !day.locked {
                (day.wait.map { Text(next.time.map { "\($0) · " } ?? "") + Text($0) } ?? label)
                    .font(.headline).widgetAccentableIfAvailable().lineLimit(1)
                Text(next.title ?? String(localized: "Task")).font(.body).lineLimit(1).privacySensitive()
                if day.open > 1 { Text("then \(day.open - 1) more").font(.caption).foregroundStyle(.secondary) }
            } else {
                Text("\(day.open) today").font(.headline)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .widgetURL(day.next?.link(in: WidgetPublication.todayLink) ?? WidgetPublication.todayLink)
    }
}

struct NextTaskWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetPublication.nextKind, provider: TodayProvider()) { entry in
            NextTaskWidgetView(entry: entry)
        }
        .configurationDisplayName("Next task")
        .description("The next task of today, with Done and Tomorrow")
        .supportedFamilies([.systemSmall, .accessoryRectangular])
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

    @Environment(\.dynamicTypeSize) private var typeSize

    /// Rows of two lines at the body's size (iphone-widgets-glance D1); fewer with large text.
    private var lines: Int {
        let big = typeSize >= .xLarge
        switch family {
        case .systemSmall: return big ? 2 : 4
        case .systemLarge: return big ? 5 : 7
        default: return big ? 2 : 3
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
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .center, spacing: 6) {
                Text(content?.title ?? String(localized: "List")).font(.subheadline.weight(.bold)).lineLimit(1)
                if let content {
                    Text(content.count, format: .number).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(.secondary)
                }
                Spacer(minLength: 4)
                // A small widget opens one address only, so its + is the medium and large sizes' (D4).
                if family != .systemSmall, let add = content?.add {
                    AddButton(link: add)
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
                    if fit.more > 0 && family == .systemLarge {
                        Text("+\(fit.more) more").font(.caption2).foregroundStyle(.secondary).padding(.leading, 30)
                    }
                }
            } else {
                Text(entry.choice?.hasPrefix("list:") == true ? "Open OpenTodo to fill this widget." : "This project is no longer there. Touch and hold to pick another.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
        }
        .modifier(TighterMargins())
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
// MARK: Habits (iphone-habits-widget)

/// The Habits widget (iphone-habits-widget D1): today's habits as rings in the medium size, the week as
/// dots in the large one, the first habit still to do in the small one. A tap on a ring checks the
/// habit in for today without opening the app (iOS 17). No streak and no failure colour: a day
/// without a check-in is an empty dot.
struct HabitsWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.dynamicTypeSize) private var typeSize
    let entry: TodayEntry

    private var habits: WidgetPublication.Habits? { entry.publication?.habits }
    private var canLog: Bool { entry.publication?.canComplete == true }

    var body: some View {
        content.modifier(WidgetBackground()).tint(WidgetLook.accent)
            .widgetURL(URL(string: "opentodo://habits"))
    }

    @ViewBuilder
    private var content: some View {
        if entry.publication == nil || habits == nil {
            message(Text("Open OpenTodo to fill this widget."))
        } else if entry.publication?.locked == true {
            message(Text("Locked. Open OpenTodo to see your tasks."))
        } else if let habits, habits.rows.isEmpty {
            message(Text("No habits for today."))
        } else if let habits {
            switch family {
            case .systemSmall: small(habits)
            case .systemLarge: week(habits)
            default: today(habits)
            }
        }
    }

    private func message(_ text: Text) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Habits").font(.subheadline.weight(.bold))
            text.font(.caption).foregroundStyle(.secondary)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func header(_ habits: WidgetPublication.Habits) -> some View {
        let kept = min(habits.due, habits.kept + habits.rows.filter { entry.hidden.contains($0.id) && $0.goal == nil && $0.loggable }.count)
        return HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text("Habits").font(.subheadline.weight(.bold)).lineLimit(1)
            if habits.due > 0 {
                Text("\(kept) of \(habits.due) done today").font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer(minLength: 0)
        }
    }

    /// The small size: the first habit still to do today, else the first one.
    private func small(_ habits: WidgetPublication.Habits) -> some View {
        let habit = habits.rows.first { $0.loggable && !entry.hidden.contains($0.id) } ?? habits.rows[0]
        return VStack(spacing: 6) {
            ring(habit, size: 64, line: 7)
            Text(habit.title).font(.subheadline.weight(.semibold)).lineLimit(2).multilineTextAlignment(.center).privacySensitive()
            state(habit).font(.caption).foregroundStyle(.secondary).lineLimit(1)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// The medium size: today's rings, four at most (three with large text).
    private func today(_ habits: WidgetPublication.Habits) -> some View {
        let shown = Array(habits.rows.prefix(typeSize >= .xLarge ? 3 : 4))
        return VStack(alignment: .leading, spacing: 8) {
            header(habits)
            HStack(alignment: .top, spacing: 4) {
                ForEach(shown) { habit in
                    VStack(spacing: 4) {
                        ring(habit, size: 44, line: 5)
                        Text(habit.title).font(.caption.weight(.medium)).lineLimit(1).privacySensitive()
                        state(habit).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                    }
                    .frame(maxWidth: .infinity)
                }
            }
            Spacer(minLength: 0)
        }
    }

    /// The large size: each habit with its ring and the seven days of this week.
    private func week(_ habits: WidgetPublication.Habits) -> some View {
        let rows = Array(habits.rows.prefix(typeSize >= .xLarge ? 5 : 7))
        return VStack(alignment: .leading, spacing: 10) {
            header(habits)
            ForEach(rows) { habit in
                HStack(spacing: 10) {
                    ring(habit, size: 26, line: 4)
                    Text(habit.title).font(.subheadline.weight(.medium)).lineLimit(1).privacySensitive()
                    Spacer(minLength: 4)
                    HStack(spacing: 5) {
                        ForEach(Array(days(habit).enumerated()), id: \.offset) { _, day in
                            dot(day, colour: colour(habit))
                        }
                    }
                    .accessibilityHidden(true)
                }
            }
            Spacer(minLength: 0)
        }
    }

    /// This week with today as tapped, so a check-in shows in the week at once.
    private func days(_ habit: WidgetPublication.Habit) -> [WidgetPublication.HabitDay] {
        var week = habit.week
        if let i = todayIndex, i < week.count { week[i] = habit.shown(tapped: entry.hidden.contains(habit.id)).day }
        return week
    }

    private var todayIndex: Int? {
        guard let start = habits?.weekStart, let today = entry.publication?.logicalToday(now: entry.date) else { return nil }
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(identifier: "UTC") ?? .current
        func date(_ day: String) -> Date? {
            let p = day.split(separator: "-").compactMap { Int($0) }
            return p.count == 3 ? utc.date(from: DateComponents(year: p[0], month: p[1], day: p[2])) : nil
        }
        guard let a = date(start), let b = date(today) else { return nil }
        return utc.dateComponents([.day], from: a, to: b).day
    }

    private func colour(_ habit: WidgetPublication.Habit) -> Color {
        habit.color.map(WidgetLook.colour) ?? WidgetLook.accent
    }

    private func dot(_ day: WidgetPublication.HabitDay, colour: Color) -> some View {
        Group {
            switch day {
            case .done: Circle().fill(colour)
            case .partial: Circle().fill(colour.opacity(0.45))
            default: Circle().strokeBorder(colour.opacity(day == .open ? 0.9 : 0.4), lineWidth: 1.5)
            }
        }
        .frame(width: 9, height: 9)
        .widgetAccentableIfAvailable()
    }

    /// The words under a ring: done, an amount of its goal, or nothing for a habit still to do.
    private func state(_ habit: WidgetPublication.Habit) -> Text {
        let tapped = entry.hidden.contains(habit.id)
        if let goal = habit.goal {
            let done = min(goal, (habit.amount ?? 0) + (tapped ? (habit.step ?? 1) : 0))
            return Text("\(done.formatted()) of \(goal.formatted())")
        }
        switch habit.shown(tapped: tapped).day {
        case .done: return Text("Done")
        case .rest: return Text("Rest day")
        default: return Text(verbatim: " ")
        }
    }

    @ViewBuilder
    private func ring(_ habit: WidgetPublication.Habit, size: CGFloat, line: CGFloat) -> some View {
        let tapped = entry.hidden.contains(habit.id)
        let shown = habit.shown(tapped: tapped)
        let drawn = HabitRing(colour: colour(habit), fraction: shown.fraction, done: shown.day == .done, line: line)
            .frame(width: size, height: size)
        if #available(iOS 17.0, *), canLog, habit.loggable, !(tapped && habit.goal == nil) {
            Button(intent: LogHabitIntent(habitID: habit.id)) { drawn.contentShape(Circle()) }
                .buttonStyle(.plain)
                .invalidatableContent()
                .accessibilityLabel(Text("Check in \(habit.title)"))
        } else {
            drawn.accessibilityLabel(Text(habit.title)).accessibilityValue(state(habit))
        }
    }
}

/// A habit's ring: its colour faint, the part done drawn over it, filled with a check once done.
struct HabitRing: View {
    let colour: Color
    let fraction: Double
    let done: Bool
    let line: CGFloat

    var body: some View {
        ZStack {
            if done {
                Circle().fill(colour).widgetAccentableIfAvailable()
                Image(systemName: "checkmark").font(.system(size: 100, weight: .bold)).minimumScaleFactor(0.01).padding(line * 2.2)
                    .foregroundStyle(.white)
            } else {
                Circle().stroke(colour.opacity(0.3), lineWidth: line)
                if fraction > 0 {
                    Circle().trim(from: 0, to: min(1, fraction)).stroke(colour, style: StrokeStyle(lineWidth: line, lineCap: .round))
                        .rotationEffect(.degrees(-90)).widgetAccentableIfAvailable()
                }
            }
        }
        .padding(line / 2)
    }
}

struct HabitsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetPublication.habitsKind, provider: TodayProvider()) { entry in
            HabitsWidgetView(entry: entry)
        }
        .configurationDisplayName("Habits")
        .description("Today's habits: tap a ring to check in")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct OpenTodoWidgets: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        TodayListWidget()
        NextTaskWidget()
        HabitsWidget()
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
