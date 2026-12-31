package app.opentodo.surfaces

import app.opentodo.contract.ShellListView
import app.opentodo.contract.ShellSwipeAction
import app.opentodo.contract.ShellSwipeSide
import app.opentodo.surfaces.list.RowSwipes
import app.opentodo.SurfaceChannel
import app.opentodo.surfaces.list.ListSurface
import app.opentodo.surfaces.list.Overlay
import app.opentodo.surfaces.list.ListItem
import app.opentodo.surfaces.list.ListModel
import app.opentodo.surfaces.list.rowModel
import app.opentodo.kit.RowLook
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The native Today's items and its optimistic overlay (native-today-android 2.1, 2.3), over the
 * `today` fixtures the web app writes (mobile/contract/fixtures/today-*.json).
 */
class ListModelTest {
    private fun fixture(name: String) = JSONObject(javaClass.classLoader!!.getResource("fixtures/$name")!!.readText())
    private fun view(name: String) = ShellListView.parse(fixture(name).getString("data"))
    private fun keys(items: List<ListItem>) = items.map { it.key }

    /** The JSON with its keys sorted, so two writings of the same value compare equal. */
    private fun canon(v: Any?): Any? = when (v) {
        is JSONObject -> v.keys().asSequence().sorted().joinToString(",", "{", "}") { "\"$it\":${canon(v.get(it))}" }
        is org.json.JSONArray -> (0 until v.length()).joinToString(",", "[", "]") { canon(v.get(it)).toString() }
        is String -> JSONObject.quote(v)
        else -> v.toString()
    }

    @Test
    fun swipesFollowTheRowAndNeverPromoteASecondaryAction() {
        val row = view("today-seeded.json").sections[1].rows.first()
        val legacy = RowSwipes(row)
        assertEquals("complete", legacy.release(70f).single().id)
        assertEquals("schedule", legacy.release(-70f).single().id)
        val tomorrow = ShellSwipeAction("tomorrow", "Tomorrow", "swipe-tomorrow")
        val trash = ShellSwipeAction("delete", "Trash", "delete", destructive = true)
        val custom = RowSwipes(row.copy(swipeRight = ShellSwipeSide(more = emptyList()), swipeLeft = ShellSwipeSide(tomorrow, listOf(trash))))
        assertTrue(custom.release(120f).isEmpty())
        assertTrue(custom.release(-40f).isEmpty())
        assertEquals(listOf("tomorrow", "delete"), custom.release(-70f).map { it.id })
        assertEquals("swipe-tomorrow", custom.release(-110f).single().task.action)
        assertEquals(listOf(row.id), custom.release(-110f).single().task.ids)
        for (others in listOf(emptyList(), listOf(tomorrow))) {
            val destructive = RowSwipes(row.copy(swipeLeft = ShellSwipeSide(primary = trash, more = others)))
            assertTrue(destructive.asks(-60f))
            assertTrue(destructive.asks(-125f))
            assertEquals("delete", destructive.release(-125f).first().id)
        }
        val noFirst = RowSwipes(row.copy(swipeLeft = ShellSwipeSide(more = listOf(trash))))
        assertTrue(noFirst.asks(-120f))
        assertEquals("delete", noFirst.release(-120f).single().id)
    }

    @Test
    fun everyFixtureReadsAndWritesBackUnchanged() {
        for (name in listOf("today-seeded.json", "today-empty.json", "today-locked.json", "today-paged.json", "list-upcoming.json", "list-project.json", "list-inbox.json", "list-detailed.json", "list-board.json")) {
            val f = fixture(name)
            val v = ShellListView.parse(f.getString("data"))
            assertEquals(name, canon(JSONObject(f.getString("data"))), canon(v.toJson()))
            val want = f.getJSONObject("expect")
            if (want.has("locked")) assertEquals(name, want.getBoolean("locked"), v.locked)
            val sections = want.getJSONArray("sections")
            assertEquals(name, sections.length(), v.sections.size)
            for (i in 0 until sections.length()) {
                assertEquals(name, sections.getJSONObject(i).getInt("rows"), v.sections[i].rows.size)
                if (sections.getJSONObject(i).has("more")) assertEquals(name, sections.getJSONObject(i).getLong("more"), v.sections[i].more ?: 0L)
            }
        }
    }

