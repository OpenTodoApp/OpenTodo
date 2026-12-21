import XCTest
@testable import OpenTodo

/// The native quick-add sheet's state (native-quick-add-ios 1.1), the cases of the Android app's
/// `QuickAddSurfaceTest`, over the fixtures the web app writes (mobile/contract/fixtures/quick-add-*.json):
/// the line is read at most every 30 ms, an older answer is dropped, a tool's option goes where
/// it says, a dismiss keeps the words, and send empties the field and sends the intent.
@MainActor
final class QuickAddSurfaceTests: XCTestCase {
    private let dir = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("contract/fixtures")

    private var n = 0
    private var sent: [[String: Any]] = []
    private var clock: TimeInterval = 1
    private var due: [(TimeInterval, () -> Void)] = []
    private var ch: SurfaceChannel!
    private var s: QuickAddSurface!

    override func setUp() {
        super.setUp()
        n = 0
        sent = []
        clock = 1
        due = []
        ch = SurfaceChannel { [unowned self] in n += 1; return "m\(n)" }
        ch.connect { [unowned self] in sent.append(try! JSONSerialization.jsonObject(with: Data($0.utf8)) as! [String: Any]) }
        s = QuickAddSurface(later: { [unowned self] t, f in due.append((clock + t, f)) }, now: { [unowned self] in clock })
        s.attach(ch)
    }

