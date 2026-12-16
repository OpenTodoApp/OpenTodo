import XCTest
@testable import OpenTodo

/// watch-companion-ios tasks 1.1, 1.2 and 2.1: the phone forwards Today's rows to the watch
/// (none while locked), hands the watch's requests to the engine each id once, and the watch
/// shows a completed row done until the phone's next context.
@MainActor
final class WatchLinkTests: XCTestCase {
    private var contexts: [[String: Any]] = []
    private var asked: [String] = []
    private var answer: TaskEngine.Answer = .done(.applied)

    private var fixtures: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("contract/fixtures")
    }

    private func view<T: Decodable>(_ name: String, as: T.Type) throws -> T {
        let f = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: fixtures.appendingPathComponent(name))) as? [String: Any])
        return try Contract.decode(T.self, from: try XCTUnwrap(f["data"] as? String))
    }

    /// A link over a fake session and an engine whose channel records each request and answers `answer`.
    private func link(available: Bool = true) -> WatchLink {
        WatchLink(session: WatchLink.Session(available: { available }, update: { [unowned self] in contexts.append($0) }),
                  engine: { [unowned self] in
                      let c = SurfaceChannel { "m\(self.asked.count + 1)" }
                      c.connect { [unowned self] json in
                          let m = try! JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]
                          asked.append(m["name"] as? String ?? "")
                          let id = m["id"] as! String
                          let reply: String
                          switch answer {
                          case .done(let s): reply = #"{"v":2,"id":"\#(id)","kind":"answer","data":{"status":"\#(s.rawValue)"}}"#
                          case .locked: reply = #"{"v":2,"id":"\#(id)","kind":"answer","error":{"code":"locked"}}"#
                          default: reply = #"{"v":2,"id":"\#(id)","kind":"answer","error":{"code":"not-found"}}"#
                          }
                          DispatchQueue.main.async { c.receive(reply) }
                      }
                      return TaskEngine(channel: { _ in c }, timeout: 2)
                  })
    }

    func testTodaysRowsBecomeTheContext() throws {
        let today = try view("today-seeded.json", as: ShellListView.self)
        let c = try XCTUnwrap(WatchLink.context(today: today, counts: nil, at: Date(timeIntervalSince1970: 10)))
        XCTAssertEqual(c.rows.map(\.id), ["late", "call", "plain"])
        XCTAssertEqual(c.rows[1], WatchRow(id: "call", title: "Call the plumber ☎", detail: "Today 09:30", priority: 1, done: false))
        XCTAssertEqual(c.count, 3)
        XCTAssertFalse(c.locked)
        XCTAssertEqual(c.at, 10_000)
        // It survives the trip through WatchConnectivity's dictionary.
        XCTAssertEqual(WatchContext(c.dictionary()), c)
    }

    func testALockedAccountGivesTheCountOnly() throws {
        let today = try view("today-locked.json", as: ShellListView.self)
        let counts = ShellCounts(inbox: 2, today: 4, locked: true)
        let c = try XCTUnwrap(WatchLink.context(today: today, counts: counts, at: Date()))
        XCTAssertEqual(c.rows, [])
        XCTAssertEqual(c.count, 4)
        XCTAssertTrue(c.locked)
        XCTAssertNil(c.next)
    }

    func testAnUnchangedContextIsNotSentAgain() throws {
        let l = link()
        let channel = SurfaceChannel { UUID().uuidString }
        var subscribed: [String] = []
        channel.connect { json in
            let m = try! JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]
            subscribed.append(m["name"] as? String ?? "")
        }
        l.attach(channel)
        XCTAssertEqual(subscribed, ["today", "counts"])
        l.flush()
        XCTAssertTrue(contexts.isEmpty, "nothing before the first view")
        // Without a paired watch with the app, nothing is followed.
        var none: [String] = []
        let other = SurfaceChannel { UUID().uuidString }
        other.connect { _ in none.append("x") }
        link(available: false).attach(other)
        XCTAssertTrue(none.isEmpty)
    }

    func testACompleteFromTheWatchIsAppliedOnce() async {
        let l = link()
        let first = await l.received(.complete("call", id: "w1"))
        let again = await l.received(.complete("call", id: "w1"))
        XCTAssertTrue(first)
        XCTAssertTrue(again)
        XCTAssertEqual(asked, ["task"], "a retried transfer completes once")
    }

    func testAnAddGoesToQuickAdd() async {
        let l = link()
        let ok = await l.received(.add("Buy milk tomorrow", id: "w2"))
        XCTAssertTrue(ok)
        XCTAssertEqual(asked, ["quick-add"])
        let empty = await l.received(.add("   ", id: "w3"))
        XCTAssertFalse(empty)
        XCTAssertEqual(asked, ["quick-add"])
    }

    func testAFailedRequestIsNotRemembered() async {
        answer = .locked
        let l = link()
        let locked = await l.received(.complete("call", id: "w4"))
        XCTAssertFalse(locked)
        answer = .done(.queued)
        let retried = await l.received(.complete("call", id: "w4"))
        XCTAssertTrue(retried, "the retry after unlocking is applied")
        XCTAssertEqual(asked, ["task", "task"])
    }

    func testTheWatchShowsACompletedRowUntilThePhoneAgrees() throws {
        let rows = [WatchRow(id: "a", title: "A", priority: 4, done: false), WatchRow(id: "b", title: "B", priority: 4, done: false)]
        var w = WatchToday()
        w.received(WatchContext(rows: rows, count: 2, locked: false, at: 1))
        let request = try XCTUnwrap(w.complete("a"))
        XCTAssertEqual(request.kind, .complete)
        XCTAssertEqual(request.task, "a")
        XCTAssertNil(w.complete("a"), "a second tap sends nothing")
        XCTAssertEqual(w.rows.map(\.done), [true, false])
        XCTAssertEqual(w.count, 1)
        // An older context changes nothing; one that still lists the row open keeps it done.
        w.received(WatchContext(rows: rows, count: 2, locked: false, at: 0))
        w.received(WatchContext(rows: rows, count: 2, locked: false, at: 2))
        XCTAssertEqual(w.rows.map(\.done), [true, false])
        // The phone left it out: the overlay is gone.
        w.received(WatchContext(rows: [rows[1]], count: 1, locked: false, at: 3))
        XCTAssertEqual(w.rows.map(\.id), ["b"])
        XCTAssertEqual(w.count, 1)
        // Locked: no rows, the count, nothing to complete.
        w.received(WatchContext(rows: [], count: 5, locked: true, at: 4))
        XCTAssertEqual(w.rows, [])
        XCTAssertEqual(w.count, 5)
        XCTAssertNil(w.complete("b"))
    }

    func testARequestSurvivesTheTrip() {
        let r = WatchRequest.add("Call Anna", id: "x")
        XCTAssertEqual(WatchRequest(r.dictionary()), r)
        XCTAssertNil(WatchRequest(["other": 1]))
    }
}
