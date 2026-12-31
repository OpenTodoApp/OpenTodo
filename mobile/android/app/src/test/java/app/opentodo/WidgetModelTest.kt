package app.opentodo

import java.time.LocalDate
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetModelTest {
    private fun row(id: String, overdue: Boolean = false) = """{"id":"$id","title":"Task $id","priority":4,"overdue":$overdue}"""
    private fun publication(vararg rows: String, count: Int = rows.size, actions: String = """["complete"]""") =
        """{"updatedAt":1,"locked":false,"count":$count,"overdue":0,"tasks":[${rows.joinToString(",")}],"actions":$actions}"""

    @Test fun nothingPublished() {
        assertNull(WidgetModel.parse(null))
        assertNull(WidgetModel.parse(""))
        assertNull(WidgetModel.parse("not json"))
    }

    @Test fun everyPublishedRowWithItsDetails() {
        val tasks = (1..20).joinToString(",") { """{"id":"t$it","title":"Task $it","priority":${if (it == 1) 1 else 4},"overdue":${it == 1}${if (it == 1) ",\"date\":\"2026-10-20\",\"project\":\"Home\"" else ""}${if (it == 2) ",\"time\":\"09:30\"" else ""}}""" }
        val m = WidgetModel.parse("""{"updatedAt":1800000000000,"locked":false,"count":22,"overdue":1,"tasks":[$tasks],"actions":["complete"]}""")!!
        assertEquals(1800000000000L, m.updatedAt)
        assertEquals(22, m.count)
        assertEquals(20, m.rows.size)
        assertTrue(m.canComplete)
        assertEquals(WidgetModel.Row("t1", "Task 1", null, "2026-10-20", "Home", 1, true), m.rows[0])
        assertEquals("09:30", m.rows[1].time)
        assertEquals(2, m.more)
    }

    @Test fun atMostFiftyRows() {
        val m = WidgetModel.parse(publication(*(1..60).map { row("t$it") }.toTypedArray()))!!
        assertEquals(WidgetModel.MAX_ROWS, m.rows.size)
        assertEquals(10, m.more)
        assertEquals(WidgetModel.Item.More(10), m.items(emptySet()).last())
    }

    @Test fun lockedShowsCountsOnly() {
        val m = WidgetModel.parse("""{"updatedAt":1,"locked":true,"count":3,"overdue":2,"tasks":[{"id":"t","title":"secret","priority":1,"overdue":true}],"actions":["complete"]}""")!!
        assertTrue(m.locked)
        assertTrue(m.rows.isEmpty())
        assertFalse(m.canComplete)
        assertEquals(3, m.count)
        assertEquals(2, m.overdue)
        // The empty view says it: no line, not even "+ 3 more".
        assertTrue(m.items(emptySet()).isEmpty())
    }

    @Test fun badFieldsAreTamed() {
        val m = WidgetModel.parse("""{"updatedAt":1,"locked":false,"count":1,"overdue":0,"tasks":[{"id":"t","priority":9,"time":"soon","date":"yesterday","project":""},{"title":"no id"}]}""")!!
        assertEquals(listOf(WidgetModel.Row("t", null, null, null, null, 4, false)), m.rows)
        assertEquals(0, m.more)
    }

    /** android-widget-list D3: an older web app does not announce `complete`, so no circles. */
    @Test fun completingNeedsTheWebAppsWord() {
        assertFalse(WidgetModel.parse(publication(row("a"), actions = "[]"))!!.canComplete)
        assertFalse(WidgetModel.parse("""{"updatedAt":1,"locked":false,"count":1,"tasks":[${row("a")}]}""")!!.canComplete)
        assertTrue(WidgetModel.parse(publication(row("a")))!!.canComplete)
    }

    @Test fun headingsOnlyWhenBothGroupsHaveRows() {
        val both = WidgetModel.parse(publication(row("late", true), row("a"), row("b")))!!
        assertEquals(
            listOf("h:EARLIER", "late", "h:TODAY", "a", "b"),
            both.items(emptySet()).map { if (it is WidgetModel.Item.Heading) "h:${it.group}" else (it as WidgetModel.Item.Task).row.id },
        )
        val todayOnly = WidgetModel.parse(publication(row("a"), row("b")))!!
        assertTrue(todayOnly.items(emptySet()).none { it is WidgetModel.Item.Heading })
        // Ticking the only overdue task removes the headings too.
        assertTrue(both.items(setOf("late")).none { it is WidgetModel.Item.Heading })
    }

    @Test fun pendingCompletionsAreHiddenAndCounted() {
        val m = WidgetModel.parse(publication(row("a"), row("b"), row("c"), count = 3))!!
        assertEquals(listOf("a", "c"), m.visibleRows(setOf("b")).map { it.id })
        assertEquals(2, m.visibleCount(setOf("b")))
        // A pending id the publication does not list changes nothing.
        assertEquals(3, m.visibleCount(setOf("zzz")))
    }

    @Test fun pendingIsConfirmedByAPublicationOrExpires() {
        val now = 1_000_000_000L
        var pending = WidgetPending.add(emptyMap(), "a", now)
        pending = WidgetPending.add(pending, "b", now + 1)
        assertEquals(setOf("a", "b"), WidgetPending.active(pending, now + 2))
        // The web app's first publication of the run still lists both; the next one lacks "a".
        val before = WidgetModel.parse(publication(row("a"), row("b")))
        assertEquals(setOf("a", "b"), WidgetPending.prune(pending, before, now + 3).keys)
        val after = WidgetModel.parse(publication(row("b")))
        assertEquals(setOf("b"), WidgetPending.prune(pending, after, now + 4).keys)
        // A completion that never ran shows the task again after 30 minutes.
        assertTrue(WidgetPending.active(pending, now + WidgetPending.HIDE_MS + 1).isEmpty())
        assertTrue(WidgetPending.prune(pending, before, now + WidgetPending.HIDE_MS + 1).isEmpty())
        // Sign-out or lock (no rows) drops everything.
        assertTrue(WidgetPending.prune(pending, WidgetModel.parse("""{"updatedAt":1,"locked":true,"count":0,"tasks":[]}"""), now + 5).isEmpty())
    }

    @Test fun pendingRoundTripsAndToleratesJunk() {
        val pending = mapOf("a" to 5L, "t/1 ü" to 7L)
        assertEquals(pending, WidgetPending.parse(WidgetPending.toJson(pending)))
        assertTrue(WidgetPending.parse("not json").isEmpty())
        assertTrue(WidgetPending.parse(null).isEmpty())
        assertTrue(WidgetPending.parse("""{"a":"x","b":-1}""").isEmpty())
    }

    /** widget-rows-like-app D1: a row's deadline and subtasks, read leniently; an older web app publishes neither. */
    @Test fun rowDetailsAreReadWhenPublished() {
        val m = WidgetModel.parse(publication(
            """{"id":"a","priority":1,"deadline":"2026-10-25","subtasks":{"done":1,"total":3}}""",
            """{"id":"b","priority":4,"deadline":"soon","subtasks":{"done":4,"total":3}}""",
            """{"id":"c","priority":4,"subtasks":{"done":0,"total":0}}""",
            row("d"),
        ))!!
        assertEquals("2026-10-25", m.rows[0].deadline)
        assertEquals(WidgetModel.Subtasks(1, 3), m.rows[0].subtasks)
        assertNull(m.rows[1].deadline)
        assertNull(m.rows[1].subtasks)
        assertNull(m.rows[2].subtasks)
        assertNull(m.rows[3].deadline)
        assertFalse(m.deadlineDates)
        assertTrue(WidgetModel.parse("""{"updatedAt":1,"locked":false,"count":0,"tasks":[],"deadlineDates":true}""")!!.deadlineDates)
    }

    /** widget-rows-like-app D2: the deadline as the app's row writes it, from the app's logical today. */
    @Test fun theDeadlineCountdown() {
        val today = LocalDate.parse("2026-10-22")
        assertEquals(3, TodayWidget.deadlineDays("2026-10-25", today))
        assertEquals(0, TodayWidget.deadlineDays("2026-10-22", today))
        assertEquals(-2, TodayWidget.deadlineDays("2026-10-20", today))
        assertNull(TodayWidget.deadlineDays("2026-02-30", today))
        fun words(days: Int) = TodayWidget.countdown(days, "Today", "%1\$dd", "%1\$dd over", Locale.US)
        assertEquals("3d", words(3))
        assertEquals("Today", words(0))
        assertEquals("2d over", words(-2))
        // Late on and after the day, and when the task is planned after its deadline.
        assertFalse(TodayWidget.deadlineLate(3, "2026-10-25", "2026-10-22"))
        assertTrue(TodayWidget.deadlineLate(0, "2026-10-22", null))
        assertTrue(TodayWidget.deadlineLate(3, "2026-10-25", "2026-10-26"))
    }

    /** widget-rows-like-app D3, D5: the circle of each priority, and a label that says every part in words. */
    @Test fun priorityCircleAndLabel() {
        assertEquals(R.drawable.widget_circle_p1, TodayWidget.circle(1))
        assertEquals(R.drawable.widget_circle_p3, TodayWidget.circle(3))
        assertEquals(R.drawable.widget_circle, TodayWidget.circle(4))
        assertEquals(R.drawable.widget_circle, TodayWidget.circle(0))
        assertEquals("Pay rent, Priority 1, Deadline Sun, Oct 25, 3d, 1 of 3 subtasks completed",
            TodayWidget.rowLabel(listOf("Pay rent", "Priority 1", null, "", "Deadline Sun, Oct 25, 3d", "1 of 3 subtasks completed", null)))
    }

    @Test fun overdueDateInThePhonesLanguage() {
        assertEquals("Oct 20", TodayWidget.shortDate("2026-10-20", "MMM d", Locale.US))
        assertEquals("20 Oct", TodayWidget.shortDate("2026-10-20", "d MMM", Locale.UK))
        assertEquals("nonsense", TodayWidget.shortDate("nonsense", "MMM d", Locale.US))
        assertEquals("2026-02-30", TodayWidget.shortDate("2026-02-30", "MMM d", Locale.US))
    }

    @Test fun theCompletionAddress() {
        assertEquals("/?complete=t1", WidgetStore.completePath(listOf("t1")))
        assertEquals("/?complete=t%2F1+%C3%BC", WidgetStore.completePath(listOf("t/1 ü")))
        // One run for every tick queued since the last.
        assertEquals("/?complete=a&complete=b", WidgetStore.completePath(listOf("a", "b")))
    }

    private fun upRow(id: String, date: String, extra: String = "") = """{"id":"$id","title":"Task $id","date":"$date","priority":4$extra}"""
    private fun withUpcoming(vararg rows: String, count: Int = rows.size, today: String = "", locked: Boolean = false) =
        """{"updatedAt":1,"locked":$locked,"count":0,"overdue":0,"tasks":[$today],"actions":["complete"],"upcoming":{"count":$count,"tasks":[${rows.joinToString(",")}]}}"""

    /** android-upcoming-calendar-widgets D3: a heading before each day's rows, then the tasks not published. */
    @Test fun upcomingByDay() {
        val m = WidgetModel.parse(withUpcoming(upRow("a", "2026-10-23", ""","time":"09:00","project":"Home""""), upRow("b", "2026-10-23"), upRow("c", "2026-10-26"), count = 5))!!
        assertEquals(WidgetModel.Row("a", "Task a", "09:00", "2026-10-23", "Home", 4, false), m.upcoming!!.rows[0])
        assertEquals(
            listOf("d:2026-10-23", "a", "b", "d:2026-10-26", "c", "more:2"),
            m.upcomingItems(emptySet()).map {
                when (it) {
                    is WidgetModel.Item.Day -> "d:${it.date}"
                    is WidgetModel.Item.Task -> it.row.id
                    is WidgetModel.Item.More -> "more:${it.count}"
                    is WidgetModel.Item.Heading -> "h"
                }
            },
        )
        assertEquals(5, m.upcomingCount(emptySet()))
        // The Today list is untouched by Upcoming.
        assertTrue(m.items(emptySet()).isEmpty())
    }

    @Test fun upcomingNeedsItsListAndTamesBadRows() {
        assertNull(WidgetModel.parse(publication(row("a")))!!.upcoming)
        val m = WidgetModel.parse(withUpcoming(upRow("a", "soon"), """{"date":"2026-10-23"}""", """{"id":"b","title":"Task b","date":"2026-10-24","time":"late","priority":0}""", count = 3))!!
        assertEquals(listOf(WidgetModel.Row("b", "Task b", null, "2026-10-24", null, 1, false)), m.upcoming!!.rows)
        assertEquals(3, m.upcoming?.count)
        assertEquals(2, m.upcoming?.more)
    }

    @Test fun upcomingLockedShowsTheCountOnly() {
        val m = WidgetModel.parse(withUpcoming(upRow("a", "2026-10-23"), count = 4, locked = true))!!
        assertTrue(m.upcoming!!.rows.isEmpty())
        assertEquals(4, m.upcoming?.count)
        assertTrue(m.upcomingItems(emptySet()).isEmpty())
    }

    /** A tick in Upcoming hides that occurrence; a tick in Today hides the task in both lists. */
    @Test fun upcomingTicksAreHiddenByOccurrence() {
        val m = WidgetModel.parse(withUpcoming(upRow("a", "2026-10-23"), upRow("b", "2026-10-23"), upRow("b", "2026-10-25"), count = 3))!!
        val ticked = setOf(WidgetPending.key("b", "2026-10-23"))
        assertEquals(listOf("a", "b@2026-10-25"), m.upcomingItems(ticked).filterIsInstance<WidgetModel.Item.Task>().map { WidgetPending.key(it.row.id, if (it.row.id == "b") it.row.date else null) })
        assertEquals(2, m.upcomingCount(ticked))
        assertEquals(1, m.upcomingCount(setOf("b")))
        assertTrue(m.lists("b", "2026-10-25"))
        assertFalse(m.lists("b", "2026-10-24"))
        assertFalse(m.lists("b", null))
    }

    /** A repeating task ticked under Thursday shows under its next date as soon as a publication lists it there. */
    @Test fun upcomingTickIsConfirmedPerOccurrence() {
        val now = 1_000_000_000L
        val pending = WidgetPending.add(emptyMap(), WidgetPending.key("water", "2026-10-22"), now)
        val before = WidgetModel.parse(withUpcoming(upRow("water", "2026-10-22")))
        assertEquals(pending.keys, WidgetPending.prune(pending, before, now + 1).keys)
        val moved = WidgetModel.parse(withUpcoming(upRow("water", "2026-10-24")))!!
        val left = WidgetPending.prune(pending, moved, now + 2)
        assertTrue(left.isEmpty())
        assertEquals(listOf("water"), moved.upcomingItems(left.keys).filterIsInstance<WidgetModel.Item.Task>().map { it.row.id })
        // A Today tick stays until Today no longer lists the task.
        val today = WidgetModel.parse(withUpcoming(today = row("t")))
        assertEquals(setOf("t"), WidgetPending.prune(mapOf("t" to now), today, now + 3).keys)
    }

    /** A tick in Upcoming hides the same task's Today row too (an overdue repeating task can be in both). */
    @Test fun anUpcomingTickHidesTheTodayRow() {
        val m = WidgetModel.parse(withUpcoming(upRow("a", "2026-10-23"), today = row("a")))!!
        val ticked = setOf(WidgetPending.key("a", "2026-10-23"))
        assertTrue(m.visibleRows(ticked).isEmpty())
        assertEquals(0, m.visibleCount(ticked))
        assertEquals(setOf("a", "t/1@x"), WidgetPending.ids(setOf("a@2026-10-23", "t/1@x")))
    }

    /** android-upcoming-calendar-widgets D6: a tick names its occurrence only where the web app reads it. */
    @Test fun aTickNamesItsOccurrence() {
        val json = """{"updatedAt":1,"locked":false,"count":1,"tasks":[{"id":"a","title":"A","due":"2026-10-22","priority":4}],"actions":["complete","complete-on"],
            "upcoming":{"count":1,"tasks":[{"id":"b","date":"2026-10-23","due":"2026-10-24","priority":4},{"id":"c","date":"2026-10-25","priority":4}]}}"""
        val m = WidgetModel.parse(json)!!
        assertTrue(m.canCompleteOn)
        assertEquals("a@2026-10-22", m.completion(m.row("a", null)!!))
        // A span listed under its first day names its due day; a deadline-only row has no due.
        assertEquals("b@2026-10-24", m.completion(m.row("b", "2026-10-23")!!))
        assertEquals("c", m.completion(m.row("c", "2026-10-25")!!))
        val older = WidgetModel.parse(json.replace(""","complete-on"""", ""))!!
        assertFalse(older.canCompleteOn)
        assertEquals("a", older.completion(older.row("a", null)!!))
    }

    /** android-upcoming-calendar-widgets D7: the app's logical day, live from its day start. */
    @Test fun theAppsLogicalToday() {
        val early = java.time.LocalDateTime.parse("2026-10-23T02:30")
        assertEquals(LocalDate.parse("2026-10-22"), WidgetModel.logicalToday(240, "2026-10-20", early))
        assertEquals(LocalDate.parse("2026-10-23"), WidgetModel.logicalToday(0, null, early))
        assertEquals(LocalDate.parse("2026-10-20"), WidgetModel.logicalToday(null, "2026-10-20", early))
        assertEquals(LocalDate.parse("2026-10-23"), WidgetModel.logicalToday(null, "junk", early))
        assertEquals(java.time.LocalDateTime.parse("2026-10-23T04:00"), CalendarWidget.nextDayStart(early, 240))
        assertEquals(java.time.LocalDateTime.parse("2026-10-24T00:00"), CalendarWidget.nextDayStart(early, 0))
    }

    @Test fun aRepublicationWithinTheMinuteIsNotRedrawn() {
        val a = publication(row("a")).replace("\"updatedAt\":1", "\"updatedAt\":1000")
        assertTrue(WidgetStore.sameWithinAMinute(a, a.replace("1000", "30000")))
        assertFalse(WidgetStore.sameWithinAMinute(a, a.replace("1000", "70000")))
        assertFalse(WidgetStore.sameWithinAMinute(a, publication(row("b")).replace("\"updatedAt\":1", "\"updatedAt\":1000")))
        assertFalse(WidgetStore.sameWithinAMinute(null, a))
    }

    @Test fun upcomingDayHeadings() {
        val today = LocalDate.parse("2026-10-22")
        assertEquals("Tomorrow", TodayWidget.dayHeading("2026-10-23", today, "Tomorrow", "EEE, MMM d", Locale.US))
        assertEquals("Sat, Oct 24", TodayWidget.dayHeading("2026-10-24", today, "Tomorrow", "EEE, MMM d", Locale.US))
        assertEquals("nonsense", TodayWidget.dayHeading("nonsense", today, "Tomorrow", "EEE, MMM d", Locale.US))
        // Start with Today (upcoming-widget-options D1): today's own heading.
        assertEquals("Today", TodayWidget.dayHeading("2026-10-22", today, "Tomorrow", "EEE, MMM d", Locale.US, todayText = "Today"))
        assertEquals("Thu, Oct 22", TodayWidget.dayHeading("2026-10-22", today, "Tomorrow", "EEE, MMM d", Locale.US))
    }

    /** upcoming-widget-options D2: a projected date is listed under its day, read-only and outside the count and "+ n more". */
    @Test fun projectedDatesAreOutsideTheCount() {
        val m = WidgetModel.parse(withUpcoming(
            upRow("a", "2026-10-23"),
            upRow("w", "2026-10-25", ""","due":"2026-10-25","projected":true"""),
            count = 3,
        ))!!
        val u = m.upcoming!!
        assertTrue(u.rows[1].projected)
        assertFalse(u.rows[0].projected)
        assertEquals(2, u.more)
        assertEquals(3, m.upcomingCount(emptySet()))
        // A tick is never queued for it: the row is read-only.
        assertEquals(3, m.upcomingCount(setOf(WidgetPending.key("w", "2026-10-25"))))
        assertEquals(listOf("day:2026-10-23", "a", "day:2026-10-25", "w", "more:2"), m.upcomingItems(emptySet()).map {
            when (it) {
                is WidgetModel.Item.Day -> "day:${it.date}"
                is WidgetModel.Item.Task -> it.row.id
                is WidgetModel.Item.More -> "more:${it.count}"
                else -> "?"
            }
        })
    }

    private fun withInbox(vararg rows: String, count: Int = rows.size, locked: Boolean = false, today: String = "") =
        """{"updatedAt":1,"locked":$locked,"count":0,"overdue":0,"tasks":[$today],"actions":["complete","complete-on"],"inbox":{"count":$count,"tasks":[${rows.joinToString(",")}]}}"""

    private fun inRow(id: String, title: String = "Task $id", priority: Int = 4) = """{"id":"$id","title":"$title","priority":$priority}"""

    /** inbox-widget D1: the Inbox in the published order, title and priority only, then the tasks not published. */
    @Test fun inboxInItsOrder() {
        val m = WidgetModel.parse(withInbox(inRow("b", priority = 2), """{"id":"a","title":"Task a","priority":4,"time":"09:00","project":"Home"}""", count = 4))!!
        assertEquals(listOf(WidgetModel.Row("b", "Task b", null, null, null, 2, false), WidgetModel.Row("a", "Task a", null, null, null, 4, false)), m.inbox!!.rows)
        assertEquals(
            listOf("b", "a", "more:2"),
            m.inboxItems(emptySet()).map {
                when (it) {
                    is WidgetModel.Item.Task -> it.row.id
                    is WidgetModel.Item.More -> "more:${it.count}"
                    else -> "?"
                }
            },
        )
        assertEquals(4, m.inboxCount(emptySet()))
        // The Today list is untouched by the Inbox.
        assertTrue(m.items(emptySet()).isEmpty())
    }

    @Test fun inboxNeedsItsListAndTamesBadRows() {
        val none = WidgetModel.parse(publication(row("a")))!!
        assertNull(none.inbox)
        assertTrue(none.inboxItems(emptySet()).isEmpty())
        assertEquals(0, none.inboxCount(emptySet()))
        val m = WidgetModel.parse(withInbox("""{"title":"No id"}""", """{"id":"c","priority":9}""", "7"))!!
        assertEquals(listOf(WidgetModel.Row("c", null, null, null, null, 4, false)), m.inbox!!.rows)
        assertEquals(2, m.inbox?.more)
    }

    @Test fun inboxLockedShowsTheCountOnly() {
        val m = WidgetModel.parse(withInbox(inRow("a"), count = 3, locked = true))!!
        assertTrue(m.inbox!!.rows.isEmpty())
        assertEquals(3, m.inbox?.count)
        assertTrue(m.inboxItems(emptySet()).isEmpty())
        assertFalse(m.canComplete)
    }

    /** An Inbox tick hides the row and lowers the count until a publication leaves the task out; it is sent as a plain id. */
    @Test fun inboxTicksAreHiddenAndConfirmed() {
        val now = 1_000_000_000L
        val m = WidgetModel.parse(withInbox(inRow("a"), inRow("b")))!!
        assertTrue(m.canComplete)
        val row = m.row("b", null)!!
        assertEquals("b", m.completion(row))
        val pending = WidgetPending.add(emptyMap(), "b", now)
        assertEquals(listOf("a"), m.inboxItems(pending.keys).filterIsInstance<WidgetModel.Item.Task>().map { it.row.id })
        assertEquals(1, m.inboxCount(pending.keys))
        assertEquals(pending.keys, WidgetPending.prune(pending, m, now + 1).keys)
        assertTrue(WidgetPending.prune(pending, WidgetModel.parse(withInbox(inRow("a"))), now + 2).isEmpty())
        // Today's row comes first when a task is listed in both.
        val both = WidgetModel.parse(withInbox(inRow("a", "Inbox a"), today = """{"id":"a","title":"Today a","priority":1,"overdue":false}"""))!!
        assertEquals("Today a", both.row("a", null)?.title)
    }

    private fun pRow(id: String, extra: String = "", priority: Int = 4) = """{"id":"$id","title":"Task $id","priority":$priority$extra}"""
    private fun withProjects(vararg projects: String, locked: Boolean = false) =
        """{"updatedAt":1,"locked":$locked,"count":0,"overdue":0,"tasks":[],"actions":["complete","complete-on"],"projects":[${projects.joinToString(",")}]}"""
    private fun project(id: String, vararg rows: String, count: Int = rows.size, name: String = "Project $id") =
        """{"id":"$id","name":"$name","count":$count,"tasks":[${rows.joinToString(",")}]}"""

    @Test
    fun projectWidgetScopesAreIndependentAndNeverFallBackToAnotherWorkspace() {
        val json = withProjects(project("garden", pRow("a"))).removeSuffix("}") + """,
          "workspaceLists":[
            {"id":"h","name":"Home","today":{"count":4,"tasks":[${pRow("call", ""","due":"2026-10-21","overdue":true""")}]},"inbox":{"count":1,"tasks":[${pRow("letter")}]}},
            {"id":"w","name":"Work","hidden":true,"today":{"count":1,"tasks":[${pRow("water", ""","due":"2026-10-25"""")}]},"inbox":{"count":0,"tasks":[]}}
          ]}"""
        val m = WidgetModel.parse(json)!!
        val today = m.project(WidgetModel.TODAY, setOf("w", "h"))!!
        assertEquals(listOf("call", "water"), today.rows.map { it.id })
        assertTrue(today.rows[0].overdue)
        assertFalse(today.rows[1].overdue)
        assertEquals(5, today.count)
        assertEquals(3, today.more)
        assertEquals(4, m.projectCount(today, setOf("water")))
        val pending = mapOf("water" to 10L, "letter" to 11L)
        assertEquals(pending, WidgetPending.prune(pending, m, 12L))
        assertTrue(WidgetPending.prune(pending, WidgetModel.parse(withProjects()), 12L).isEmpty())
        assertEquals("2026-10-25", m.row("water", null)?.due)
        assertEquals(listOf("call"), m.project(WidgetModel.TODAY)!!.rows.map { it.id })
        assertEquals(listOf("letter"), m.project(WidgetModel.INBOX, setOf("h"))!!.rows.map { it.id })
        assertEquals(0, m.project(WidgetModel.INBOX, setOf("w"))!!.count)
        assertNull(m.project(WidgetModel.INBOX, setOf("gone")))
        assertNull(m.project(WidgetModel.TODAY, emptySet()))
        assertEquals("garden", m.project("garden")?.id)
        assertEquals("/today", WidgetAction.projectPath(WidgetModel.TODAY))
        assertEquals("/inbox", WidgetAction.projectPath(WidgetModel.INBOX))
        val locked = WidgetModel.parse(json.replace("false", "true"))!!
        assertTrue(locked.workspaceLists.isEmpty())
        assertNull(locked.row("water", null))
        assertNull(WidgetModel.parse(withProjects())?.project(WidgetModel.TODAY))
    }

    /** android-project-widget D1: each project with its name, count and rows in the published order, due date and time kept. */
    @Test fun projectsInTheirOrder() {
        val m = WidgetModel.parse(withProjects(
            project("garden", pRow("seeds"), pRow("plan", ",\"due\":\"2026-10-25\",\"time\":\"09:30\"", priority = 2), count = 5),
            project("work"),
        ))!!
        assertEquals(listOf("garden", "work"), m.projects!!.map { it.id })
        val garden = m.project("garden")!!
        assertEquals("Project garden", garden.name)
        assertEquals(WidgetModel.Row("plan", "Task plan", "09:30", null, null, 2, false, due = "2026-10-25"), garden.rows[1])
        assertEquals(3, garden.more)
        assertEquals(listOf("seeds", "plan"), m.projectItems(garden, emptySet()).filterIsInstance<WidgetModel.Item.Task>().map { it.row.id })
        assertEquals(WidgetModel.Item.More(3), m.projectItems(garden, emptySet()).last())
        assertEquals(5, m.projectCount(garden, emptySet()))
        assertEquals(listOf("garden", "work"), m.pickable().map { it.id })
    }

    /** D2: each widget reads its own choice; a choice the publication no longer lists, or none, finds no project. */
    @Test fun aWidgetsProjectIsFoundByItsChoice() {
        val m = WidgetModel.parse(withProjects(project("garden", pRow("a")), project("work", pRow("b"))))!!
        assertEquals("work", m.project("work")?.id)
        assertEquals("garden", m.project("garden")?.id)
        assertNull(m.project("archived"))
        assertNull(m.project(null))
        // The picker checks the widget's current project, none when it has none (D3).
        assertEquals(1, ProjectPick.checked(m.pickable(), "work"))
        assertEquals(-1, ProjectPick.checked(m.pickable(), null))
        assertEquals(-1, ProjectPick.checked(m.pickable(), "archived"))
    }

    /** widget-saved-view: saved views follow the projects in the picker, by a prefixed id that opens /views/<id>. */
    @Test fun savedViewsFollowTheProjects() {
        val json = withProjects(project("garden", pRow("a"))).removeSuffix("}") + ""","views":[${project("v1", pRow("b"), name = "Picked today")}]}"""
        val m = WidgetModel.parse(json)!!
        assertEquals(listOf("garden", "view:v1"), m.pickable().map { it.id })
        assertEquals(listOf("garden"), m.pickableProjects(null).map { it.id })
        assertEquals("Picked today", m.project("view:v1")?.name)
        assertEquals("b", m.row("b", null)?.id)
        assertEquals("/views/v1", WidgetAction.projectPath("view:v1"))
        assertEquals("/project/garden", WidgetAction.projectPath("garden"))
    }

    /** widget-view-project (#3586): a saved view's row names its project, shown on the row's detail line. */
    @Test fun savedViewRowsNameTheirProject() {
        val json = withProjects(project("garden", pRow("a"))).removeSuffix("}") + ""","views":[${project("v1", pRow("b", ""","project":"Home""""), pRow("c"))}]}"""
        val m = WidgetModel.parse(json)!!
        assertEquals("Home", m.row("b", null)?.project)
        assertNull(m.row("c", null)?.project)
        assertNull(m.row("a", null)?.project)
    }

    /** An older web app publishes no projects; bad entries are left out and the lists capped. */
    @Test fun projectsNeedTheirListAndTameBadEntries() {
        val none = WidgetModel.parse(publication(row("a")))!!
        assertNull(none.projects)
        assertTrue(none.pickable().isEmpty())
        val rows = (1..25).map { pRow("t$it") }.toTypedArray()
        val many = (1..60).map { project("p$it") }.toTypedArray()
        val m = WidgetModel.parse(withProjects("7", """{"name":"no id","count":1,"tasks":[]}""", project("big", *rows), *many))!!
        assertEquals(WidgetModel.MAX_PROJECTS, m.projects!!.size)
        assertEquals("big", m.projects.first().id)
        assertEquals(WidgetModel.MAX_PROJECT_ROWS, m.project("big")!!.rows.size)
        assertEquals(5, m.project("big")!!.more)
    }

    /** Locked: each project's count, no name, no rows, nothing to pick. */
    @Test fun projectsLockedShowTheCountOnly() {
        val m = WidgetModel.parse(withProjects(project("garden", pRow("a"), pRow("b")), locked = true))!!
        val garden = m.project("garden")!!
        assertNull(garden.name)
        assertTrue(garden.rows.isEmpty())
        assertEquals(2, garden.count)
        assertTrue(m.projectItems(garden, emptySet()).isEmpty())
        assertTrue(m.pickable().isEmpty())
    }

    /** D4: a tick in a project is found, hidden, sent as its occurrence, and kept until a publication leaves it out. */
    @Test fun projectTicksAreHiddenAndConfirmed() {
        val now = 1_000_000L
        val m = WidgetModel.parse(withProjects(project("garden", pRow("a"), pRow("b", ",\"due\":\"2026-10-25\""))))!!
        val row = m.row("b", null)!!
        assertEquals("b@2026-10-25", m.completion(row))
        val pending = WidgetPending.add(emptyMap(), "b", now)
        val garden = m.project("garden")!!
        assertEquals(listOf("a"), m.projectItems(garden, pending.keys).filterIsInstance<WidgetModel.Item.Task>().map { it.row.id })
        assertEquals(1, m.projectCount(garden, pending.keys))
        assertEquals(pending.keys, WidgetPending.prune(pending, m, now + 1).keys)
        assertTrue(WidgetPending.prune(pending, WidgetModel.parse(withProjects(project("garden", pRow("a")))), now + 2).isEmpty())
    }

    /** A row tap's fill-in, read by WidgetActionActivity: open a task (or Today), or complete one. */
    @Test fun rowTapsRoute() {
        assertEquals(WidgetAction.Open("/?task=t%2F1"), WidgetAction.route(WidgetAction.KIND_OPEN, "t/1"))
        // task-back-returns D2: the task opens over the widget's own list.
        assertEquals(WidgetAction.Open("/today?task=a"), WidgetAction.route(WidgetAction.KIND_OPEN, "a", list = "/today"))
        assertEquals(WidgetAction.Open("/project/p%2F1?task=a"), WidgetAction.route(WidgetAction.KIND_OPEN, "a", list = WidgetAction.projectPath("p/1")))
        assertEquals(WidgetAction.Open("/today"), WidgetAction.route(WidgetAction.KIND_OPEN, null))
        assertEquals(WidgetAction.Complete("a"), WidgetAction.route(WidgetAction.KIND_COMPLETE, "a"))
        // android-upcoming-calendar-widgets D3: an Upcoming tick carries its day; a malformed day is dropped.
        assertEquals(WidgetAction.Complete("a", "2026-10-23"), WidgetAction.route(WidgetAction.KIND_COMPLETE, "a", "2026-10-23"))
        assertEquals(WidgetAction.Complete("a"), WidgetAction.route(WidgetAction.KIND_COMPLETE, "a", "soon"))
        assertEquals(WidgetAction.Open("/upcoming"), WidgetAction.route(WidgetAction.KIND_OPEN_UPCOMING, null))
        // inbox-widget D1: the Inbox's "+ N more" opens the Inbox.
        assertEquals(WidgetAction.Open("/inbox"), WidgetAction.route(WidgetAction.KIND_OPEN_INBOX, null))
        // android-project-widget D4: a project's "+ N more" opens that project; without one, nothing.
        assertEquals(WidgetAction.Open("/project/p%2F1"), WidgetAction.route(WidgetAction.KIND_OPEN_PROJECT, "p/1"))
        assertNull(WidgetAction.route(WidgetAction.KIND_OPEN_PROJECT, null))
        assertNull(WidgetAction.route(WidgetAction.KIND_COMPLETE, ""))
        assertEquals(WidgetAction.Open("/habits/h%2F1"), WidgetAction.route(WidgetAction.KIND_OPEN_HABIT, "h/1"))
        assertEquals(WidgetAction.ToggleHabit("h1"), WidgetAction.route(WidgetAction.KIND_HABIT_TOGGLE, "h1"))
        assertNull(WidgetAction.route(WidgetAction.KIND_HABIT_TOGGLE, ""))
        assertEquals("/habits?new=1", HabitsListWidget.NEW_HABIT)
        assertNull(WidgetAction.route("delete", "a"))
        assertNull(WidgetAction.route(null, "a"))
    }
}
