import AppIntents
import SwiftUI
import WidgetKit

// Add task without looking for the app (OpenSpec change apple-shortcuts, D5): a button on the
// Home Screen, the Lock Screen and, on iOS 18, in Control Center. iOS has no text field in a
// widget, so each opens quick add, empty.

struct AddWidget: Widget {
    static let kind = "AddWidget"
    static let link = URL(string: "opentodo://add")

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: Self.kind, provider: AddProvider()) { _ in
            AddWidgetView().widgetURL(Self.link)
        }
        .configurationDisplayName("Add task")
        .description("Opens quick add.")
        .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

struct AddWidgetView: View {
    @Environment(\.widgetFamily) private var family

    var body: some View {
        if family == .accessoryCircular {
            ZStack {
                AccessoryWidgetBackground()
                Image(systemName: "plus").font(.title2.weight(.semibold)).widgetAccentableIfAvailable()
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text("Add task"))
            .modifier(WidgetBackground())
        } else {
            VStack(alignment: .leading) {
                Image(systemName: "plus")
                    .font(.title2.weight(.semibold))
                    .foregroundStyle(WidgetLook.onAccent)
                    .frame(width: 48, height: 48)
                    .background(WidgetLook.accent, in: Circle())
                    .accessibilityHidden(true)
                Spacer(minLength: 8)
                Text("Add task").font(.headline)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .modifier(WidgetBackground())
        }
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

/// In Control Center, on the Lock Screen's corners and on the Action Button.
@available(iOS 18.0, *)
struct AddTaskControl: ControlWidget {
    static let kind = "AddTaskControl"

    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: Self.kind) {
            ControlWidgetButton(action: OpenQuickAddIntent()) {
                Label("Add task", systemImage: "plus")
            }
        }
        .displayName("Add task")
        .description("Opens quick add.")
    }
}