    @Test
    fun theSeededDayInThePhonesOrder() {
        val v = view("today-seeded.json")
        val items = ListModel.items(v)
        assertEquals(
            listOf("card:briefing:${v.cards[0].title}", "tiles", "head:earlier", "row:late", "row:call", "row:plain", "card:close-day:${v.cards.last().title}"),
            keys(items),
        )
        val late = items.filterIsInstance<ListItem.Row>().first()
        assertFalse("Earlier is not reordered", late.reorderable)
        assertTrue(items.filterIsInstance<ListItem.Row>().last().reorderable)
        // Each group's rows share one card: the first and the last round its corners.
        val today = items.filterIsInstance<ListItem.Row>().filter { it.section != "earlier" }
        assertEquals(listOf(true to false, false to true), today.map { it.first to it.last })
        assertTrue(late.first && late.last)
    }

    @Test
    fun emptyLockedAndPaged() {
        assertEquals(listOf("empty", "card:close-day:Close the day"), keys(ListModel.items(view("today-empty.json"))))
        assertEquals(emptyList<String>(), keys(ListModel.items(view("today-locked.json"))))
        // A long Earlier arrives folded: its heading alone, until the person opens it.
        val paged = view("today-paged.json")
        assertEquals(listOf("tiles", "head:earlier", "card:close-day:Close the day"), keys(ListModel.items(paged)))
        val open = ListModel.items(paged, opened = setOf("earlier"))
        assertEquals(200, open.count { it is ListItem.Row })
        assertEquals(ListItem.More("earlier", 50), open.filterIsInstance<ListItem.More>().single())
    }

    @Test
    fun aFoldedSectionClosesAndOpens() {
        val v = view("today-seeded.json")
        val closed = ListModel.items(v, closed = setOf("earlier"))
        assertFalse(closed.any { it.key == "row:late" })
        assertFalse((closed.first { it.key == "head:earlier" } as ListItem.Heading).open)
    }

    @Test
    fun theOverlayHidesUntilTheViewAgreesTheWebAppRefusesOrTenSecondsPass() {
        var now = 0L
        val o = Overlay { now }
        val v = view("today-seeded.json")
        o.hide(listOf("call"), "today", "i1")
        assertTrue(o.hides("call", "today"))
        assertFalse("only in the section it left", o.hides("call", "earlier"))
        assertFalse(ListModel.items(v) { id, s -> o.hides(id, s) }.any { it.key == "row:call" })

        // A view that still lists it (sent before the write): still hidden.
        now = 500
        o.viewed(v)
        assertTrue(o.hides("call", "today"))
        // The view without it: confirmed, the entry goes.
        val without = ShellListView.fromJson(JSONObject(v.toJson().toString()).also { j ->
            val rows = j.getJSONArray("sections").getJSONObject(1).getJSONArray("rows")
            rows.remove(0)
        })
        o.viewed(without)
        assertEquals(0, o.size)

        // Refused: the row comes back.
        o.hide(listOf("plain"), "today", "i2")
        o.failed("i2")
        assertFalse(o.hides("plain", "today"))

        // Never confirmed: back after ten seconds.
        o.hide(listOf("plain"), "today", "i3")
        now += Overlay.RESTORE_MS - 1
        assertTrue(o.hides("plain", "today"))
        now += 1
        assertFalse(o.hides("plain", "today"))
        assertTrue(o.expire())
        assertEquals(0, o.size)
    }

    @Test
    fun upcomingDrawsItsWeekThenEachDayWithItsEvents() {
        val v = view("list-upcoming.json")
        val items = ListModel.items(v)
        assertEquals(listOf("strip", "head:2026-10-23", "events:2026-10-23", "row:call", "row:plain", "head:2026-10-25", "row:late"), keys(items))
        val strip = items.filterIsInstance<ListItem.Strip>().single()
        assertEquals(listOf(2L, 0L, 1L, 0L, 0L, 0L, 0L), strip.days.map { it.count })
        assertTrue(strip.days.all { it.a11y.isNotEmpty() })
    }

