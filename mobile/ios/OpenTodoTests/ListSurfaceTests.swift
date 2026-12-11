import XCTest
@testable import OpenTodo

/// The native list's items, its optimistic overlay and its surface (native-today-ios 1.1), over
/// the `today` and `list` fixtures the web app writes (mobile/contract/fixtures). The cases of
/// the Android app's `ListModelTest`.
@MainActor
final class ListSurfaceTests: XCTestCase {
    private let dir = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("contract/fixtures")

    private func data(_ name: String) throws -> String {
        let f = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: dir.appendingPathComponent(name))) as? [String: Any], name)
        return try XCTUnwrap(f["data"] as? String, name)
    }

    private func view(_ name: String) throws -> ShellListView { try Contract.decode(ShellListView.self, from: data(name)) }
    private func raw(_ name: String) throws -> ContractRaw { try Contract.decode(ContractRaw.self, from: data(name)) }
    private func raw(_ v: ShellListView) throws -> ContractRaw { try ContractRaw(encoding: v) }
    private func keys(_ items: [ListItem]) -> [String] { items.map(\.id) }

    private func rows(_ items: [ListItem]) -> [(row: ShellRowView, section: String, reorderable: Bool, first: Bool, last: Bool, open: Bool?)] {
        items.compactMap { if case .row(let r, let s, let re, let f, let l, let o) = $0 { return (r, s, re, f, l, o) } else { return nil } }
    }

    /// A channel whose page records what the shell sends.
    private func channel() -> (SurfaceChannel, () -> [[String: Any]]) {
        var sent: [[String: Any]] = []
        var n = 0
        let ch = SurfaceChannel { n += 1; return "m\(n)" }
        ch.connect { sent.append(try! JSONSerialization.jsonObject(with: Data($0.utf8)) as! [String: Any]) }
        return (ch, { sent })
    }

    // MARK: - The items

    func testTheSeededDayInThePhonesOrder() throws {
        let v = try view("today-seeded.json")
        let items = ListModel.items(v)
        XCTAssertEqual(keys(items), ["card:briefing:\(v.cards[0].title)", "tiles", "head:earlier", "row:late", "row:call", "row:plain", "card:close-day:\(v.cards.last!.title)"])
        let r = rows(items)
        XCTAssertFalse(r[0].reorderable, "Earlier is not reordered")
        XCTAssertTrue(r.last!.reorderable)
        // Each group's rows share one card: the first and the last round its corners.
        let today = r.filter { $0.section != "earlier" }
        XCTAssertEqual(today.map(\.first), [true, false])
        XCTAssertEqual(today.map(\.last), [false, true])
        XCTAssertTrue(r[0].first && r[0].last)
        // A section's rows are one block, which a drag reorders.
        XCTAssertEqual(ListModel.blocks(items).map(\.id), ["card:briefing:\(v.cards[0].title)", "tiles", "head:earlier", "rows:earlier", "rows:today", "card:close-day:\(v.cards.last!.title)"])
        XCTAssertEqual(ListModel.blocks(items)[4].rowIds, ["call", "plain"])
    }

    func testEmptyLockedAndPaged() throws {
        XCTAssertEqual(keys(ListModel.items(try view("today-empty.json"))), ["empty", "card:close-day:Close the day"])
        XCTAssertEqual(keys(ListModel.items(try view("today-locked.json"))), [])
        // A long Earlier arrives folded: its heading alone, until the person opens it.
        let paged = try view("today-paged.json")
        XCTAssertEqual(keys(ListModel.items(paged)), ["tiles", "head:earlier", "card:close-day:Close the day"])
        let open = ListModel.items(paged, opened: ["earlier"])
        XCTAssertEqual(rows(open).count, 200)
        XCTAssertEqual(open.filter { if case .more = $0 { return true } else { return false } }, [.more(section: "earlier", count: 50)])
    }

    func testAFoldedSectionClosesAndOpens() throws {
        let closed = ListModel.items(try view("today-seeded.json"), closed: ["earlier"])
        XCTAssertFalse(closed.contains { $0.id == "row:late" })
        guard case .heading(_, let open)? = closed.first(where: { $0.id == "head:earlier" }) else { return XCTFail("no heading") }
        XCTAssertFalse(open)
    }

    func testARowMovesByWholePlacesWithinItsSection() {
        XCTAssertEqual(ListModel.moved(["a", "b", "c"], id: "a", steps: 1), ["b", "a", "c"])
        XCTAssertEqual(ListModel.moved(["a", "b", "c"], id: "c", steps: -5), ["c", "a", "b"])
        XCTAssertNil(ListModel.moved(["a", "b", "c"], id: "a", steps: -1))
        XCTAssertNil(ListModel.moved(["a", "b"], id: "x", steps: 1))
    }

    func testTheOverlayHidesUntilTheViewAgreesTheWebAppRefusesOrTenSecondsPass() throws {
        var now: TimeInterval = 0
        let o = ListOverlay { now }
        let v = try view("today-seeded.json")
        o.hide(["call"], section: "today", token: "i1")
        XCTAssertTrue(o.hides("call", section: "today"))
        XCTAssertFalse(o.hides("call", section: "earlier"), "only in the section it left")
        XCTAssertFalse(ListModel.items(v) { id, s in o.hides(id, section: s) }.contains { $0.id == "row:call" })

        // A view that still lists it (sent before the write): still hidden.
        now = 0.5
        o.viewed(v)
        XCTAssertTrue(o.hides("call", section: "today"))
        // The view without it: confirmed, the entry goes.
        var without = v
        without.sections[1].rows.remove(at: 0)
        o.viewed(without)
        XCTAssertEqual(o.count, 0)

        // Refused: the row comes back.
        o.hide(["plain"], section: "today", token: "i2")
        o.failed("i2")
        XCTAssertFalse(o.hides("plain", section: "today"))

        // Never confirmed: back after ten seconds.
        o.hide(["plain"], section: "today", token: "i3")
        now += ListOverlay.restore - 0.001
        XCTAssertTrue(o.hides("plain", section: "today"))
        now += 0.001
        XCTAssertFalse(o.hides("plain", section: "today"))
        XCTAssertTrue(o.expire())
        XCTAssertEqual(o.count, 0)
    }

    func testAProjectHasItsSectionsAndItsFolds() throws {
        let v = try view("list-project.json")
        XCTAssertEqual(keys(ListModel.items(v)), ["card:note:Moving checklist", "head:section:", "row:call", "row:late", "head:section:s-later", "head:completed"])
        // The parent carries its fold; its subtask none.
        XCTAssertEqual(rows(ListModel.items(v)).map(\.open), [true, nil])
    }

    // MARK: - The surface

    func testTodaySubscribesWhileShownAndKeepsItsView() throws {
        let (ch, sent) = channel()
        let s = ListSurface()
        s.attach(ch)
        XCTAssertNil(s.view)
        s.start()
        XCTAssertEqual(sent().last?["kind"] as? String, "subscribe")
        XCTAssertEqual(sent().last?["name"] as? String, "today")
        XCTAssertNil(sent().last?["args"] as? [String: Any])
        XCTAssertTrue(s.waiting)
        XCTAssertFalse(s.drawable)
        s.received(try raw("today-seeded.json"))
        XCTAssertFalse(s.waiting)
        XCTAssertTrue(s.drawable)
        XCTAssertEqual(s.received, 1)
        s.stop()
        XCTAssertEqual(sent().last?["kind"] as? String, "unsubscribe")
        // A locked view is not drawn.
        s.received(try raw("today-locked.json"))
        XCTAssertFalse(s.drawable)
    }

    func testAnOlderWebAppWithoutTheViewLeavesThePage() throws {
        let (ch, sent) = channel()
        let s = ListSurface()
        var changed = 0
        s.changed = { changed += 1 }
        s.attach(ch)
        s.start()
        let id = try XCTUnwrap(sent().last?["id"] as? String)
        ch.receive(#"{"v":2,"id":"\#(id)","kind":"answer","error":{"code":"unknown","message":"no view"}}"#)
        XCTAssertTrue(s.unavailable)
        XCTAssertFalse(s.waiting)
        XCTAssertEqual(changed, 1)
    }

    func testACompleteLeavesAtOnceAndAFailureBringsItBack() throws {
        let (ch, sent) = channel()
        let s = ListSurface()
        s.attach(ch)
        s.start()
        s.received(try raw("today-seeded.json"))
        let call = try XCTUnwrap(s.view?.sections[1].rows[0])
        let complete = try XCTUnwrap(call.actions.first { $0.id == "complete" })
        s.act(complete, section: "today")
        XCTAssertFalse(s.items.contains { $0.id == "row:call" })
        // The intent is the view's, as it prepared it.
        let m = try XCTUnwrap(sent().last)
        XCTAssertEqual(m["kind"] as? String, "intent")
        XCTAssertEqual(m["name"] as? String, "task")
        XCTAssertEqual((m["args"] as? [String: Any])?["action"] as? String, complete.task.action)
        XCTAssertEqual((m["args"] as? [String: Any])?["ids"] as? [String], complete.task.ids)
        let id = try XCTUnwrap(m["id"] as? String)
        ch.receive(#"{"v":2,"id":"\#(id)","kind":"answer","error":{"code":"invalid","message":"no"}}"#)
        XCTAssertTrue(s.items.contains { $0.id == "row:call" })
    }

    func testTheAnswersWordsAreTheToastAndUndoSendsItsToken() throws {
        let (ch, sent) = channel()
        let s = ListSurface()
        s.attach(ch)
        s.start()
        s.received(try raw("today-seeded.json"))
        let call = try XCTUnwrap(s.view?.sections[1].rows[0])
        s.act(try XCTUnwrap(call.actions.first { $0.id == "complete" }), section: "today")
        let id = try XCTUnwrap(sent().last?["id"] as? String)
        ch.receive(#"{"v":2,"id":"\#(id)","kind":"answer","data":{"status":"applied","undo":"u1","message":"Completed"}}"#)
        let t = try XCTUnwrap(s.toast)
        XCTAssertEqual(t.message, "Completed")
        s.undo(t)
        XCTAssertNil(s.toast)
        XCTAssertEqual(sent().last?["name"] as? String, "undo")
        XCTAssertEqual((sent().last?["args"] as? [String: Any])?["token"] as? String, "u1")
    }

    func testADropSendsReorderWithItsNewNeighbours() throws {
        let (ch, sent) = channel()
        let s = ListSurface()
        s.attach(ch)
        s.start()
        s.received(try raw("today-seeded.json"))
        s.reorder(section: "today", ids: ["plain", "call"], id: "plain")
        XCTAssertEqual(rows(s.items).filter { $0.section == "today" }.map(\.row.id), ["plain", "call"])
        let args = try XCTUnwrap(sent().last?["args"] as? [String: Any])
        XCTAssertEqual(args["action"] as? String, "reorder")
        XCTAssertEqual(args["ids"] as? [String], ["plain"])
        XCTAssertEqual(args["section"] as? String, "today")
        XCTAssertNil(args["before"])
        XCTAssertEqual(args["after"] as? String, "call")
        // Answered, the next view is the truth.
        let id = try XCTUnwrap(sent().last?["id"] as? String)
        ch.receive(#"{"v":2,"id":"\#(id)","kind":"answer","data":{"status":"applied"}}"#)
        s.received(try raw("today-seeded.json"))
        XCTAssertEqual(s.order, [:])
    }

    func testAListFollowsItsRouteAndAFoldIsAnIntentShownAtOnce() throws {
        let (ch, sent) = channel()
        let s = ListSurface(route: "/project/home")
        s.attach(ch)
        s.start()
        XCTAssertEqual(sent().last?["name"] as? String, "list")
        XCTAssertEqual((sent().last?["args"] as? [String: Any])?["route"] as? String, "/project/home")
        s.received(try raw("list-project.json"))

        // Opening the folded section: drawn open at once, and the fold goes to the web app.
        s.toggle("section:s-later", folded: true, open: false)
        XCTAssertTrue(s.items.contains { $0.id == "row:plain" })
        let fold = try XCTUnwrap(sent().last?["args"] as? [String: Any])
        XCTAssertEqual(fold["action"] as? String, "fold")
        XCTAssertEqual(fold["section"] as? String, "section:s-later")
        XCTAssertEqual(fold["open"] as? Bool, true)
        XCTAssertEqual(fold["route"] as? String, "/project/home")
        // A view that still folds it keeps it open; one that agrees drops the stand-in.
        s.received(try raw("list-project.json"))
        XCTAssertEqual(s.opened, ["section:s-later"])
        var agreed = try view("list-project.json")
        agreed.sections[1].folded = nil
        s.received(try raw(agreed))
        XCTAssertEqual(s.opened, [])
    }

    func testAParentFoldsAtOnceAndTheFoldGoesToTheWebApp() throws {
        let (ch, sent) = channel()
        let s = ListSurface(route: "/project/home")
        s.attach(ch)
        s.start()
        s.received(try raw("list-project.json"))
        let parent = try XCTUnwrap(s.view?.sections[0].rows[0])
        s.foldRow(parent)
        // Its subtask leaves at once, and the chevron turns.
        let r = rows(s.items)
        XCTAssertEqual(r.map(\.row.id), ["call"])
        XCTAssertEqual(r.first?.open, false)
        let fold = try XCTUnwrap(sent().last?["args"] as? [String: Any])
        XCTAssertEqual(fold["action"] as? String, "fold-row")
        XCTAssertEqual(fold["ids"] as? [String], ["call"])
        XCTAssertEqual(fold["open"] as? Bool, false)
        // A view sent before the write keeps the stand-in; one that agrees drops it.
        s.received(try raw("list-project.json"))
        XCTAssertEqual(s.rowFolds, ["call": false])
        var agreed = try view("list-project.json")
        agreed.sections[0].rows[0].fold?.open = false
        agreed.sections[0].rows.remove(at: 1)
        s.received(try raw(agreed))
        XCTAssertEqual(s.rowFolds, [:])
    }

    func testABoardIsNotDrawn() throws {
        let s = ListSurface(route: "/project/home")
        s.received(try raw("list-board.json"))
        XCTAssertFalse(s.drawable)
        s.received(try raw("list-project.json"))
        XCTAssertTrue(s.drawable)
    }

    func testARowOpensItsTaskAndTheMenuButtonTheDrawer() throws {
        let (ch, sent) = channel()
        let s = ListSurface()
        var left = 0
        s.leaving = { left += 1 }
        s.attach(ch)
        s.open("/task/call")
        XCTAssertEqual(left, 1)
        XCTAssertEqual(sent().last?["name"] as? String, "navigate")
        XCTAssertEqual((sent().last?["args"] as? [String: Any])?["route"] as? String, "/task/call")
        s.drawer()
        XCTAssertEqual(sent().last?["name"] as? String, "open-drawer")
        s.sync()
        XCTAssertTrue(s.syncing)
        let id = try XCTUnwrap(sent().last?["id"] as? String)
        XCTAssertEqual(sent().last?["name"] as? String, "sync")
        ch.receive(#"{"v":2,"id":"\#(id)","kind":"answer","data":{"status":"applied"}}"#)
        XCTAssertFalse(s.syncing)
    }

    func testTheKeptViewIsDrawnUntilTheFirstLiveOne() throws {
        let s = ListSurface()
        s.restore(try raw("today-seeded.json"))
        XCTAssertNotNil(s.view)
        let locked = ListSurface()
        locked.restore(try raw("today-locked.json"))
        XCTAssertNil(locked.view, "a locked view is never drawn from storage")
    }
}
