import XCTest
@testable import OpenTodo

/// Native search (native-search 2.1): it follows the `search` view for the text typed, a moment
/// after the last key, sends a row's intents as a list does, opens a place's route, hands the text
/// to the web command bar, and gives Search back to the page when the web app has no view.
@MainActor
final class SearchScreenTests: XCTestCase {
    private let dir = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("contract/fixtures")

    private func data(_ name: String) throws -> String {
        let f = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: dir.appendingPathComponent(name))) as? [String: Any], name)
        return try XCTUnwrap(f["data"] as? String, name)
    }

    private func channel() -> (SurfaceChannel, () -> [[String: Any]]) {
        var sent: [[String: Any]] = []
        var n = 0
        let ch = SurfaceChannel { n += 1; return "m\(n)" }
        ch.connect { sent.append(try! JSONSerialization.jsonObject(with: Data($0.utf8)) as! [String: Any]) }
        return (ch, { sent })
    }

    private var timers: [() -> Void] = []

    private func surface(_ ch: SurfaceChannel) -> SearchSurface {
        let s = SearchSurface(later: { [unowned self] _, fn in self.timers.append(fn) })
        s.attach(ch)
        return s
    }

    private func fire() {
        let t = timers
        timers = []
        t.forEach { $0() }
    }

    override func setUp() { timers = [] }

    func testAsksAfterTheLastKeyAndShowsTheRows() throws {
        let (ch, out) = channel()
        let s = surface(ch)
        var changes = 0
        s.changed = { changes += 1 }
        XCTAssertTrue(s.open())
        XCTAssertTrue(s.shown)
        XCTAssertEqual(changes, 1)
        XCTAssertEqual(out().last?["name"] as? String, "search")
        s.text = "q"
        s.text = "quot"
        XCTAssertEqual(out().filter { $0["kind"] as? String == "subscribe" }.count, 1, "nothing asked before the pause")
        fire()
        let sub = try XCTUnwrap(out().last { $0["kind"] as? String == "subscribe" })
        XCTAssertEqual((sub["args"] as? [String: Any])?["text"] as? String, "quot")
        XCTAssertTrue(out().contains { $0["kind"] as? String == "unsubscribe" }, "the earlier question is dropped")
        let id = try XCTUnwrap(sub["id"] as? String)
        ch.receive(#"{"v":2,"id":""# + id + #"","kind":"answer","name":"search","seq":0,"data":"# + (try data("search.json")) + "}")
        let r = try XCTUnwrap(s.results)
        XCTAssertEqual(r.tasks.map(\.id), ["t-quotes", "t-old"])
        XCTAssertEqual(r.words.more, "Search and commands")
    }

    func testRowsSendTheirIntentsAndPlacesOpenTheirList() throws {
        let (ch, out) = channel()
        let s = surface(ch)
        s.open()
        let sub = try XCTUnwrap(out().last?["id"] as? String)
        ch.receive(#"{"v":2,"id":""# + sub + #"","kind":"answer","name":"search","seq":0,"data":"# + (try data("search.json")) + "}")
        let row = try XCTUnwrap(s.results?.tasks.first)
        s.act(try XCTUnwrap(row.actions.first { $0.id == "complete" }))
        let intent = try XCTUnwrap(out().last)
        XCTAssertEqual(intent["name"] as? String, "task")
        XCTAssertEqual((intent["args"] as? [String: Any])?["action"] as? String, "complete")
        XCTAssertTrue(s.shown, "completing keeps the search open")
        var wanted: [String] = []
        s.sheetWanted = { wanted.append($0.id); return true }
        s.openRow(row)
        XCTAssertEqual(wanted, ["t-quotes"])
        s.open("/project/home")
        XCTAssertFalse(s.shown)
        let nav = try XCTUnwrap(out().last)
        XCTAssertEqual(nav["name"] as? String, "navigate")
        XCTAssertEqual((nav["args"] as? [String: Any])?["route"] as? String, "/project/home")
    }

    func testSearchAndCommandsHandsTheTextOn() {
        let (ch, _) = channel()
        let s = surface(ch)
        var handed: [String] = []
        s.commandsWanted = { handed.append($0) }
        s.open()
        s.text = "new label"
        s.commands()
        XCTAssertFalse(s.shown)
        XCTAssertEqual(handed, ["new label"])
    }

    func testAWebAppWithoutTheViewGetsSearchBack() {
        let (ch, out) = channel()
        let s = surface(ch)
        var handed: [String] = []
        s.commandsWanted = { handed.append($0) }
        XCTAssertTrue(s.open())
        let sub = out().last?["id"] as? String ?? ""
        ch.receive(#"{"v":2,"id":""# + sub + #"","kind":"answer","name":"search","error":{"code":"invalid"}}"#)
        XCTAssertFalse(s.shown)
        XCTAssertFalse(s.supported)
        XCTAssertEqual(handed, [""])
        XCTAssertFalse(s.open(), "Search goes to the page from now on")
    }

    func testTheFixturesDecode() throws {
        for name in ["search.json", "search-places.json", "search-locked.json"] {
            XCTAssertNoThrow(try JSONDecoder().decode(ShellSearchResults.self, from: Data(try data(name).utf8)), name)
        }
    }
}
