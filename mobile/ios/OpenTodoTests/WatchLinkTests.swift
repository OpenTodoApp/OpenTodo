import UserNotifications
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
    private func link(available: Bool = true, captures: WatchLink.Captures = .none) -> WatchLink {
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
                  }, captures: captures)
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

    // #3966: lines from the watch wait in the capture queue, and nothing is applied twice.

    func testAnAddWaitsInTheCaptureQueue() async {
        var kept: [String: String] = [:]
        var filed = 0
        let l = link(captures: WatchLink.Captures(read: { true }, add: { text, id in kept[id] = text; return true }, file: { filed += 1 }))
        let ok = await l.received(.add("  Buy milk tomorrow ", id: "w5"))
        XCTAssertTrue(ok)
        XCTAssertEqual(kept, ["w5": "Buy milk tomorrow"])
        XCTAssertEqual(filed, 1)
        XCTAssertEqual(asked, [], "the web app files it from the queue")
    }

    func testAnAddGoesToQuickAddWhenTheQueueIsNotRead() async {
        let l = link(captures: WatchLink.Captures(read: { false }, add: { _, _ in XCTFail("not kept"); return true }, file: {}))
        let ok = await l.received(.add("Buy milk", id: "w6"))
        XCTAssertTrue(ok)
        XCTAssertEqual(asked, ["quick-add"])
    }

    func testAnAddTheQueueCannotKeepGoesToQuickAdd() async {
        let l = link(captures: WatchLink.Captures(read: { true }, add: { _, _ in false }, file: { XCTFail("nothing to file") }))
        let ok = await l.received(.add("Buy milk", id: "w7"))
        XCTAssertTrue(ok)
        XCTAssertEqual(asked, ["quick-add"])
    }

    func testTheSameRequestWhileTheFirstRunsIsAppliedOnce() async {
        let l = link()
        // The watch's fallback after a slow answer: the same id while the first is still going.
        async let first = l.received(.complete("call", id: "w8"))
        async let second = l.received(.complete("call", id: "w8"))
        let (a, b) = await (first, second)
        XCTAssertTrue(a)
        XCTAssertTrue(b)
        XCTAssertEqual(asked, ["task"])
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

    // watch-companion-ios 2.3: the reminders' actions, which the watch shows on the mirrored notification.
    func testRemindersOfferDoneOnTheWatchToo() {
        let category = Reminders.category()
        XCTAssertEqual(category.identifier, Reminders.categoryIdentifier)
        XCTAssertEqual(category.actions.map(\.identifier), ["done", "snooze", "dismiss"])
        // Each needs the phone unlocked: the hidden run that performs it reads the web app's storage.
        XCTAssertTrue(category.actions.allSatisfy { $0.options.contains(.authenticationRequired) })
    }

    func testARequestSurvivesTheTrip() {
        let r = WatchRequest.add("Call Anna", id: "x")
        XCTAssertEqual(WatchRequest(r.dictionary()), r)
        XCTAssertNil(WatchRequest(["other": 1]))
    }

    // watch-countdown-add

    func testTheCountdownOnlyWithinTheHour() {
        XCTAssertEqual(DayDial.countdown(19)?.minutes, 19)
        XCTAssertEqual(DayDial.countdown(19)?.fraction ?? 0, 41.0 / 60, accuracy: 0.001)
        XCTAssertEqual(DayDial.countdown(0)?.fraction, 1)
        XCTAssertEqual(DayDial.countdown(59)?.fraction ?? 0, 0.02, accuracy: 0.001)
        XCTAssertNil(DayDial.countdown(60))
        XCTAssertNil(DayDial.countdown(-1))
    }

    // widget-ring-dial

    func testTheDialReadsTimesAndPicksTheNextTask() {
        XCTAssertEqual(DayDial.minutes("09:30"), 570)
        XCTAssertEqual(DayDial.minutes("7:05"), 425)
        XCTAssertNil(DayDial.minutes("Today 09:30"))
        XCTAssertNil(DayDial.minutes("25:00"))
        XCTAssertNil(DayDial.minutes(nil))
        // 10:41: the 11:00 task is next, though 09:30 is open; without times, the first open one.
        XCTAssertEqual(DayDial.next(times: [450, 570, 660, 900], done: [true, false, false, false], now: 641), 2)
        XCTAssertEqual(DayDial.next(times: [nil, nil], done: [true, false], now: 641), 1)
        XCTAssertNil(DayDial.next(times: [450], done: [true], now: 641))
        XCTAssertEqual(DayDial.until(660, now: 641), 19)
        XCTAssertNil(DayDial.until(570, now: 641))
    }

    func testTheRingAndTheFace() {
        XCTAssertEqual(DayDial.fraction(done: 1, open: 6), 1.0 / 7, accuracy: 1e-9)
        XCTAssertEqual(DayDial.fraction(done: 0, open: 0), 1)
        let three = DayDial.point(minutes: 180, radius: 0.5)
        XCTAssertEqual(three.x, 1, accuracy: 1e-9)
        XCTAssertEqual(three.y, 0.5, accuracy: 1e-9)
        let fifteen = DayDial.point(minutes: 900, radius: 0.5)
        XCTAssertEqual(fifteen.x, three.x, accuracy: 1e-9)
        XCTAssertEqual(DayDial.line(minutes: 7 * 60), 0)
        XCTAssertEqual(DayDial.line(minutes: 23 * 60), 1)
    }

    func testTheWatchGetsTheTimesFromThePublication() throws {
        let p = WidgetPublication.Publication(updatedAt: 1, locked: false, count: 3, overdue: 1, tasks: [
            .init(id: "late", title: "Late", time: "08:00", priority: 4, overdue: true),
            .init(id: "call", title: "Call", time: "09:30", priority: 1, overdue: false),
            .init(id: "plain", title: "Plain", time: nil, priority: 4, overdue: false),
        ])
        XCTAssertEqual(WatchLink.times(p), ["call": "09:30"])
        XCTAssertEqual(WatchLink.times(WidgetPublication.Publication(updatedAt: 1, locked: true, count: 1, overdue: 0, tasks: [])), [:])
        let today = try view("today-seeded.json", as: ShellListView.self)
        let c = try XCTUnwrap(WatchLink.context(today: today, counts: nil, at: Date(), times: ["call": "09:30"]))
        XCTAssertEqual(c.rows.first { $0.id == "call" }?.time, "09:30")
        XCTAssertEqual(c.nextTask(now: 9 * 60)?.id, "call")
        XCTAssertEqual(c.dots(now: 9 * 60), [DayDot(minutes: 570, done: false, next: true)])
        // An older phone's context, without times, still reads.
        let old = Data(#"{"rows":[{"id":"a","title":"A","priority":4,"done":false}],"count":1,"locked":false,"at":0}"#.utf8)
        let decoded = try JSONDecoder().decode(WatchContext.self, from: old)
        XCTAssertNil(decoded.rows[0].time)
        XCTAssertEqual(decoded.dots(now: 0), [])
    }
}