    @Test
    fun aProjectDrawsItsNoteItsSectionsAndItsCompletedFolded() {
        val v = view("list-project.json")
        assertEquals("#64748b", v.hue)
        assertEquals(listOf("card:note:Moving checklist", "head:section:", "row:call", "row:late", "head:section:s-later", "head:completed"), keys(ListModel.items(v)))
    }

    /** A project's notes (project-notes-native D1): plain end cards after its tasks, each opening its route. */
    @Test
    fun aProjectsNotesComeAfterItsTasks() {
        val v = view("list-project-notes.json")
        assertEquals(listOf("head:section:", "row:plain", "card:project-note:Questions for the movers", "card:project-note:Paint ideas", "card:project-notes-all:Show all (7)"), keys(ListModel.items(v)))
        assertEquals(listOf("/notes/n-movers", "/notes/n-paint", "/notes?project=home"), v.cards.map { it.route })
    }

    @Test
    fun aProjectHasItsDotItsSectionsAddsItsLayoutsAndItsFolds() {
        val v = view("list-project.json")
        val want = fixture("list-project.json").getJSONObject("expect")
        assertEquals(want.getString("mark"), v.mark)
        assertEquals("50% done", v.subtitle)
        assertEquals(listOf("select", "display", "layout:board", "layout:timeline", "layout:calendar", "more"), v.menu.map { it.id })
        assertEquals("layout", v.menu[v.menu.size - 2].task.action)
        // More options opens the web project's menu; an editable section has its own (native-list-menus).
        assertEquals("menu", v.menu.last().task.action)
        assertEquals("section-menu", v.sections.first { it.id == "section:s-later" }.menu?.task?.action)
        assertEquals(listOf("Add a task to No section", "Add a task to Later", null), v.sections.map { it.add })
        // The parent carries its fold; its subtask none.
        val rows = ListModel.items(v).filterIsInstance<ListItem.Row>()
        assertEquals(listOf(true, null), rows.map { it.open })
    }

    @Test
    fun aDetailedRowCarriesItsNotesAndEveryFact() {
        val v = view("list-detailed.json")
        val want = fixture("list-detailed.json").getJSONObject("expect").getJSONArray("detailed")
        val rows = ListModel.items(v).filterIsInstance<ListItem.Row>().map { rowModel(it.row) }.filter { it.detailed }
        assertEquals(want.length(), rows.size)
        rows.forEachIndexed { i, r ->
            val w = want.getJSONObject(i)
            assertEquals(w.getString("id"), r.id)
            assertEquals(if (w.isNull("notes")) null else w.getString("notes"), r.notes)
            assertEquals(w.getInt("facts"), RowLook.factLines(r).sumOf { it.size })
        }
    }

    @Test
    fun showFullTaskTitlesLetsTheTitleWrap() {
        val want = fixture("list-detailed.json").getJSONObject("expect").getJSONArray("fullTitle")
        val rows = ListModel.items(view("list-detailed.json")).filterIsInstance<ListItem.Row>().map { rowModel(it.row) }
        assertEquals((0 until want.length()).map { want.getString(it) }, rows.filter { it.fullTitle }.map { it.id })
        assertEquals(false, ListModel.items(view("list-inbox.json")).filterIsInstance<ListItem.Row>().any { rowModel(it.row).fullTitle })
    }

    @Test
    fun theInboxOffersProcess() {
        val v = view("list-inbox.json")
        assertEquals("Process", v.primary?.label)
        assertEquals("/triage", v.primary?.route)
        assertEquals(listOf(false), ListModel.items(v).filterIsInstance<ListItem.Row>().map { it.open })
    }

