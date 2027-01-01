import XCTest
@testable import OpenTodo

/// How the kit's task row reads its view (native-kit task 3.2), the same cases as the Android app's `TaskRowTest`.
final class TaskRowTests: XCTestCase {
    private let row = RowModel(id: "t1", title: "Call the dentist", priority: 1, checkLabel: "Complete task")

    func testAtMostFourFactsShow() {
        var r = row
        r.facts = (1...6).map { RowFact(id: "f\($0)", text: "fact \($0)") }
        XCTAssertEqual(RowLook.facts(r).map(\.id), ["f1", "f2", "f3", "f4"])
    }

    func testADetailedRowShowsEveryFactFourToALine() {
        var r = row
        r.facts = (1...6).map { RowFact(id: "f\($0)", text: "fact \($0)") }
        XCTAssertEqual(RowLook.factLines(r).map { $0.map(\.id) }, [["f1", "f2", "f3", "f4"]])
        r.detailed = true
        XCTAssertEqual(RowLook.factLines(r).map { $0.map(\.id) }, [["f1", "f2", "f3", "f4"], ["f5", "f6"]])
        r.facts = []
        XCTAssertEqual(RowLook.factLines(r).count, 0)
    }

    func testADoneTitleIsFaintAndTonesColourTheirFacts() {
        var done = row
        done.done = true
        XCTAssertEqual(RowLook.titleRole(row), "textStrong")
        XCTAssertEqual(RowLook.titleRole(done), "faint")
        // #4049: a step waiting in sequence is muted, and faint once done.
        var waiting = row
        waiting.waiting = true
        XCTAssertEqual(RowLook.titleRole(waiting), "muted")
        waiting.done = true
        XCTAssertEqual(RowLook.titleRole(waiting), "faint")
        // #4069: a task closed as Won't do shows a dash in its done circle, a completed one the tick.
        XCTAssertTrue(Check.dashed(.done, wontDo: true))
        XCTAssertFalse(Check.dashed(.done, wontDo: false))
        XCTAssertFalse(Check.dashed(.open, wontDo: true))
        XCTAssertEqual([RowFact(id: "d", text: "Yesterday", tone: "danger"), RowFact(id: "a", text: "Today", tone: "accent"), RowFact(id: "p", text: "Home")].map(RowLook.factRole), ["danger", "accent", "muted"])
        for role in ["textStrong", "faint", "danger", "accent", "muted", "selected"] { XCTAssertNotNil(FallbackRoles.light[role], role) }
    }

    func testTheRowIsAtLeast48Or44InCompact() {
        XCTAssertEqual(RowLook.minHeight(.comfortable), 48)
        XCTAssertEqual(RowLook.minHeight(.compact), 44)
    }

    func testTheCheckFollowsTheTaskAndAPendingTap() {
        var done = row
        done.done = true
        XCTAssertEqual(RowLook.check(row), .open)
        XCTAssertEqual(RowLook.check(done), .done)
        XCTAssertEqual(RowLook.check(row, pending: true), .pending)
    }
}
