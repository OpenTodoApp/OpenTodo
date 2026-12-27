package app.opentodo

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.YearMonth
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The Calendar widget's data and grid (android-upcoming-calendar-widgets D1, D4). */
class CalendarModelTest {
    private fun publication(calendar: String, locked: Boolean = false) =
        """{"updatedAt":5,"locked":$locked,"count":0,"overdue":0,"tasks":[],"calendar":$calendar}"""

    @Test fun nothingPublished() {
        assertNull(CalendarModel.parse(null))
        assertNull(CalendarModel.parse("not json"))
        // A web app that publishes no calendar: the widget asks to open the app.
        assertNull(CalendarModel.parse("""{"updatedAt":1,"locked":false,"count":0,"overdue":0,"tasks":[]}"""))
    }

    @Test fun daysAndHowToOpenThem() {
        val m = CalendarModel.parse(publication("""{"weekStart":0,"dayView":false,"days":{"2026-11-03":2,"2026-11-18":1}}"""))!!
        assertEquals(CalendarModel(5, false, 0, false, mapOf("2026-11-03" to 2, "2026-11-18" to 1)), m)
        assertEquals(2, m.count(LocalDate.parse("2026-11-03")))
        assertEquals(0, m.count(LocalDate.parse("2026-11-04")))
        assertEquals("/upcoming", m.dayPath(LocalDate.parse("2026-11-18")))
        val on = m.copy(dayView = true)
        assertEquals("/day/2026-11-18", on.dayPath(LocalDate.parse("2026-11-18")))
        assertEquals("/month/2026-11-01", on.monthPath(YearMonth.of(2026, 11)))
    }

    @Test fun badDaysAreDroppedAndLockedHasNone() {
        val m = CalendarModel.parse(publication("""{"weekStart":9,"days":{"soon":3,"2026-11-03":0,"2026-11-04":-1,"2026-11-05":1}}"""))!!
        assertNull(m.weekStart)
        assertTrue(m.dayView)
        assertEquals(mapOf("2026-11-05" to 1), m.days)
        val locked = CalendarModel.parse(publication("""{"weekStart":1,"dayView":true,"days":{"2026-11-05":1}}""", locked = true))!!
        assertTrue(locked.days.isEmpty())
        assertTrue(locked.locked)
    }

    /** Six weeks from the first day of the week, as the app's Month (month.ts monthGrid). */
    @Test fun sixWeeksFromTheFirstDayOfTheWeek() {
        // November 2026 starts on a Sunday.
        val monday = CalendarModel.grid(YearMonth.of(2026, 11), 1)
        assertEquals(6, monday.size)
        assertTrue(monday.all { it.size == 7 })
        assertEquals(LocalDate.parse("2026-10-26"), monday[0][0])
        assertTrue(monday.all { it[0].dayOfWeek == DayOfWeek.MONDAY })
        assertEquals(LocalDate.parse("2026-12-06"), monday[5][6])
        val sunday = CalendarModel.grid(YearMonth.of(2026, 11), 0)
        assertEquals(LocalDate.parse("2026-11-01"), sunday[0][0])
        val saturday = CalendarModel.grid(YearMonth.of(2026, 11), 6)
        assertEquals(LocalDate.parse("2026-10-31"), saturday[0][0])
    }

    @Test fun weekStartAndMonths() {
        assertEquals(0, CalendarModel.localeWeekStart(Locale.US))
        assertEquals(1, CalendarModel.localeWeekStart(Locale.GERMANY))
        assertEquals(0, CalendarModel.clampOffset(-1))
        assertEquals(5, CalendarModel.clampOffset(9))
        assertEquals(listOf("M", "T", "W", "T", "F", "S", "S"), CalendarWidget.weekdayLetters(1, Locale.US))
        assertEquals("S", CalendarWidget.weekdayLetters(0, Locale.US)[0])
    }

    /** calendar-widget-titles D1, D3: titles per day, completed ones only when shown, and "+N". */
    @Test fun titlesOfADayAndHowManyMore() {
        val json = """{"updatedAt":1,"locked":false,"count":0,"overdue":0,"tasks":[],"calendar":{"weekStart":1,"dayView":true,
            "days":{"2026-12-24":4},
            "items":{"2026-12-24":[{"id":"a","title":"Cenone","color":"#2A6CB0"},{"id":"b","title":"Regali"},{"id":"c","title":"Vino","done":true}],
                     "bad":[{"id":"x","title":"y"}],"2026-12-25":[{"id":"","title":"no id"},{"id":"d","title":"Pranzo","color":"red"}]},
            "done":{"2026-12-24":2}}}"""
        val m = CalendarModel.parse(json)!!
        val eve = LocalDate.of(2026, 12, 24)
        assertEquals(listOf("Cenone", "Regali"), m.cell(eve, 2, false).first.map { it.title })
        assertEquals(2, m.cell(eve, 2, false).second)
        assertEquals(0x2A6CB0, m.items.getValue("2026-12-24")[0].color)
        // With the completed ones: the open tasks and the done ones count, the done one is listed after.
        val (shown, more) = m.cell(eve, 3, true)
        assertEquals(listOf("a", "b", "c"), shown.map { it.id })
        assertTrue(shown[2].done)
        assertEquals(3, more)
        // A bad date, an empty id and an unreadable colour are dropped, nothing else.
        assertEquals(setOf("2026-12-24", "2026-12-25"), m.items.keys)
        assertNull(m.items.getValue("2026-12-25").single().color)
        // Locked: no titles.
        assertTrue(CalendarModel.parse(json.replace("\"locked\":false", "\"locked\":true"))!!.items.isEmpty())
    }

    /** calendar-widget-titles D3: none on the smallest widget (dots), more as it grows, three at most. */
    @Test fun titlesPerCellFollowTheHeight() {
        assertEquals(0, CalendarModel.titlesPerCell(260))
        assertEquals(1, CalendarModel.titlesPerCell(300))
        assertEquals(2, CalendarModel.titlesPerCell(380))
        assertEquals(3, CalendarModel.titlesPerCell(520))
        assertEquals(3, CalendarModel.titlesPerCell(900))
    }
}
