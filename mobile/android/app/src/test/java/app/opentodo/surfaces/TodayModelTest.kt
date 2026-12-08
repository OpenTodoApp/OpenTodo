package app.opentodo.surfaces

import app.opentodo.contract.ShellListView
import app.opentodo.surfaces.today.Overlay
import app.opentodo.surfaces.today.TodayItem
import app.opentodo.surfaces.today.TodayModel
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The native Today's items and its optimistic overlay (native-today-android 2.1, 2.3), over the
 * `today` fixtures the web app writes (mobile/contract/fixtures/today-*.json).
 */
class TodayModelTest {
    private fun fixture(name: String) = JSONObject(javaClass.classLoader!!.getResource("fixtures/$name")!!.readText())
    private fun view(name: String) = ShellListView.parse(fixture(name).getString("data"))
    private fun keys(items: List<TodayItem>) = items.map { it.key }

    /** The JSON with its keys sorted, so two writings of the same value compare equal. */
    private fun canon(v: Any?): Any? = when (v) {
        is JSONObject -> v.keys().asSequence().sorted().joinToString(",", "{", "}") { "\"$it\":${canon(v.get(it))}" }
        is org.json.JSONArray -> (0 until v.length()).joinToString(",", "[", "]") { canon(v.get(it)).toString() }
        is String -> JSONObject.quote(v)
        else -> v.toString()
    }

    @Test
    fun everyFixtureReadsAndWritesBackUnchanged() {
        for (name in listOf("today-seeded.json", "today-empty.json", "today-locked.json", "today-paged.json")) {
            val f = fixture(name)
            val v = ShellListView.parse(f.getString("data"))
            assertEquals(name, canon(JSONObject(f.getString("data"))), canon(v.toJson()))
            val want = f.getJSONObject("expect")
            assertEquals(name, want.getBoolean("locked"), v.locked)
            val sections = want.getJSONArray("sections")
            assertEquals(name, sections.length(), v.sections.size)
            for (i in 0 until sections.length()) {
                assertEquals(name, sections.getJSONObject(i).getInt("rows"), v.sections[i].rows.size)
                assertEquals(name, sections.getJSONObject(i).getLong("more"), v.sections[i].more ?: 0L)
            }
        }
    }

    @Test
    fun theSeededDayInThePhonesOrder() {
        val v = view("today-seeded.json")
        val items = TodayModel.items(v)
        assertEquals(
            listOf("card:briefing:${v.cards[0].title}", "tiles", "head:earlier", "row:late", "row:call", "row:plain", "card:close-day:${v.cards.last().title}"),
            keys(items),
        )
        val late = items.filterIsInstance<TodayItem.Row>().first()
        assertFalse("Earlier is not reordered", late.reorderable)
        assertTrue(items.filterIsInstance<TodayItem.Row>().last().reorderable)
        // Each group's rows share one card: the first and the last round its corners.
        val today = items.filterIsInstance<TodayItem.Row>().filter { it.section != "earlier" }
        assertEquals(listOf(true to false, false to true), today.map { it.first to it.last })
        assertTrue(late.first && late.last)
    }

    @Test
    fun emptyLockedAndPaged() {
        assertEquals(listOf("empty", "card:close-day:Close the day"), keys(TodayModel.items(view("today-empty.json"))))
        assertEquals(emptyList<String>(), keys(TodayModel.items(view("today-locked.json"))))
        // A long Earlier arrives folded: its heading alone, until the person opens it.
        val paged = view("today-paged.json")
        assertEquals(listOf("tiles", "head:earlier", "card:close-day:Close the day"), keys(TodayModel.items(paged)))
        val open = TodayModel.items(paged, opened = setOf("earlier"))
        assertEquals(200, open.count { it is TodayItem.Row })
        assertEquals(TodayItem.More("earlier", 50), open.filterIsInstance<TodayItem.More>().single())
    }

    @Test
    fun aFoldedSectionClosesAndOpens() {
        val v = view("today-seeded.json")
        val closed = TodayModel.items(v, closed = setOf("earlier"))
        assertFalse(closed.any { it.key == "row:late" })
        assertFalse((closed.first { it.key == "head:earlier" } as TodayItem.Heading).open)
    }

    @Test
    fun theOverlayHidesUntilTheViewAgreesTheWebAppRefusesOrTenSecondsPass() {
        var now = 0L
        val o = Overlay { now }
        val v = view("today-seeded.json")
        o.hide(listOf("call"), "today", "i1")
        assertTrue(o.hides("call", "today"))
        assertFalse("only in the section it left", o.hides("call", "earlier"))
        assertFalse(TodayModel.items(v) { id, s -> o.hides(id, s) }.any { it.key == "row:call" })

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
}