    @Test
    fun aParentFoldsAtOnceAndTheFoldGoesToTheWebApp() {
        val sent = ArrayList<JSONObject>()
        val ch = SurfaceChannel().apply { connect { sent += JSONObject(it) } }
        val s = ListSurface("/project/home")
        s.attach(ch)
        s.start()
        s.received(JSONObject(fixture("list-project.json").getString("data")))
        val parent = s.view!!.sections[0].rows[0]
        s.foldRow(parent)
        // Its subtask leaves at once, and the chevron turns.
        val rows = ListModel.items(s.view!!, rowFolds = s.rowFolds).filterIsInstance<ListItem.Row>()
        assertEquals(listOf("call"), rows.map { it.row.id })
        assertEquals(false, rows.single().open)
        val fold = sent.last().getJSONObject("args")
        assertEquals("fold-row", fold.getString("action"))
        assertEquals("call", fold.getJSONArray("ids").getString(0))
        assertFalse(fold.getBoolean("open"))
        // A view sent before the write keeps the stand-in; one that agrees drops it.
        s.received(JSONObject(fixture("list-project.json").getString("data")))
        assertEquals(mapOf("call" to false), s.rowFolds)
        val agreed = JSONObject(fixture("list-project.json").getString("data")).also { j ->
            val rows = j.getJSONArray("sections").getJSONObject(0).getJSONArray("rows")
            rows.getJSONObject(0).getJSONObject("fold").put("open", false)
            rows.remove(1)
        }
        s.received(agreed)
        assertEquals(emptyMap<String, Boolean>(), s.rowFolds)
    }

    /** A project whose sections take each other's rows (native-list-move). */
    private fun across(): JSONObject = JSONObject(fixture("list-project.json").getString("data")).also { j ->
        val sections = j.getJSONArray("sections")
        for (i in 0 until sections.length()) sections.getJSONObject(i).takeIf { it.getString("id").startsWith("section:") }?.apply { put("reorderable", true); put("across", true) }
    }

    @Test
    fun aRowMovesAcrossSectionsAndLandsUnderTheHeadingAboveIt() {
        val items = ListModel.items(ShellListView.fromJson(across()))
        val across = setOf("section:", "section:s-later")
        val call = items.indexOfFirst { it.key == "row:call" }
        // Two places down, past its subtask and under Later's heading: alone in Later.
        assertEquals("section:s-later" to listOf("call"), ListModel.landed(items, call, 2, across))
        // One place down: below its subtask in its own section.
        assertEquals("section:" to listOf("late", "call"), ListModel.landed(items, call, 1, across))
        // Above its section's heading: nowhere; a section that does not say `across`: the plain reorder.
        assertEquals(null, ListModel.landed(items, call, -1, across))
        assertEquals(null, ListModel.landed(items, call, 2, emptySet()))
    }

    @Test
    fun aRowDraggedToTheTopOfARunWithNoHeadingLandsFirst() {
        // Today: its first part has no heading, and the Overdue card above is not part of the run (#4116).
        val j = across()
        val sections = j.getJSONArray("sections")
        for (i in 0 until sections.length()) sections.getJSONObject(i).takeIf { it.getString("id") == "section:" }?.remove("title")
        val items = ListModel.items(ShellListView.fromJson(j))
        val across = setOf("section:", "section:s-later")
        val call = items.indexOfFirst { it.key == "row:call" }
        val late = items.indexOfFirst { it.key == "row:late" }
        assertEquals("section:" to listOf("late", "call"), ListModel.landed(items, call, late - call, across))
        // The second row dragged to the very top: first, not back where it was.
        assertEquals("section:" to listOf("late", "call"), ListModel.landed(items, late, call - late, across))
        assertEquals("section:" to listOf("late", "call"), ListModel.dropped(items, late, ListModel.Aim.Line(call), across))
    }

