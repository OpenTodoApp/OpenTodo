import SwiftUI
import WidgetKit

// The watch complication (watch-companion-ios D4, widget-ring-dial D4): today as a dial, the tasks
// with a time as dots on the face and the minutes to the next one, from the last context the
// watch app kept; today's count only while the account is locked.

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
                ZStack {
                    AccessoryWidgetBackground()
                    if locked || entry.context == nil {
                        Text(count, format: .number).font(.title3.weight(.bold))
                    } else {
                        DayDialView(dots: dots, now: now, ticks: false).padding(3)
                    }
                }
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

@main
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
