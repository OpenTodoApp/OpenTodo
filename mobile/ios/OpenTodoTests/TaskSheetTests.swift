import XCTest
@testable import OpenTodo

/// The quick sheet of a task (native-task-sheet 2.1): it follows the `task-sheet` view, sends the
/// picks the view prepared through its list, renames only a changed title, and opens the task's
/// page when the web app has no sheet, the task is gone or the page does not answer in time.
@MainActor
final class TaskSheetTests: XCTestCase {
    private let dir = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("contract/fixtures")

    private func data(_ name: String) throws -> String {
        let f = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: dir.appendingPathComponent(name))) as? [String: Any], name)
        return try XCTUnwrap(f["data"] as? String, name)
    }

    /// A channel whose page records what the shell sends.
    private func channel() -> (SurfaceChannel, () -> [[String: Any]]) {
        var sent: [[String: Any]] = []
        var n = 0
        let ch = SurfaceChannel { n += 1; return "m\(n)" }
        ch.connect { sent.append(try! JSONSerialization.jsonObject(with: Data($0.utf8)) as! [String: Any]) }
        return (ch, { sent })
    }

    private var timers: [() -> Void] = []
    private var sent: [ShellTaskIntent] = []
    private var opened: [String] = []

    private func surface(_ ch: SurfaceChannel) -> TaskSheetSurface {
        let s = TaskSheetSurface(later: { [unowned self] _, fn in self.timers.append(fn) })
        s.attach(ch)
        return s
    }

    @discardableResult
    private func open(_ s: TaskSheetSurface, id: String = "t-dentist") -> Bool {
        s.open(id: id, route: "/task/\(id)", send: { [unowned self] in self.sent.append($0) }, open: { [unowned self] in self.opened.append($0) })
    }

    override func setUp() {
        timers = []
        sent = []
        opened = []
    }

    func testFollowsTheViewAndSendsThePicks() throws {
        let (ch, out) = channel()
        let s = surface(ch)
        var changes = 0
        s.changed = { changes += 1 }
        XCTAssertTrue(open(s))
        let sub = try XCTUnwrap(out().last)
        XCTAssertEqual(sub["kind"] as? String, "subscribe")
        XCTAssertEqual(sub["name"] as? String, "task-sheet")
        XCTAssertEqual((sub["args"] as? [String: Any])?["id"] as? String, "t-dentist")
        XCTAssertFalse(s.shown, "nothing shows before the view")
        ch.receive(#"{"v":2,"id":"m1","kind":"answer","name":"task-sheet","seq":0,"data":"# + (try data("task-sheet.json")) + "}")
        let sheet = try XCTUnwrap(s.sheet)
        XCTAssertTrue(s.shown)
        XCTAssertEqual(changes, 1)
        XCTAssertEqual(sheet.picks.first { $0.selected == true }?.id, "tomorrow")
        s.act(sheet.picks[0])
        XCTAssertEqual(sent.last?.action, "reschedule")
        XCTAssertTrue(s.shown, "a date pick keeps the sheet open")
        // The late timer of this sheet changes nothing once its view came.
        timers.forEach { $0() }
        XCTAssertTrue(s.shown)
        XCTAssertEqual(opened, [])
        // Choose… opens the web picker: this sheet closes first.
        s.act(try XCTUnwrap(sheet.choose))
        XCTAssertFalse(s.shown)
        XCTAssertEqual(sent.last?.sheet, .date)
        XCTAssertEqual(out().last?["kind"] as? String, "unsubscribe")
    }

    /// native-day-picker 2.1: a tapped day goes back as the view's `reschedule` with that day, the
    /// sheet stays open; More options closes it and opens the web date sheet.
    func testADayFromTheCalendar() throws {
        let (ch, _) = channel()
        let s = surface(ch)
        open(s)
        ch.receive(#"{"v":2,"id":"m1","kind":"answer","name":"task-sheet","seq":0,"data":"# + (try data("task-sheet-day-picker.json")) + "}")
        let d = try XCTUnwrap(s.sheet?.dayPicker)
        XCTAssertEqual(d.day, "2026-10-23")
        XCTAssertEqual(d.weekStart, 1)
        s.pick(day: "2026-10-29")
        XCTAssertEqual(sent.last, ShellTaskIntent(action: "reschedule", ids: ["t-dentist"], date: "2026-10-29"))
        XCTAssertTrue(s.shown)
        s.act(d.more)
        XCTAssertFalse(s.shown)
        XCTAssertEqual(sent.last?.sheet, .date)
        // Without the calendar in the view, nothing is sent.
        s.pick(day: "2026-10-30")
        XCTAssertEqual(sent.count, 2)
    }

    /// The calendar's days: noon of the day in the person's zone, back to the same YYYY-MM-DD, and
    /// the week from the web app's first day.
    func testCalendarDays() {
        let cal = DayCalendar.calendar(weekStart: 0)
        XCTAssertEqual(cal.firstWeekday, 1)
        XCTAssertEqual(DayCalendar.calendar(weekStart: 1).firstWeekday, 2)
        for day in ["2026-10-29", "2026-03-29", "2027-01-01", "2028-02-29"] {
            XCTAssertEqual(DayCalendar.date(day, in: cal).map { DayCalendar.day($0, in: cal) }, day)
        }
        XCTAssertNil(DayCalendar.date("soon", in: cal))
    }

    func testRenamesOnlyAChangedTitle() throws {
        let (ch, _) = channel()
        let s = surface(ch)
        open(s)
        ch.receive(#"{"v":2,"id":"m1","kind":"answer","name":"task-sheet","seq":0,"data":"# + (try data("task-sheet.json")) + "}")
        s.rename("Call the dentist")
        s.rename("   ")
        XCTAssertEqual(sent.count, 0)
        s.rename(" Call the dentist at 5 ")
        XCTAssertEqual(sent.last, ShellTaskIntent(action: "rename", ids: ["t-dentist"], title: "Call the dentist at 5"))
        s.details()
        XCTAssertFalse(s.shown)
        XCTAssertEqual(opened, ["/task/t-dentist"])
    }

    func testAReadOnlyTaskIsNotRenamed() throws {
        let (ch, _) = channel()
        let s = surface(ch)
        open(s)
        ch.receive(#"{"v":2,"id":"m1","kind":"answer","name":"task-sheet","seq":0,"data":"# + (try data("task-sheet-read-only.json")) + "}")
        XCTAssertEqual(s.sheet?.readOnly, true)
        s.rename("Something else")
        XCTAssertEqual(sent.count, 0)
    }

    func testAWebAppWithoutTheSheetOpensThePageNowAndLater() {
        let (ch, _) = channel()
        let s = surface(ch)
        XCTAssertTrue(open(s))
        ch.receive(#"{"v":2,"id":"m1","kind":"answer","name":"task-sheet","error":{"code":"invalid"}}"#)
        XCTAssertEqual(opened, ["/task/t-dentist"])
        XCTAssertFalse(s.shown)
        XCTAssertFalse(s.supported)
        XCTAssertFalse(open(s), "the next tap opens the page itself")
    }

    func testAGoneTaskOpensThePageAndTheNextTapTriesAgain() {
        let (ch, _) = channel()
        let s = surface(ch)
        open(s)
        ch.receive(#"{"v":2,"id":"m1","kind":"answer","name":"task-sheet","error":{"code":"not-found"}}"#)
        XCTAssertEqual(opened, ["/task/t-dentist"])
        XCTAssertTrue(s.supported)
        XCTAssertTrue(open(s, id: "t-other"))
    }

    func testAPageThatDoesNotAnswerInTimeOpensTheTask() {
        let (ch, out) = channel()
        let s = surface(ch)
        open(s)
        XCTAssertEqual(timers.count, 1)
        timers[0]()
        XCTAssertEqual(opened, ["/task/t-dentist"])
        XCTAssertEqual(out().last?["kind"] as? String, "unsubscribe")
    }

    // MARK: - The native task page (native-projects-task-page 2.2)

    private func page(_ ch: SurfaceChannel) -> TaskPageSurface {
        let p = TaskPageSurface(later: { [unowned self] _, fn in self.timers.append(fn) })
        p.attach(ch)
        return p
    }

    func testOpenDetailsOpensTheNativePageWhenTheFrameHasOne() throws {
        let (ch, out) = channel()
        let s = surface(ch)
        let p = page(ch)
        s.pageWanted = { id, route, open in p.open(id: id, route: route, open: open) }
        XCTAssertTrue(open(s))
        ch.receive(#"{"v":2,"id":"m1","kind":"answer","name":"task-sheet","seq":0,"data":"# + (try data("task-sheet.json")) + "}")
        s.details()
        XCTAssertFalse(s.shown)
        XCTAssertEqual(opened, [], "the web page waits for the native one")
        let sub = try XCTUnwrap(out().last)
        XCTAssertEqual(sub["name"] as? String, "task-page")
        let id = try XCTUnwrap(sub["id"] as? String)
        ch.receive(#"{"v":2,"id":""# + id + #"","kind":"answer","name":"task-page","seq":0,"data":"# + (try data("task-page.json")) + "}")
        let shown = try XCTUnwrap(p.page)
        XCTAssertEqual(shown.id, "t-quotes")
        XCTAssertEqual(shown.subtasks.count, 2)
        XCTAssertTrue(p.editable)
    }

    func testThePageSendsItsChangesAndOpensItsWebParts() throws {
        let (ch, out) = channel()
        let p = page(ch)
        XCTAssertTrue(p.open(id: "t-quotes", route: "/task/t-quotes", open: { [unowned self] in self.opened.append($0) }))
        ch.receive(#"{"v":2,"id":"m1","kind":"answer","name":"task-page","seq":0,"data":"# + (try data("task-page.json")) + "}")
        let shown = try XCTUnwrap(p.page)
        func last() -> [String: Any] { (out().last?["args"] as? [String: Any]) ?? [:] }
        p.notes("Ask Ada.")
        XCTAssertEqual(last()["action"] as? String, "notes")
        XCTAssertEqual(last()["notes"] as? String, "Ask Ada.")
        p.addSubtask("  Pay  ")
        XCTAssertEqual(last()["action"] as? String, "add-subtask")
        XCTAssertEqual(last()["title"] as? String, "Pay")
        let open = try XCTUnwrap(shown.subtasks.first { !$0.done }?.toggle)
        p.send(open)
        XCTAssertEqual(last()["action"] as? String, "complete")
        XCTAssertTrue(p.shown)
        // A row the page does not draw natively opens the web page (Reminder; Repeat becomes a menu in native-repeat).
        let reminders = try XCTUnwrap(shown.schedule.first { $0.id == "reminders" }?.action)
        p.act(reminders)
        XCTAssertEqual(last()["action"] as? String, "page")
        XCTAssertEqual(last()["route"] as? String, "/task/t-quotes")
        XCTAssertFalse(p.shown, "a web part closes the native page")
    }

    func testAReadOnlyPageChangesNothing() throws {
        let (ch, out) = channel()
        let p = page(ch)
        p.open(id: "t-quotes", route: "/task/t-quotes", open: { _ in })
        ch.receive(#"{"v":2,"id":"m1","kind":"answer","name":"task-page","seq":0,"data":"# + (try data("task-page-read-only.json")) + "}")
        XCTAssertFalse(p.editable)
        let before = out().count
        p.notes("x")
        p.addSubtask("x")
        p.rename("x")
        p.toggleDone()
        XCTAssertEqual(out().count, before)
        XCTAssertTrue(try XCTUnwrap(p.page).subtasks.allSatisfy { $0.toggle == nil })
    }

    func testAWebAppWithoutThePageOpensTheWebPage() {
        let (ch, _) = channel()
        let p = page(ch)
        XCTAssertTrue(p.open(id: "t-quotes", route: "/task/t-quotes", open: { [unowned self] in self.opened.append($0) }))
        ch.receive(#"{"v":2,"id":"m1","kind":"answer","name":"task-page","error":{"code":"invalid"}}"#)
        XCTAssertEqual(opened, ["/task/t-quotes"])
        XCTAssertFalse(p.open(id: "t-quotes", route: "/task/t-quotes", open: { _ in }), "no more asking in this run")
    }

    // MARK: - The task page's notes as read

    func testNotesRenderInlineMarkdownAndKeepListsAndHeadingsAsText() {
        let text = NotesText.rendered("# Plan\nAsk about **lead times**, *soon*, `v2`.\n- one\n- two")
        XCTAssertEqual(String(text.characters), "# Plan\nAsk about lead times, soon, v2.\n- one\n- two")
        func intent(_ word: String) -> InlinePresentationIntent? {
            text.runs.first { String(text[$0.range].characters) == word }?.inlinePresentationIntent
        }
        XCTAssertEqual(intent("lead times"), .stronglyEmphasized)
        XCTAssertEqual(intent("soon"), .emphasized)
        XCTAssertEqual(intent("v2"), .code)
    }

    func testNotesKeepOnlyWebLinks() {
        let text = NotesText.rendered("[site](https://example.com) [plain](http://example.com) [run](javascript:alert(1)) [mail](mailto:a@example.com) [app](opentodo://x)")
        let links = text.runs.compactMap { run in run.link.map { (String(text[run.range].characters), $0.absoluteString) } }
        XCTAssertEqual(links.map(\.0), ["site", "plain"])
        XCTAssertEqual(links.map(\.1), ["https://example.com", "http://example.com"])
        XCTAssertEqual(String(text.characters), "site plain run mail app")
    }

    func testNotesWithoutMarkdownStayAsWritten() {
        let source = "Line one\n\n  indented * not bold"
        XCTAssertEqual(String(NotesText.rendered(source).characters), source)
    }

    // MARK: - Text people wrote, in its own direction

    func testUserTextTakesItsDirectionFromItsFirstLetter() {
        XCTAssertEqual(UserText.rightToLeft("Get three quotes"), false)
        XCTAssertEqual(UserText.rightToLeft("اشترِ الحليب"), true)
        XCTAssertEqual(UserText.rightToLeft("12:30 اجتماع with Sam"), true, "figures and punctuation are skipped")
        XCTAssertEqual(UserText.rightToLeft("– מרים called"), true)
        XCTAssertEqual(UserText.rightToLeft("**Ask** عن الأسعار"), false, "the first letter decides, as plaintext does")
        XCTAssertNil(UserText.rightToLeft(""))
        XCTAssertNil(UserText.rightToLeft("  123 — 45 "))
    }
}