    @Test
    fun theLineFollowsTheItemUnderTheFingerAndAHeadingTakesTheRow() {
        val items = ListModel.items(ShellListView.fromJson(across()))
        val across = setOf("section:", "section:s-later")
        val call = items.indexOfFirst { it.key == "row:call" }
        val late = items.indexOfFirst { it.key == "row:late" }
        val later = items.indexOfFirst { it.key == "head:section:s-later" }
        // Over its own place: it stays.
        assertEquals(null, ListModel.aim(items, call, call, lower = false, across))
        assertEquals(null, ListModel.aim(items, call, call, lower = true, across))
        // The lower half of the row below: the line under it, the row second in its section.
        val under = ListModel.aim(items, call, late, lower = true, across)
        assertEquals(ListModel.Aim.Line(late + 1), under)
        assertEquals("section:" to listOf("late", "call"), ListModel.dropped(items, call, under!!, across))
        // Later's folded heading takes it, last there (its rows are folded away).
        val into = ListModel.aim(items, call, later, lower = true, across)
        assertEquals(ListModel.Aim.Into("section:s-later"), into)
        assertEquals("section:s-later" to listOf("call"), ListModel.dropped(items, call, into!!, across))
        // A section that is not `across`: its own rows only, past them the line stays under its last.
        assertEquals(ListModel.Aim.Line(late + 1), ListModel.aim(items, call, later, lower = false, emptySet()))
        assertEquals("section:" to listOf("late", "call"), ListModel.dropped(items, call, ListModel.Aim.Line(late + 1), emptySet()))
        // Upwards: the line above the first row.
        assertEquals("section:" to listOf("late", "call"), ListModel.dropped(items, late, ListModel.Aim.Line(call), emptySet()))
    }

    /** A project whose sections take ticked rows together while it selects (native-list-select). */
    private fun selectable(): JSONObject = across().also { j ->
        val sections = j.getJSONArray("sections")
        for (i in 0 until sections.length()) sections.getJSONObject(i).takeIf { it.getString("id").startsWith("section:") }?.put("together", true)
        val none = { action: String -> JSONObject().put("action", action).put("ids", org.json.JSONArray()) }
        j.put("select", JSONObject().put("title", "{count} selected").put("done", "Done").put("actions", org.json.JSONArray()
            .put(JSONObject().put("id", "complete").put("label", "Complete").put("task", none("complete")))
            .put(JSONObject().put("id", "delete").put("label", "Move to Trash").put("destructive", true).put("task", none("delete")))))
    }

    @Test
    fun tickedRowsDraggedTogetherGatherWhereTheDraggedRowLanded() {
        val items = ListModel.items(ShellListView.fromJson(selectable()))
        val across = setOf("section:", "section:s-later")
        val call = items.indexOfFirst { it.key == "row:call" }
        val late = items.indexOfFirst { it.key == "row:late" }
        val later = items.indexOfFirst { it.key == "head:section:s-later" }
        // "call" dropped on Later's heading carries "late": both there, in the list's order.
        assertEquals(
            app.opentodo.surfaces.list.Gathered("section:s-later", listOf("call", "late"), null, null),
            ListModel.gathered(items, call, ListModel.Aim.Into("section:s-later"), listOf("call", "late"), across),
        )
        // A row that is not ticked carries nothing.
        assertEquals(null, ListModel.gathered(items, late, ListModel.Aim.Into("section:s-later"), listOf("call"), across))
        // "late" ticked alone, dropped above "call": before it, with "call" below.
        val up = ListModel.gathered(items, late, ListModel.Aim.Line(call), listOf("late"), across)
        assertEquals(listOf("late", "call"), up?.ids)
        assertEquals("call", up?.below)
        assertEquals(null, up?.above)
        assertTrue(later > late)
    }

