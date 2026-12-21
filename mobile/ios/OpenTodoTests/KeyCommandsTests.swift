import XCTest
@testable import OpenTodo

/// The iPad's shortcut overlay (tablet-shells 1.2): each key command sends the `shortcut` intent
/// with a registry id the web app knows, and nothing waits while the page has not spoken.
@MainActor
final class KeyCommandsTests: XCTestCase {
    func testEachCommandSendsItsRegistryId() throws {
        var sent: [[String: Any]] = []
        let ch = SurfaceChannel()
        ch.connect { sent.append(try! JSONSerialization.jsonObject(with: Data($0.utf8)) as! [String: Any]) }
        for item in KeyCommands.items { KeyCommands.send(ch, id: item.id) }
        XCTAssertEqual(sent.map { $0["name"] as? String }, Array(repeating: "shortcut", count: KeyCommands.items.count))
        XCTAssertEqual(sent.compactMap { ($0["args"] as? [String: Any])?["id"] as? String }, KeyCommands.items.map(\.id))
    }

    func testNothingIsSentBeforeThePageSpeaks() {
        let ch = SurfaceChannel()
        KeyCommands.send(ch, id: "go.today")
        var sent = 0
        ch.connect { _ in sent += 1 }
        XCTAssertEqual(sent, 0, "a key press is not replayed on a later page")
    }

    /// The ids are the web app's own (web/src/lib/shortcuts.ts), and the keys distinct.
    func testTheIdsAreInTheWebRegistry() throws {
        let registry = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("web/src/lib/shortcuts.ts")
        let text = try String(contentsOf: registry, encoding: .utf8)
        for item in KeyCommands.items {
            XCTAssertTrue(text.contains("id: '\(item.id)'"), item.id)
        }
        XCTAssertEqual(Set(KeyCommands.items.map(\.key)).count, KeyCommands.items.count)
    }
}
