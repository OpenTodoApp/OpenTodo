import SwiftUI
import WidgetKit

// The watch complication (watch-companion-ios D4): the next task's title and time and today's
// count, from the last context the watch app kept; the count only while the account is locked.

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
        TodayComplicationEntry(date: Date(), context: WatchContext(rows: [WatchRow(id: "p", title: "Call the plumber", detail: "09:30", priority: 1, done: false)], count: 3, locked: false, at: 0))
    }

    func getSnapshot(in context: Context, completion: @escaping (TodayComplicationEntry) -> Void) {
        completion(TodayComplicationEntry(date: Date(), context: load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayComplicationEntry>) -> Void) {
        // The watch app reloads the timeline with each context from the phone.
        completion(Timeline(entries: [TodayComplicationEntry(date: Date(), context: load())], policy: .never))
    }
}

struct TodayComplicationView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TodayComplicationEntry

    private var count: Int { entry.context?.count ?? 0 }

    var body: some View {
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 0) {
                    Image(systemName: "checkmark.circle")
                    Text("\(count)").font(.headline)
                }
            }
        case .accessoryInline:
            Text(entry.context?.next.map { $0.title } ?? String(localized: "\(count) today"))
        default:
            VStack(alignment: .leading) {
                Text("\(count) today").font(.headline)
                if let next = entry.context?.next {
                    Text(next.title).lineLimit(1)
                    if let detail = next.detail { Text(detail).font(.footnote).foregroundStyle(.secondary) }
                }
            }
        }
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
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}
