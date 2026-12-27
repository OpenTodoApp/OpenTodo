import AppIntents
import SwiftUI
import WidgetKit

/// The Calendar widget (calendar-widget-titles), as Android's: the month with the first titles of
/// each day in its cells, the project's colour behind each, and "+N" for the rest; the medium size
/// shows this week and the next. "Show completed" in the widget's settings adds the tasks completed
/// on each day. It reads the App Group file the app publishes and never makes a request. A tap on a
/// title opens the task, anywhere else in a day opens that day.
@available(iOS 17.0, *)
struct CalendarWidgetIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Calendar"
    static let description = IntentDescription("Your month, with the tasks of each day.")

    @Parameter(title: "Show completed", default: false)
    var showCompleted: Bool

    init() {}
}

struct CalendarEntry: TimelineEntry {
    let date: Date
    let publication: WidgetPublication.Publication?
    var showCompleted = false
}

@available(iOS 17.0, *)
struct CalendarProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> CalendarEntry {
        let today = WidgetPublication.day(Date(), calendar: .current)
        let item = { (id: String, title: String, color: UInt32?) in WidgetPublication.Month.Item(id: id, title: title, color: color, done: false) }
        return CalendarEntry(date: Date(), publication: WidgetPublication.Publication(
            updatedAt: Date().timeIntervalSince1970 * 1000, locked: false, count: 2, overdue: 0, tasks: [],
            today: today, calendar: WidgetPublication.Month(days: [today: 2],
                                                           items: [today: [item("1", "Dentist", 0x2A6CB0), item("2", "Order seeds", nil)]])))
    }

    private func entry(_ configuration: CalendarWidgetIntent, at date: Date) -> CalendarEntry {
        CalendarEntry(date: date, publication: WidgetPublication.load(), showCompleted: configuration.showCompleted)
    }

    func snapshot(for configuration: CalendarWidgetIntent, in context: Context) async -> CalendarEntry {
        entry(configuration, at: Date())
    }

    func timeline(for configuration: CalendarWidgetIntent, in context: Context) async -> Timeline<CalendarEntry> {
        // Reloaded whenever the app publishes; a new day moves the ring and, on the 1st, the month.
        let now = Date()
        let next = WidgetPublication.load()?.nextDayStart(after: now)
            ?? Calendar.current.date(byAdding: .day, value: 1, to: Calendar.current.startOfDay(for: now))
        var entries = [entry(configuration, at: now)]
        if let next { entries.append(entry(configuration, at: next)) }
        return Timeline(entries: entries, policy: .atEnd)
    }
}

/// The grid's days: whole weeks from `weekStart`, the month's (large) or this week and the next (medium).
enum CalendarGrid {
    struct Day: Hashable {
        let key: String
        let number: Int
        let inMonth: Bool
    }

    /// A Gregorian calendar in UTC, so `YYYY-MM-DD` keys never shift with the clock.
    private static var utc: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "UTC")!
        return c
    }

    static func date(_ key: String) -> Date? {
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return utc.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }

    private static func day(_ date: Date, month: Int) -> Day {
        let c = utc.dateComponents([.year, .month, .day], from: date)
        return Day(key: String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0), number: c.day ?? 0, inMonth: c.month == month)
    }

    /// The start of `date`'s week, `weekStart` 0 = Sunday.
    private static func weekStart(_ date: Date, weekStart: Int) -> Date {
        let weekday = utc.component(.weekday, from: date) - 1 // 0 = Sunday
        return utc.date(byAdding: .day, value: -((weekday - weekStart + 7) % 7), to: date) ?? date
    }

    /// The weeks of `today`'s month: 4 to 6 rows of 7.
    static func month(today: String, weekStart start: Int) -> [[Day]] {
        guard let today = date(today) else { return [] }
        let c = utc.dateComponents([.year, .month], from: today)
        guard let first = utc.date(from: c), let month = c.month,
              let last = utc.date(byAdding: DateComponents(month: 1, day: -1), to: first) else { return [] }
        var weeks: [[Day]] = []
        var cursor = weekStart(first, weekStart: start)
        while cursor <= last {
            weeks.append((0..<7).compactMap { utc.date(byAdding: .day, value: $0, to: cursor).map { day($0, month: month) } })
            cursor = utc.date(byAdding: .day, value: 7, to: cursor) ?? last.addingTimeInterval(86_400)
        }
        return weeks
    }

    /// This week and the next, every day in.
    static func twoWeeks(today: String, weekStart start: Int) -> [[Day]] {
        guard let today = date(today) else { return [] }
        let from = weekStart(today, weekStart: start)
        return (0..<2).map { week in
            (0..<7).compactMap { utc.date(byAdding: .day, value: week * 7 + $0, to: from) }.map { day($0, month: utc.component(.month, from: $0)) }
        }
    }

    /// The weekday letters from `weekStart`, in the phone's language.
    static func letters(weekStart: Int) -> [String] {
        let symbols = Calendar.current.veryShortStandaloneWeekdaySymbols
        guard symbols.count == 7 else { return [] }
        return (0..<7).map { symbols[($0 + weekStart) % 7] }
    }

    /// "December 2026", in the phone's language.
    static func title(_ today: String) -> String {
        guard let date = date(today) else { return "" }
        let f = DateFormatter()
        f.timeZone = TimeZone(identifier: "UTC")
        f.setLocalizedDateFormatFromTemplate("LLLL yyyy")
        return f.string(from: date)
    }
}

