package app.opentodo

import java.time.LocalDate
import java.time.LocalDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** android-next-task-widget: which task the widget shows, its Tomorrow, and when it changes. */
class NextTaskWidgetTest {
    private fun row(id: String, time: String? = null, overdue: Boolean = false, extra: String = "") =
        """{"id":"$id","title":"Task $id","priority":4,"overdue":$overdue${time?.let { ",\"time\":\"$it\"" } ?: ""}$extra}"""

    private fun publication(vararg rows: String, actions: String = """["complete","tomorrow"]""", upcoming: String = "") =
        """{"updatedAt":1,"locked":false,"count":${rows.size},"overdue":0,"today":"2026-12-31","tasks":[${rows.joinToString(",")}],"actions":$actions$upcoming}"""

    private val eleven = LocalDateTime.of(2026, 12, 31, 11, 0)

    /** The requirement's scenario "A timed task comes next". */
    @Test fun theFirstTimeStillToCome() {
        val m = WidgetModel.parse(publication(row("a", "09:00"), row("b", "15:00"), row("c")))!!
        assertEquals("b", m.next(emptySet(), 11 * 60)?.id)
        // A time exactly now still counts as to come.
        assertEquals("b", m.next(emptySet(), 15 * 60)?.id)
    }

    @Test fun withoutATimeAheadTheFirstOfTheList() {
        val m = WidgetModel.parse(publication(row("old", overdue = true), row("a", "09:00"), row("c")))!!
        assertEquals("old", m.next(emptySet(), 20 * 60)?.id)
        // A ticked or moved row is not shown.
        assertEquals("a", m.next(setOf("old"), 20 * 60)?.id)
    }

    @Test fun nothingWhileLocked() {
        val m = WidgetModel.parse("""{"updatedAt":1,"locked":true,"count":2,"overdue":0,"tasks":[],"actions":["complete","tomorrow"]}""")!!
        assertNull(m.next(emptySet(), 0))
        assertFalse(m.canTomorrow)
        assertTrue(NextTaskWidget.face(m, emptySet(), eleven) is NextTaskWidget.Face.Message)
    }

    @Test fun tomorrowNeedsTheWebAppsWord() {
        assertTrue(WidgetModel.parse(publication(row("a")))!!.canTomorrow)
        val older = WidgetModel.parse(publication(row("a"), actions = """["complete"]"""))!!
        assertFalse(older.canTomorrow)
        val face = NextTaskWidget.face(older, emptySet(), eleven) as NextTaskWidget.Face.Task
        assertTrue(face.canComplete)
        assertFalse(face.canTomorrow)
    }

    @Test fun theProjectsColour() {
        val m = WidgetModel.parse(publication(row("a", extra = ",\"project\":\"Casa\",\"projectColor\":\"#E8925B\""), row("b", extra = ",\"projectColor\":\"red\"")))!!
        assertEquals("#E8925B", m.rows[0].projectColor)
        assertNull(m.rows[1].projectColor)
        assertEquals(0xE8925B, NextTaskWidget.colour("#E8925B"))
        assertNull(NextTaskWidget.colour("#E8925"))
        assertNull(NextTaskWidget.colour(null))
    }

    /** The requirement's scenario "Nothing left today". */
    @Test fun nothingLeftNamesTheNextDayWithTasks() {
        val upcoming = ""","upcoming":{"count":4,"tasks":[{"id":"t","title":"x","priority":4,"date":"2026-12-31"},{"id":"f1","title":"x","priority":4,"date":"2027-01-02"},{"id":"f2","title":"x","priority":4,"date":"2027-01-02"},{"id":"s","title":"x","priority":4,"date":"2027-01-03"}]}"""
        val m = WidgetModel.parse(publication(row("a"), upcoming = upcoming))!!
        val face = NextTaskWidget.face(m, setOf("a"), eleven)
        assertEquals(NextTaskWidget.Face.Empty("2027-01-02" to 2), face)
        assertEquals("2027-01-02" to 2, m.nextDay(emptySet(), LocalDate.of(2026, 12, 31)))
        // Without an Upcoming publication there is no next day to name.
        assertEquals(NextTaskWidget.Face.Empty(null), NextTaskWidget.face(WidgetModel.parse(publication())!!, emptySet(), eleven))
    }

    @Test fun nothingPublished() {
        assertEquals(NextTaskWidget.Face.Message(R.string.widget_open_app), NextTaskWidget.face(null, emptySet(), eleven))
    }

    /** The requirement's scenario "Tomorrow from the widget": the move goes to the web app beside the ticks. */
    @Test fun tomorrowBesideTheTicks() {
        assertEquals("/?complete=a&tomorrow=b", WidgetStore.completePath(listOf("a", WidgetStore.TOMORROW_PREFIX + "b")))
        assertEquals("/?tomorrow=t%2F1+%C3%BC", WidgetStore.completePath(listOf("tomorrow:t/1 ü")))
        assertEquals(WidgetAction.Tomorrow("b"), WidgetAction.route(WidgetAction.KIND_TOMORROW, "b"))
        assertNull(WidgetAction.route(WidgetAction.KIND_TOMORROW, ""))
    }

    @Test fun changesJustAfterTheShownTasksTime() {
        val m = WidgetModel.parse(publication(row("a", "09:00"), row("b", "15:00"), row("c")))!!
        assertEquals(15 * 60 + 1, NextTaskWidget.changeAt(NextTaskWidget.face(m, emptySet(), eleven), 11 * 60))
        // Past every time: nothing to wait for.
        val late = LocalDateTime.of(2026, 12, 31, 16, 0)
        assertNull(NextTaskWidget.changeAt(NextTaskWidget.face(m, emptySet(), late), 16 * 60))
    }

    @Test fun minutesOfATime() {
        assertEquals(9 * 60 + 5, WidgetModel.minutes("09:05"))
        assertEquals(9 * 60 + 5, WidgetModel.minutes("9:05"))
        assertNull(WidgetModel.minutes("24:00"))
        assertNull(WidgetModel.minutes("soon"))
        assertNull(WidgetModel.minutes(null))
    }
}
