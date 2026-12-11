import SwiftUI

/// The app's main shortcuts in the iPad's shortcut overlay (tablet-shells D1): holding Cmd with a
/// hardware keyboard lists them, and each sends the page's own shortcut by its registry id
/// (`web/src/lib/shortcuts.ts`) as the `shortcut` intent, so the page's registry stays the one
/// source of what a shortcut does. Every other key reaches the focused page as it is.
enum KeyCommands {
    static let intent = "shortcut"

    struct Item: Equatable {
        let id: String
        let title: String
        let key: Character
    }

    /// New task, Search, and the three lists of the tab bar.
    static let items: [Item] = [
        Item(id: "list.quick-add", title: "New Task", key: "n"),
        Item(id: "global.palette", title: "Search", key: "k"),
        Item(id: "go.today", title: "Today", key: "1"),
        Item(id: "go.inbox", title: "Inbox", key: "2"),
        Item(id: "go.upcoming", title: "Upcoming", key: "3"),
    ]

    static func args(_ id: String) -> ContractRaw? { try? ContractRaw(encoding: ShellShortcut(id: id)) }

    /// Sends shortcut `id` to the page; nothing when the page has not spoken on the channel.
    static func send(_ channel: SurfaceChannel, id: String) {
        guard channel.connected, let args = args(id) else { return }
        channel.intent(intent, args: args) { _ in }
    }
}

/// The scene's way to the page's channel, set by the shell view while it is on screen.
struct ShortcutSenderKey: FocusedValueKey {
    typealias Value = (String) -> Void
}

extension FocusedValues {
    var shortcutSender: ShortcutSenderKey.Value? {
        get { self[ShortcutSenderKey.self] }
        set { self[ShortcutSenderKey.self] = newValue }
    }
}

/// The overlay's menu: disabled while no page is on screen (the setup screen, a sign-in page).
struct ShellKeyCommands: Commands {
    @FocusedValue(\.shortcutSender) private var send

    var body: some Commands {
        CommandMenu("Go") {
            ForEach(KeyCommands.items, id: \.id) { item in
                Button(item.title) { send?(item.id) }
                    .keyboardShortcut(KeyEquivalent(item.key), modifiers: .command)
                    .disabled(send == nil)
            }
        }
    }
}