@available(iOS 17.0, *)
struct CalendarWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var renderingMode
    let entry: CalendarEntry

    private var month: WidgetPublication.Month? { entry.publication?.calendar }
    private var today: String { entry.publication?.logicalToday(now: entry.date) ?? WidgetPublication.day(entry.date, calendar: .current) }
    private var weekStart: Int { month?.weekStart ?? 1 }
    private var weeks: [[CalendarGrid.Day]] {
        family == .systemMedium ? CalendarGrid.twoWeeks(today: today, weekStart: weekStart) : CalendarGrid.month(today: today, weekStart: weekStart)
    }

    /// Titles per cell: two in a month of up to five weeks and in two weeks, one in a sixth week; none while locked.
    private var perCell: Int {
        guard let month, !month.items.isEmpty, entry.publication?.locked != true else { return 0 }
        return weeks.count > 5 ? 1 : 2
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if month != nil {
                Link(destination: WidgetPublication.dayLink(today, dayView: month?.dayView == true) ?? URL(string: "opentodo://today")!) {
                    Text(CalendarGrid.title(today)).font(.subheadline.weight(.semibold))
                }
                header
                grid
            } else {
                Text("Calendar").font(.headline)
                Text("Open OpenTodo to fill this widget.").font(.caption).foregroundStyle(.secondary)
                Spacer(minLength: 0)
            }
        }
        .modifier(WidgetBackground())
    }

    private var header: some View {
        HStack(spacing: 2) {
            ForEach(Array(CalendarGrid.letters(weekStart: weekStart).enumerated()), id: \.offset) { _, letter in
                Text(letter).font(.caption2).foregroundStyle(.secondary).frame(maxWidth: .infinity)
            }
        }
    }

    private var grid: some View {
        VStack(spacing: 2) {
            ForEach(weeks, id: \.self) { week in
                HStack(alignment: .top, spacing: 2) {
                    ForEach(week, id: \.self) { day in cell(day) }
                }
                .frame(maxHeight: .infinity)
            }
        }
    }

    private func cell(_ day: CalendarGrid.Day) -> some View {
        let dayView = month?.dayView == true
        let link = WidgetPublication.dayLink(day.key, dayView: dayView) ?? URL(string: "opentodo://upcoming")!
        let titled = perCell > 0 && (day.inMonth || family == .systemMedium)
        let (shown, more) = month?.cell(day.key, max: titled ? perCell : 0, showDone: entry.showCompleted) ?? ([], 0)
        let isToday = day.key == today
        return VStack(alignment: .leading, spacing: 1) {
            Link(destination: link) {
                HStack(spacing: 2) {
                    Text("\(day.number)")
                        .font(.caption2.weight(isToday ? .bold : .regular))
                        .monospacedDigit()
                        .foregroundStyle(isToday ? WidgetLook.onAccent : day.inMonth ? Color.primary : Color.secondary)
                        .padding(.horizontal, 3)
                        .background { if isToday { Capsule().fill(WidgetLook.accent).widgetAccentable() } }
                    // Without titles, a dot says the day has tasks.
                    if !titled, (month?.days[day.key] ?? 0) > 0, day.inMonth || family == .systemMedium {
                        Circle().fill(WidgetLook.accent).frame(width: 4, height: 4).widgetAccentable()
                    }
                    Spacer(minLength: 0)
                }
            }
            ForEach(shown, id: \.id) { item in
                Link(destination: WidgetPublication.dayLink(day.key, dayView: dayView, task: item.id) ?? link) { chip(item) }
            }
            if titled, more > 0 {
                Link(destination: link) {
                    Text("+\(more)").font(.system(size: 9)).foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .accessibilityElement(children: .combine)
    }

    private func chip(_ item: WidgetPublication.Month.Item) -> some View {
        Text(item.title)
            .font(.system(size: 9))
            .strikethrough(item.done)
            .lineLimit(1)
            .truncationMode(.tail)
            .padding(.horizontal, 2)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 3).fill(chipFill(item)))
            .opacity(item.done ? 0.55 : 1)
    }

    /// The project's colour, light behind the title; the system's fill without one, and in the
    /// clear and tinted Home Screens, which colour the widget themselves.
    private func chipFill(_ item: WidgetPublication.Month.Item) -> Color {
        guard renderingMode == .fullColor, let hex = item.color else { return Color.primary.opacity(0.08) }
        return Color(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255).opacity(0.22)
    }
}

@available(iOS 17.0, *)
struct CalendarWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: WidgetPublication.calendarKind, intent: CalendarWidgetIntent.self, provider: CalendarProvider()) { entry in
            CalendarWidgetView(entry: entry)
        }
        .configurationDisplayName("Calendar")
        .description("Your month, with the tasks of each day.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}
