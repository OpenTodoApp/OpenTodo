import SwiftUI
import WidgetKit

// The watch complications (watch-companion-ios D4, widget-ring-dial D4, watch-countdown-add):
// Today, from the last context the watch app kept (in a round slot the minutes to the next task
// within the hour, else what is left today in the day's ring; today's count only while the account
// is locked), and Add, a + that opens the watch app on a new task.

struct TodayComplicationEntry: TimelineEntry {
    let date: Date
    let context: WatchContext?
}

struct TodayComplicationProvider: TimelineProvider {
    private static let group = "group.app.open-todo"

    private func load() -> WatchContext? {
        UserDefaults(suiteName: Self.group)?.dictionary(forKey: WatchContext.key).flatMap(WatchContext.init)
    }

    func placeholder(in context: Context) -> TodayComplicationEntry {
        TodayComplicationEntry(date: Date(), context: WatchContext(rows: [
            WatchRow(id: "r", title: "Go for a run", detail: "07:30", priority: 4, done: true, time: "07:30"),
            WatchRow(id: "p", title: "Call the plumber", detail: "09:30", priority: 1, done: false, time: "09:30"),
            WatchRow(id: "i", title: "Send the invoice", detail: "11:00", priority: 2, done: false, time: "11:00"),
        ], count: 2, locked: false, at: 0))
    }

    func getSnapshot(in context: Context, completion: @escaping (TodayComplicationEntry) -> Void) {
        completion(TodayComplicationEntry(date: Date(), context: load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayComplicationEntry>) -> Void) {
        // The watch app reloads the timeline with each context from the phone; between contexts the
        // hands and the minutes move each minute for the next hour (widget-ring-dial D4).
        let c = load()
        let minute = Calendar.current.dateInterval(of: .minute, for: Date())?.start ?? Date()
        let entries = (0...60).map { TodayComplicationEntry(date: minute.addingTimeInterval(Double($0) * 60), context: c) }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

struct TodayComplicationView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TodayComplicationEntry

    private var count: Int { entry.context?.count ?? 0 }
    private var locked: Bool { entry.context?.locked ?? false }
    private var now: Int { DayDial.minutes(of: entry.date) }
    private var next: WatchRow? { entry.context?.nextTask(now: now) }
    private var dots: [DayDot] { entry.context?.dots(now: now) ?? [] }
    private var done: Int { locked ? 0 : entry.context?.rows.filter(\.done).count ?? 0 }
    private var open: Int { locked ? 0 : entry.context?.rows.filter { !$0.done }.count ?? 0 }

    /// Minutes to the next task with a time, for the round slot's countdown.
    private var minutes: Int? { DayDial.until(DayDial.minutes(next?.time), now: now) }

    private var wait: String? {
        DayDial.until(DayDial.minutes(next?.time), now: now).map(DayDial.inWords)
    }

    private var words: String {
        guard let next else { return String(localized: "\(count) today") }
        return wait.map { "\($0) · \(next.title)" } ?? next.title
    }

    var body: some View {
        Group {
            switch family {
            case .accessoryCircular:
                TodayCircle(count: count, wait: minutes, done: done, open: open, empty: entry.context == nil)
            case .accessoryInline:
                Text(words)
            case .accessoryCorner:
                Text(wait ?? String(localized: "\(count) today"))
                    .widgetLabel { Text(next?.title ?? String(localized: "\(count) today")) }
            default:
                VStack(alignment: .leading, spacing: 3) {
                    if let next {
                        (Text(wait.map { "\($0) " } ?? "").foregroundColor(CalmaAccent.color) + Text(next.title))
                            .font(.headline).lineLimit(1)
                        if dots.isEmpty {
                            Text("\(count) today").font(.footnote).foregroundStyle(.secondary)
                        } else {
                            DayLineView(dots: dots, now: now)
                        }
                    } else {
                        Text("\(count) today").font(.headline)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .tint(CalmaAccent.color)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(words))
    }
}

/// Today in a round slot (watch-countdown-add D1): the minutes to the next task while it is within
/// the hour, its ring closing as it nears; otherwise the number left today in the day's ring; a tick
/// once nothing is left. Only a number, never a word: the slot is too small for one.
struct TodayCircle: View {
    let count: Int
    let wait: Int?
    let done: Int
    let open: Int
    let empty: Bool

    var body: some View {
        let soon = wait.flatMap(DayDial.countdown)
        ZStack {
            AccessoryWidgetBackground()
            if empty {
                Text(count, format: .number).font(.title3.weight(.bold))
            } else {
                Circle().stroke(.tint.opacity(0.25), lineWidth: 4).padding(3)
                Circle()
                    .trim(from: 0, to: soon?.fraction ?? (count == 0 ? 1 : DayDial.fraction(done: done, open: open)))
                    .stroke(.tint, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .padding(3)
                    .widgetAccentableIfAvailable()
                if let soon {
                    Text(verbatim: "\(soon.minutes)′").font(.title3.weight(.bold)).minimumScaleFactor(0.7)
                } else if count == 0 {
                    Image(systemName: "checkmark").font(.title3.weight(.bold)).foregroundStyle(.tint)
                } else {
                    Text(count, format: .number).font(.title3.weight(.bold)).minimumScaleFactor(0.7)
                }
            }
        }
    }
}

/// Add (watch-countdown-add D2): a + that opens the watch app on a new task.
struct AddComplication: Widget {
    static let link = URL(string: "opentodo://add")!

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AddComplication", provider: AddProvider()) { _ in
            ZStack {
                AccessoryWidgetBackground()
                Image(systemName: "plus").font(.title2.weight(.semibold)).widgetAccentableIfAvailable()
            }
            .tint(CalmaAccent.color)
            .foregroundStyle(.tint)
            .accessibilityLabel(Text("Add task"))
            .widgetURL(Self.link)
            .containerBackground(.fill.tertiary, for: .widget)
        }
        .configurationDisplayName("Add task")
        .description("Say a task, with its day and time.")
        .supportedFamilies([.accessoryCircular, .accessoryCorner])
    }
}

struct AddEntry: TimelineEntry {
    let date: Date
}

struct AddProvider: TimelineProvider {
    func placeholder(in context: Context) -> AddEntry { AddEntry(date: Date()) }
    func getSnapshot(in context: Context, completion: @escaping (AddEntry) -> Void) { completion(AddEntry(date: Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<AddEntry>) -> Void) {
        completion(Timeline(entries: [AddEntry(date: Date())], policy: .never))
    }
}

@main
struct OpenTodoComplications: WidgetBundle {
    var body: some Widget {
        TodayComplication()
        AddComplication()
    }
}

struct TodayComplication: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "TodayComplication", provider: TodayComplicationProvider()) { entry in
            TodayComplicationView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
        }
        .configurationDisplayName("Today")
        .description("Your next task and today's count.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline, .accessoryCorner])
    }
}
