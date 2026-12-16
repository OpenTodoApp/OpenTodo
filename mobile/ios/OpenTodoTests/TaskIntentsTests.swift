import XCTest
@testable import OpenTodo

/// app-intents-engine task 2.1: Siri's task intents ask the web app's engine on the channel and
/// only word its answer: found, ambiguous, gone, locked and no answer in time.
@MainActor
final class TaskIntentsTests: XCTestCase {
    private var n = 0
    private var sent: [[String: Any]] = []
    private var channel: SurfaceChannel!

    override func setUp() async throws {
        try await super.setUp()
        n = 0
        sent = []
        let c = SurfaceChannel { [unowned self] in n += 1; return "m\(n)" }
        c.connect { [unowned self] json in sent.append(try! JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]) }
        channel = c
    }

    override func tearDown() async throws {
        TaskIntents.engine = { IntentRun.engine() }
        try await super.tearDown()
    }

    /// An engine over the test channel that answers `reply` to the first request, or never.
    private func engine(reply: String?, timeout: TimeInterval = 1) -> TaskEngine {
        TaskEngine(channel: { [unowned self] _ in
            if let reply {
                DispatchQueue.main.async { self.channel.receive(reply.replacingOccurrences(of: "$ID", with: "m1")) }
            }
            return self.channel
        }, timeout: timeout)
    }

    func testFindSendsTheQueryAndReadsTheTasks() async throws {
        let found = #"{"v":2,"id":"$ID","kind":"answer","data":{"tasks":[{"id":"t-anna","title":"Call Anna","project":"Work","due":"2026-12-15"},{"id":"t-plumber","title":"Call the plumber"}]}}"#
        let answer = await engine(reply: found).find(ShellFindQuery(text: "call"))
        XCTAssertEqual(sent.first?["kind"] as? String, "query")
        XCTAssertEqual(sent.first?["name"] as? String, "find")
        XCTAssertEqual((sent.first?["args"] as? [String: Any])?["text"] as? String, "call")
        XCTAssertEqual(answer, .found([ShellFoundTask(id: "t-anna", title: "Call Anna", project: "Work", due: "2026-12-15"),
                                       ShellFoundTask(id: "t-plumber", title: "Call the plumber")]))
    }

    func testTheSharedFixtureReadsAsFound() throws {
        let url = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("contract/fixtures/find-found.json")
        let fixture = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as! [String: Any]
        let found = try Contract.decode(ShellFound.self, from: fixture["data"] as! String)
        XCTAssertEqual(found.tasks.map(\.id), ["t-anna", "t-plumber"])
        XCTAssertNil(found.locked)
    }

    func testAmbiguousMatchesOfferAtMostFive() async throws {
        let tasks = (0..<8).map { #"{"id":"t\#($0)","title":"Call \#($0)"}"# }.joined(separator: ",")
        TaskIntents.engine = { [unowned self] in self.engine(reply: #"{"v":2,"id":"$ID","kind":"answer","data":{"tasks":[\#(tasks)]}}"#) }
        let entities = try await TaskEntityQuery().entities(matching: "call")
        XCTAssertEqual(entities.map(\.id), ["t0", "t1", "t2", "t3", "t4"])
        // An entity Siri already picked keeps its title.
        let again = try await TaskEntityQuery().entities(for: ["t3", "unknown"])
        XCTAssertEqual(again.map(\.title), ["Call 3", String(localized: "Task")])
    }

    func testCompleteSendsTheTaskIntent() async throws {
        let applied = #"{"v":2,"id":"$ID","kind":"answer","data":{"status":"applied","undo":"u1"}}"#
        let answer = await engine(reply: applied).run(ShellTaskIntent(action: "complete", ids: ["t1"]))
        XCTAssertEqual(answer, .done(.applied))
        XCTAssertEqual(sent.first?["kind"] as? String, "intent")
        XCTAssertEqual(sent.first?["name"] as? String, "task")
        let args = try XCTUnwrap(sent.first?["args"] as? [String: Any])
        XCTAssertEqual(args["action"] as? String, "complete")
        XCTAssertEqual(args["ids"] as? [String], ["t1"])
    }

    func testRescheduleSendsTheDay() async throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Rome")!
        let friday = calendar.date(from: DateComponents(year: 2026, month: 12, day: 18, hour: 23, minute: 30))!
        XCTAssertEqual(TaskEngine.day(friday, calendar: calendar), "2026-12-18")
        let queued = #"{"v":2,"id":"$ID","kind":"answer","data":{"status":"queued"}}"#
        let answer = await engine(reply: queued).run(ShellTaskIntent(action: "reschedule", ids: ["t1"], date: "2026-12-18"))
        XCTAssertEqual(answer, .done(.queued))
        XCTAssertEqual((sent.first?["args"] as? [String: Any])?["date"] as? String, "2026-12-18")
    }

    func testAGoneTaskChangesNothing() async throws {
        let gone = #"{"v":2,"id":"$ID","kind":"answer","error":{"code":"not-found"}}"#
        TaskIntents.engine = { [unowned self] in self.engine(reply: gone) }
        do {
            _ = try await TaskIntents.run(ShellTaskIntent(action: "complete", ids: ["gone"]), said: "done")
            XCTFail("a gone task must not read as done")
        } catch let e as TaskIntentError {
            XCTAssertEqual(e, .notFound)
        }
    }

    func testALockedAccountAnswersUnlockFirst() async throws {
        let locked = #"{"v":2,"id":"$ID","kind":"answer","data":{"tasks":[],"locked":true}}"#
        let answer = await engine(reply: locked).find(ShellFindQuery(text: "call"))
        XCTAssertEqual(answer, .locked)
        let refused = #"{"v":2,"id":"$ID","kind":"answer","error":{"code":"locked"}}"#
        setUp_reset()
        let refusedAnswer = await engine(reply: refused).run(ShellTaskIntent(action: "complete", ids: ["t1"]))
        XCTAssertEqual(refusedAnswer, .locked)
    }

    func testNoAnswerInTimeIsUnavailable() async throws {
        let start = Date()
        let answer = await engine(reply: nil, timeout: 1).find(ShellFindQuery(text: "call"))
        XCTAssertEqual(answer, .unavailable)
        XCTAssertLessThan(Date().timeIntervalSince(start), 5)
        let none = TaskEngine(channel: { _ in nil }, timeout: 1)
        let noRun = await none.run(ShellTaskIntent(action: "complete", ids: ["t1"]))
        XCTAssertEqual(noRun, .unavailable)
    }

    func testTheSummaryReadsUpToFiveTitles() {
        XCTAssertEqual(TaskIntents.summary([]), String(localized: "No open task matches."))
        let six = (1...6).map { TaskEntity(id: "t\($0)", title: "T\($0)") }
        XCTAssertEqual(TaskIntents.summary(six), ListFormatter.localizedString(byJoining: ["T1", "T2", "T3", "T4", "T5"]))
    }

    /// A fresh id counter, so the next request is `m1` again.
    private func setUp_reset() {
        n = 0
        sent = []
    }
}