    @Test
    fun theListSelectsOnTheNativeScreenAndItsBarActsOnTheTickedRows() {
        val sent = ArrayList<JSONObject>()
        val ch = SurfaceChannel().apply { connect { sent += JSONObject(it) } }
        val s = ListSurface("/project/home")
        s.attach(ch)
        s.start()
        s.received(selectable())
        // The menu's Select starts the selection here, and sends nothing.
        val before = sent.size
        s.act(s.view!!.menu.first { it.id == "select" })
        assertTrue(s.selecting)
        assertEquals(before, sent.size)
        s.tick("late")
        s.tick("call")
        assertEquals("2 selected", s.selectTitle)
        val items = ListModel.items(s.view!!)
        assertEquals(listOf("call", "late"), s.tickedIds(items))
        // Dragged together under Later: they show there, and one reorder names them all.
        s.gather(app.opentodo.surfaces.list.Gathered("section:s-later", listOf("call", "late"), null, null), s.tickedIds(items))
        assertEquals(mapOf("section:s-later" to listOf("call", "late")), s.order)
        var args = sent.last().getJSONObject("args")
        assertEquals("reorder", args.getString("action"))
        assertEquals(listOf("call", "late"), (0 until args.getJSONArray("ids").length()).map { args.getJSONArray("ids").getString(it) })
        assertEquals("section:s-later", args.getString("section"))
        assertEquals("/project/home", args.getString("route"))
        // Complete: every ticked row, and the selection ends.
        s.actOnTicked(s.view!!.select!!.actions.first(), items)
        args = sent.last().getJSONObject("args")
        assertEquals("complete", args.getString("action"))
        assertEquals(2, args.getJSONArray("ids").length())
        assertFalse(s.selecting)
        // Back ends a selection.
        s.act(s.view!!.menu.first { it.id == "select" })
        assertTrue(s.closeMenu())
        assertFalse(s.selecting)
        // A web app without the selection: Select sends its intent, as before, and a view without it ends one.
        s.received(across())
        s.act(s.view!!.menu.first { it.id == "select" })
        assertFalse(s.selecting)
        assertEquals("select", sent.last().getJSONObject("args").getString("sheet"))
    }

    @Test
    fun aRowDroppedInAnotherSectionShowsThereAndTheDropNamesIt() {
        val sent = ArrayList<JSONObject>()
        val ch = SurfaceChannel().apply { connect { sent += JSONObject(it) } }
        val s = ListSurface("/project/home")
        s.attach(ch)
        s.start()
        s.received(across())
        s.reorder("section:s-later", listOf("call"), "call", across = true)
        assertEquals(mapOf("section:s-later" to listOf("call")), s.order)
        val shown = ListModel.items(s.view!!, opened = setOf("section:s-later"), order = s.order).filterIsInstance<ListItem.Row>()
        assertEquals("call", shown.first { it.section == "section:s-later" }.row.id)
        assertFalse(shown.any { it.section == "section:" && it.row.id == "call" })
        val args = sent.last().getJSONObject("args")
        assertEquals("reorder", args.getString("action"))
        assertEquals("section:s-later", args.getString("section"))
        assertFalse(args.has("before"))
        assertFalse(args.has("after"))
    }

    @Test
    fun aBoardIsNotDrawn() {
        val s = ListSurface("/project/home")
        s.received(fixture("list-board.json").let { JSONObject(it.getString("data")) })
        assertFalse(s.drawable)
        s.received(fixture("list-project.json").let { JSONObject(it.getString("data")) })
        assertTrue(s.drawable)
    }

    @Test
    fun aListFollowsItsRouteAndAFoldIsAnIntentShownAtOnce() {
        val sent = ArrayList<JSONObject>()
        val ch = SurfaceChannel().apply { connect { sent += JSONObject(it) } }
        val s = ListSurface("/project/home")
        s.attach(ch)
        s.start()
        val sub = sent.single()
        assertEquals("list", sub.getString("name"))
        assertEquals("/project/home", sub.getJSONObject("args").getString("route"))
        s.received(JSONObject(fixture("list-project.json").getString("data")))

        // Opening the folded section: drawn open at once, and the fold goes to the web app.
        s.toggle("section:s-later", folded = true, open = false)
        assertTrue(ListModel.items(s.view!!, s.opened, s.closed).any { it.key == "row:plain" })
        val fold = sent.last().getJSONObject("args")
        assertEquals("fold", fold.getString("action"))
        assertEquals("section:s-later", fold.getString("section"))
        assertTrue(fold.getBoolean("open"))
        assertEquals("/project/home", fold.getString("route"))
        // A view that still folds it (sent before the write) keeps it open; one that agrees drops the stand-in.
        s.received(JSONObject(fixture("list-project.json").getString("data")))
        assertEquals(setOf("section:s-later"), s.opened)
        val agreed = JSONObject(fixture("list-project.json").getString("data")).also { it.getJSONArray("sections").getJSONObject(1).remove("folded") }
        s.received(agreed)
        assertEquals(emptySet<String>(), s.opened)
    }
}
