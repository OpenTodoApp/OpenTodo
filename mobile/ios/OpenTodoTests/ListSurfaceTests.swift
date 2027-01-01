import SwiftUI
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

    func testGlanceCardsStackWhenEitherDoesNotFitItsHalf() {
        // #4199: side by side only while each card's whole count fits its half of the width.
        XCTAssertTrue(HalvesOrStack.fits([100, 120], width: 300, spacing: 10))
        XCTAssertFalse(HalvesOrStack.fits([100, 150], width: 300, spacing: 10), "one wide card stacks both")
        let cards = HalvesOrStack(spacing: 10) {
            Color.red.frame(idealWidth: 150, idealHeight: 40)
            Color.blue.frame(idealWidth: 90, idealHeight: 40)
        }
        let host = UIHostingController(rootView: cards)
        XCTAssertEqual(host.sizeThatFits(in: CGSize(width: 400, height: 1000)).height, 40, accuracy: 0.5)
        XCTAssertEqual(host.sizeThatFits(in: CGSize(width: 300, height: 1000)).height, 90, accuracy: 0.5)
    }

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

    /// A project of thousands of tasks: its section is one block, made in one pass (a run was
    /// copied at every row before, so 3,000 rows took seconds).
    func testALongSectionIsOneBlockMadeInOnePass() throws {
        let items = ListModel.items(try view("today-seeded.json"))
        guard case .row(let r, _, _, _, _, _)? = items.first(where: { if case .row = $0 { return true } else { return false } }) else { return XCTFail("no row") }
        let long = (0..<20_000).map { _ in ListItem.row(r, section: "s", reorderable: true, first: false, last: false, open: nil) }
        let start = Date()
        let blocks = ListModel.blocks(long + [.row(r, section: "t", reorderable: false, first: false, last: false, open: nil)])
        XCTAssertLessThan(Date().timeIntervalSince(start), 1)
        XCTAssertEqual(blocks.map(\.id), ["rows:s", "rows:t"])
        XCTAssertEqual(blocks[0].rowIds.count, 20_000)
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

    func testTheProjectsTabHasCardsAndNoRows() throws {
        let v = try view("list-projects.json")
        XCTAssertEqual(v.projects?.map(\.id), ["home", "shop"])
        XCTAssertEqual(v.projects?.first?.menu.map(\.project.action), ["favourite", "archive"])
        XCTAssertEqual(v.places?.map(\.route), ["/notes"])
        XCTAssertNotNil(v.create)
        XCTAssertEqual(rows(ListModel.items(v)).count, 0)
    }

    /// A project whose sections take each other's rows (native-list-move).
    private func across() throws -> ShellListView {
        var v = try view("list-project.json")
        v.sections = v.sections.map { var x = $0; if x.id.hasPrefix("section:") { x.reorderable = true; x.across = true }; return x }
        return v
    }

    func testSectionsARowMovesAcrossAreOneRunWhereARowLandsUnderTheHeadingAboveIt() throws {
        let items = ListModel.items(try across())
        let blocks = ListModel.blocks(items, across: ["section:", "section:s-later"])
        XCTAssertEqual(blocks.map(\.id), ["card:note:Moving checklist", "span:head:section:", "head:completed"])
        guard case .span(let run) = blocks[1] else { return XCTFail("no run") }
        XCTAssertEqual(keys(run), ["head:section:", "row:call", "row:late", "head:section:s-later"])
        // Under Later's heading: that section, alone in it.
        let landed = try XCTUnwrap(ListModel.landed(run, from: 1, to: 3))
        XCTAssertEqual(landed.section, "section:s-later")
        XCTAssertEqual(landed.ids, ["call"])
        // Back in its own section, below its subtask.
        XCTAssertEqual(ListModel.landed(run, from: 1, to: 2)?.ids, ["late", "call"])
        // Above the first heading: nowhere.
        XCTAssertNil(ListModel.landed(run, from: 1, to: 0))
        // Without the web app's word, every section keeps its own run.
        XCTAssertFalse(ListModel.blocks(items).contains { if case .span = $0 { return true } else { return false } })
    }

    func testARowDroppedInAnotherSectionShowsThereAndTheDropNamesIt() throws {
        let (ch, sent) = channel()
        let s = ListSurface()
        s.attach(ch)
        s.start()
        s.received(try raw(try across()))
        s.reorder(section: "section:s-later", ids: ["call"], id: "call", across: true)
        XCTAssertEqual(s.order, ["section:s-later": ["call"]])
        // Later (folded in the fixture) opened: the row shows there first, and no longer in its own section.
        let shown = ListModel.items(try XCTUnwrap(s.view), opened: ["section:s-later"], order: s.order)
        XCTAssertEqual(rows(shown).first { $0.section == "section:s-later" }?.row.id, "call")
        XCTAssertFalse(rows(shown).contains { $0.section == "section:" && $0.row.id == "call" })
        let args = try XCTUnwrap(sent().last?["args"] as? [String: Any])
        XCTAssertEqual(args["action"] as? String, "reorder")
        XCTAssertEqual(args["section"] as? String, "section:s-later")
        XCTAssertNil(args["before"])
        XCTAssertNil(args["after"])
    }

    /// A project whose sections take ticked rows together while it selects (native-list-select).
    private func selectable() throws -> ShellListView {
        var v = try across()
        v.sections = v.sections.map { var x = $0; if x.id.hasPrefix("section:") { x.together = true }; return x }
        let none = ShellTaskIntent(action: "complete", ids: [])
        v.select = ShellListSelect(title: "{count} selected", done: "Done", actions: [
            ShellRowAction(id: "complete", label: "Complete", task: none),
            ShellRowAction(id: "delete", label: "Move to Trash", destructive: true, task: ShellTaskIntent(action: "delete", ids: [])),
        ])
        return v
    }

    func testTickedRowsDraggedTogetherGatherWhereTheDraggedRowLanded() throws {
        let items = ListModel.items(try selectable())
        guard case .span(let run) = ListModel.blocks(items, across: ["section:", "section:s-later"])[1] else { return XCTFail("no run") }
        // "call" dragged under Later's heading carries "late": both there, in the list's order.
        let later = try XCTUnwrap(ListModel.gathered(run, from: 1, to: 3, ticked: ["call", "late"]))
        XCTAssertEqual(later, Gathered(section: "section:s-later", ids: ["call", "late"], above: nil, below: nil))
        // A row that is not ticked does not carry the others.
        XCTAssertNil(ListModel.gathered(run, from: 2, to: 3, ticked: ["call"]))
        // Above the first heading: nowhere; in a section's own rows, that section.
        XCTAssertNil(ListModel.gathered(run, from: 1, to: 0, ticked: ["call", "late"]))
        let rowsOnly = Array(run[1...2])
        XCTAssertEqual(ListModel.gathered(rowsOnly, from: 1, to: 0, home: "section:", ticked: ["late"])?.ids, ["late", "call"])
        XCTAssertEqual(ListModel.gathered(rowsOnly, from: 1, to: 0, home: "section:", ticked: ["late"])?.below, "call")
    }

    func testTheListSelectsOnTheNativeScreenAndItsBarActsOnTheTickedRows() throws {
        let (ch, sent) = channel()
        let s = ListSurface(route: "/project/p1")
        s.attach(ch)
        s.start()
        s.received(try raw(try selectable()))
        // The menu's Select starts the selection here, and sends nothing.
        let before = sent().count
        s.act(try XCTUnwrap(s.view?.menu.first { $0.id == "select" }))
        XCTAssertTrue(s.selecting)
        XCTAssertEqual(sent().count, before)
        s.tick("late")
        s.tick("call")
        XCTAssertEqual(s.selectTitle, "2 selected")
        XCTAssertEqual(s.tickedIds, ["call", "late"], "in the list's order")
        // Dragged together under Later: they show there, and one reorder names them all.
        s.gather(Gathered(section: "section:s-later", ids: ["call", "late"], above: nil, below: nil), ticked: s.tickedIds)
        XCTAssertEqual(s.order, ["section:s-later": ["call", "late"]])
        var args = try XCTUnwrap(sent().last?["args"] as? [String: Any])
        XCTAssertEqual(args["action"] as? String, "reorder")
        XCTAssertEqual(args["ids"] as? [String], ["call", "late"])
        XCTAssertEqual(args["section"] as? String, "section:s-later")
        XCTAssertEqual(args["route"] as? String, "/project/p1")
        // Complete: every ticked row, and the selection ends.
        s.actOnTicked(try XCTUnwrap(s.view?.select?.actions.first))
        args = try XCTUnwrap(sent().last?["args"] as? [String: Any])
        XCTAssertEqual(args["action"] as? String, "complete")
        XCTAssertEqual(args["ids"] as? [String], ["call", "late"])
        XCTAssertFalse(s.selecting)
        // A web app without the selection: Select sends its intent, as before.
        var old = try selectable()
        old.select = nil
        s.received(try raw(old))
        s.act(try XCTUnwrap(s.view?.menu.first { $0.id == "select" }))
        XCTAssertFalse(s.selecting)
        XCTAssertEqual((sent().last?["args"] as? [String: Any])?["sheet"] as? String, "select")
    }

    func testASelectionKeepsTheRowsStillListedAndEndsWithAViewWithoutIt() throws {
        let s = ListSurface(route: "/project/p1")
        s.received(try raw(try selectable()))
        s.select(true)
        s.tick("call")
        s.tick("gone")
        s.received(try raw(try selectable()))
        XCTAssertEqual(s.ticked, ["call"])
        var old = try selectable()
        old.select = nil
        s.received(try raw(old))
        XCTAssertNil(s.ticked)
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
        XCTAssertEqual(s.views, 1)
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

    // MARK: - The iPad's sidebar and widths (native-tablet-ios 1.1, 1.2)

    func testTheTabletWidths() {
        for w in [412.0, 599] { XCTAssertFalse(TabletLayout.tablet(setting: true, width: w, onServerPage: true), "\(w)") }
        for w in [600.0, 673, 899, 900, 1366] { XCTAssertTrue(TabletLayout.tablet(setting: true, width: w, onServerPage: true), "\(w)") }
        XCTAssertFalse(TabletLayout.tablet(setting: false, width: 1366, onServerPage: true))
        XCTAssertFalse(TabletLayout.tablet(setting: true, width: 1366, onServerPage: false))
        XCTAssertEqual(TabletLayout.sidebarWidth(673), TabletLayout.rail, "the list would keep less than 400 pt")
        XCTAssertEqual(TabletLayout.sidebarWidth(1180), TabletLayout.sidebar)
        XCTAssertEqual(TabletLayout.listWidth(900), 400)
        XCTAssertEqual(TabletLayout.listWidth(1100), 440)
        XCTAssertEqual(SidebarScreen.symbol("inbox"), "FrameInbox", "the rail's own drawing")
        XCTAssertEqual(SidebarScreen.symbol("hash"), "number")
        XCTAssertNil(SidebarScreen.symbol("not-an-icon"))
        XCTAssertNil(SidebarScreen.symbol(nil))
        XCTAssertNil(QuickAddSheet.dialogWidth(599))
        XCTAssertEqual(QuickAddSheet.dialogWidth(600), 560)
    }

    func testTheSidebarFollowsItsViewAndFoldsThroughTheWebApp() throws {
        let (ch, sent) = channel()
        let s = SidebarSurface()
        s.attach(ch)
        s.start()
        XCTAssertEqual(sent().last?["name"] as? String, "sidebar")
        s.received(try raw("sidebar-seeded.json"))
        let v = try XCTUnwrap(s.view)
        XCTAssertEqual(v.destinations.map(\.title), ["Inbox", "Today", "Upcoming"])
        XCTAssertEqual(v.selected, "/today")
        let projects = try XCTUnwrap(v.groups.first { $0.id == "projects" })
        XCTAssertEqual(s.visible(projects.entries).count, projects.entries.count)
        // Folding the parent hides its sub-project at once and tells the web app.
        let parent = try XCTUnwrap(projects.entries.first { $0.folded != nil })
        s.toggle(parent.id, view: parent.folded)
        XCTAssertEqual(s.visible(projects.entries).count, projects.entries.count - 1)
        let m = try XCTUnwrap(sent().last)
        XCTAssertEqual(m["name"] as? String, "task")
        let args = try XCTUnwrap(m["args"] as? [String: Any])
        XCTAssertEqual(args["action"] as? String, "fold")
        XCTAssertEqual(args["route"] as? String, "sidebar")
        XCTAssertEqual(args["section"] as? String, parent.id)
        XCTAssertEqual(args["open"] as? Bool, false)
        // Opening an entry navigates.
        s.open("/project/work")
        XCTAssertEqual(sent().last?["name"] as? String, "navigate")
        XCTAssertEqual((sent().last?["args"] as? [String: Any])?["route"] as? String, "/project/work")
    }

    /// native-sidebar-sync: the sync line comes with the view while the sync needs attention; a tap syncs now.
    func testTheSidebarShowsTheSyncLineAndATapSyncs() throws {
        let (ch, sent) = channel()
        let s = SidebarSurface()
        s.attach(ch)
        s.received(try raw("sidebar-seeded.json"))
        XCTAssertNil(s.view?.status)
        s.received(try raw("sidebar-offline.json"))
        let status = try XCTUnwrap(s.view?.status)
        XCTAssertEqual(status.severity, .warning)
        XCTAssertEqual(status.text, "Offline · 2 pending")
        s.syncNow()
        XCTAssertEqual(sent().last?["name"] as? String, "sync")
    }

    func testALockedSidebarHasItsPlacesOnly() throws {
        let s = SidebarSurface()
        s.received(try raw("sidebar-locked.json"))
        let v = try XCTUnwrap(s.view)
        XCTAssertEqual(v.locked, true)
        XCTAssertTrue(v.groups.isEmpty)
        XCTAssertEqual(v.destinations.count, 3)
    }

    func testATaskInThePaneIsReplacedNotPushed() throws {
        let (ch, sent) = channel()
        let s = ListSurface(route: "/inbox")
        s.attach(ch)
        s.replacing = { true }
        s.openRoute = "/task/a"
        s.open("/task/a")
        XCTAssertNotEqual(sent().last?["name"] as? String, "navigate", "the task in the pane stays")
        s.open("/task/b")
        let m = try XCTUnwrap(sent().last)
        XCTAssertEqual(m["name"] as? String, "navigate")
        XCTAssertEqual((m["args"] as? [String: Any])?["replace"] as? Bool, true)
    }
}