    private func data(_ name: String) throws -> [String: Any] {
        let f = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: dir.appendingPathComponent(name))) as? [String: Any], name)
        let d = try XCTUnwrap(f["data"] as? String, name)
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(d.utf8)) as? [String: Any])
    }

    private var queries: [[String: Any]] { sent.filter { $0["kind"] as? String == "query" } }
    private var intents: [[String: Any]] { sent.filter { $0["kind"] as? String == "intent" } }
    private func args(_ m: [String: Any]) -> [String: Any] { m["args"] as? [String: Any] ?? [:] }
    private func id(_ m: [String: Any]) -> String { m["id"] as? String ?? "" }

    private func answer(_ id: String, _ data: [String: Any]) throws {
        let m: [String: Any] = ["v": 2, "id": id, "kind": "answer", "data": data]
        ch.receive(String(decoding: try JSONSerialization.data(withJSONObject: m), as: UTF8.self))
    }

    private func type(_ text: String) { s.edit(text: text, caret: text.utf16.count) }

    private func advance(_ t: TimeInterval) {
        clock += t
        let ready = due.filter { $0.0 <= clock + 0.000_001 }
        due.removeAll { $0.0 <= clock + 0.000_001 }
        ready.forEach { $0.1() }
    }

    func testTypingAsksAtMostEveryThirtyMsAndDropsAnOlderAnswer() throws {
        s.open(route: "/")
        XCTAssertEqual(queries.count, 1)
        type("C")
        type("Ca")
        type("Cal")
        advance(0.010)
        XCTAssertEqual(queries.count, 1)
        advance(0.025)
        XCTAssertEqual(queries.count, 2)
        XCTAssertEqual(args(queries.last!)["text"] as? String, "Cal")
        // The newer answer first, then the older one: the older is dropped.
        try answer(id(queries[1]), data("quick-add-en.json"))
        try answer(id(queries[0]), data("quick-add-plain.json"))
        XCTAssertEqual(s.preview?.chips.count, 3)
    }

    func testAToolsOptionReplacesItsRangeAndADateGivesTheLine() throws {
        s.open(route: "/")
        let text = "Call Sam tomorrow 9 p1 #Home"
        type(text)
        advance(0.030)
        try answer(id(queries.last!), data("quick-add-en.json"))
        let project = try XCTUnwrap(s.preview?.tools.first { $0.id == .project })
        s.openTool(project)
        s.pick(try XCTUnwrap(project.options.first { $0.label == "Work" }))
        XCTAssertEqual(s.text, "Call Sam tomorrow 9 p1 #Work")
        XCTAssertEqual(s.caret, text.utf16.count)
        XCTAssertNil(s.tool)

        // The reminder tool (quick-add-reminder): after the date, each preset the whole line with its words.
        let tools = try XCTUnwrap(s.preview?.tools)
        XCTAssertEqual(tools.prefix(2).map(\.id), [.date, .reminder])
        s.openTool(tools[1])
        s.pick(try XCTUnwrap(tools[1].options.first { $0.id == "offset-60" }))
        XCTAssertEqual(s.text, "\(text) remind me 1 hour before")
        XCTAssertEqual(s.caret, s.text.utf16.count)

        s.edit(text: "", caret: 0)
        type("Water the plants")
        advance(0.030)
        try answer(id(queries.last!), data("quick-add-plain.json"))
        s.date(try XCTUnwrap(s.preview?.dates.first { $0.id == "tomorrow" }))
        XCTAssertEqual(s.text, "Water the plants tomorrow")
        XCTAssertEqual(s.caret, 25)
    }

    func testADismissKeepsTheWordsAndMovesWithEdits() throws {
        s.open(route: "/")
        type("Call Sam tomorrow 9 p1 #Home")
        advance(0.030)
        try answer(id(queries.last!), data("quick-add-en.json"))
        s.dismiss(try XCTUnwrap(s.preview?.chips.first { $0.kind == "due" }))
        XCTAssertEqual(s.dismissed, [ShellQuickAddRange(start: 9, end: 17)])
        let asked = try XCTUnwrap((args(queries.last!)["dismissed"] as? [[String: Any]])?.first)
        XCTAssertEqual(asked["start"] as? Int, 9)
        // Two words typed in front move it; an edit inside it lets it go.
        s.edit(text: "Please Call Sam tomorrow 9 p1 #Home", caret: 0)
        XCTAssertEqual(s.dismissed, [ShellQuickAddRange(start: 16, end: 24)])
        s.edit(text: "Please Call Sam tomorow 9 p1 #Home", caret: 0)
        XCTAssertTrue(s.dismissed.isEmpty)
    }

    func testSendEmptiesTheFieldAndGivesTheLineBackIfTheAddFails() throws {
        s.open(route: "/project/home")
        XCTAssertFalse(s.canSend)
        type("Buy stamps")
        s.send()
        XCTAssertEqual(s.text, "")
        let add = try XCTUnwrap(intents.last)
        XCTAssertEqual(add["name"] as? String, "quick-add")
        let line = try XCTUnwrap(args(add)["line"] as? [String: Any])
        XCTAssertEqual(line["text"] as? String, "Buy stamps")
        XCTAssertEqual(line["route"] as? String, "/project/home")
        try answer(id(add), ["status": "applied", "undo": "u1", "message": "Added"])
        XCTAssertEqual(s.toast?.message, "Added")

        type("Milk")
        s.send()
        ch.receive(#"{"v":2,"id":"\#(id(intents.last!))","kind":"answer","error":{"code":"invalid"}}"#)
        XCTAssertEqual(s.text, "Milk")

        // Pasted lines go as lines.
        s.edit(text: "Eggs\nBread\n", caret: 11)
        s.send()
        XCTAssertEqual(args(intents.last!)["lines"] as? [String], ["Eggs", "Bread"])
    }

    func testALockedAccountGivesWayToTheWebSheet() throws {
        var web = 0
        s.fallback = { web += 1 }
        s.open(route: "/")
        var locked = try data("quick-add-plain.json")
        locked["locked"] = true
        try answer(id(queries.last!), locked)
        XCTAssertEqual(web, 1)
        XCTAssertFalse(s.shown)
    }

    func testAWebAppWithoutTheViewGivesWay() {
        var web = 0
        s.fallback = { web += 1 }
        s.open(route: "/")
        ch.receive(#"{"v":2,"id":"\#(id(queries.last!))","kind":"answer","error":{"code":"not-found"}}"#)
        XCTAssertEqual(web, 1)
        XCTAssertFalse(s.shown)
    }

    func testMoreOptionsHandsTheLineToTheWebSheet() {
        s.open(route: "/")
        type("Plan the trip")
        s.more()
        let a = args(intents.last!)
        XCTAssertEqual(a["open"] as? Bool, true)
        XCTAssertEqual((a["line"] as? [String: Any])?["text"] as? String, "Plan the trip")
        XCTAssertFalse(s.shown)
        XCTAssertEqual(s.text, "")
    }

    func testAnEncryptedAccountsLineGoesWithTheSheet() {
        s.keepDraft = false
        s.open(route: "/")
        type("Secret")
        s.close()
        XCTAssertEqual(s.text, "")
        s.keepDraft = true
        s.open(route: "/")
        type("Kept")
        s.close()
        s.open(route: "/")
        XCTAssertEqual(s.text, "Kept")
        s.forget()
        XCTAssertEqual(s.text, "")
        XCTAssertFalse(s.shown)
    }

    func testASectionsSheetSendsItsSectionAndTheAddButtonsDoesNot() {
        s.open(route: "/project/home", section: "section:s-later")
        XCTAssertEqual(args(queries.last!)["section"] as? String, "section:s-later")
        type("Buy stamps")
        s.send()
        XCTAssertEqual((args(intents.last!)["line"] as? [String: Any])?["section"] as? String, "section:s-later")
        s.close()
        s.open(route: "/project/home")
        type("Water")
        s.send()
        XCTAssertNil((args(intents.last!)["line"] as? [String: Any])?["section"])
    }

    func testThePreviewsColoursAndPlaceholders() throws {
        s.open(route: "/")
        type("Call Sam tomorrow 9 p1 #Home")
        advance(0.030)
        try answer(id(queries.last!), data("quick-add-en.json"))
        let p = try XCTUnwrap(s.preview)
        XCTAssertTrue(p.spans.allSatisfy { $0.color != nil }, "each span has its colour")
        XCTAssertEqual((p.placeholders ?? []).map(\.tool), [.label])
        XCTAssertEqual(s.spans, p.spans)
    }

    /// Offsets are UTF-16 code units, as the web app counts them: an emoji before a span moves it by two.
    func testTheRemapCountsAsTheWebApp() {
        let r = [ShellQuickAddRange(start: 5, end: 9)]
        XCTAssertEqual(QuickAddSurface.remap(r, from: "Call 9 am", to: "😀Call 9 am"), [ShellQuickAddRange(start: 7, end: 11)])
        XCTAssertEqual(QuickAddSurface.remap(r, from: "Call 9 am", to: "Call 9 am now"), r)
        XCTAssertEqual(QuickAddSurface.remap(r, from: "Call 9 am", to: "Call 9 pm"), [])
    }
}
