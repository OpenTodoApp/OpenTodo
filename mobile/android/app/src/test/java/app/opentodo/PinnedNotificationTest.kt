package app.opentodo

import org.junit.Assert.*
import org.junit.Test

class PinnedNotificationTest {
    private val due = "2026-07-14"
    private val a = WidgetModel.Row("a", "One", null, due, null, 2, false, due)
    private val b = a.copy(id = "b", title = "Two", date = null, due = null)
    private val later = a.copy(date = "2026-07-21", projected = true)
    private val project = WidgetModel.Project("p +", "Work", 2, listOf(b, a), 0)
    private val view = WidgetModel.Project("view:v +", "Reading", 1, listOf(b), 0)
    private val model = WidgetModel(1L, false, 2, 0, true, listOf(a, b), 0,
        upcoming = WidgetModel.Upcoming(1, listOf(a, later), 0), canCompleteOn = true,
        inbox = WidgetModel.Inbox(1, listOf(b), 0), projects = listOf(project), views = listOf(view))
    private fun list(key: String, pending: Set<String> = emptySet()) = PinnedList.resolve(key, model, pending)!!

    @Test fun onlyTheVisibleAppOffersThePicker() {
        for (screen in listOf(false, true)) {
            val caps = Bridge.capabilityList(play = false, hasScreen = screen, background = !screen, sdkInt = 35, biometric = false)
            assertEquals(screen, "pinned-list" in caps)
        }
    }

    @Test fun sameOrderCountsAndRoutesAsTheWidgets() {
        assertEquals(listOf("today", "upcoming", "inbox", "project:p +", "view:v +"), PinnedList.choices(model))
        assertEquals(listOf(a, b), list("today").rows)
        assertEquals(listOf(b, a), list("project:p +").rows)
        assertEquals("/project/p+%2B", list("project:p +").path)
        assertEquals("/views/v+%2B", list("view:v +").path)
        assertEquals(ReminderSchedule.QUICK_ADD_PATH, list("view:v +").addPath)
        assertEquals("/project/p+%2B", WidgetStore.addRoute(list("project:p +").addPath))
        assertEquals("/today?task=a", ReminderSchedule.taskPath("a", list("today").path))
        for (key in listOf("today", "inbox", "project:p +", "view:v +")) {
            val slice = list(key, setOf("b"))
            assertTrue(slice.rows.none { it.id == "b" })
            assertEquals(list(key).count - 1, slice.count)
        }
    }

    @Test fun sameNamedProjectsInDistinctWorkspacesStayDistinct() {
        val home = project.copy(id = "h", workspaceId = "one", name = "Books")
        val work = project.copy(id = "w", workspaceId = "two", name = "Books")
        val current = model.copy(projects = listOf(home, work), workspaces = listOf(
            WidgetModel.Workspace("one", "Home"), WidgetModel.Workspace("two", "Office"),
        ))
        val first = PinnedList.resolve("project:h", current, emptySet())!!
        val second = PinnedList.resolve("project:w", current, emptySet())!!
        assertEquals("Books · Home", first.name)
        assertEquals("Books · Office", second.name)
        assertEquals("/project/w", second.path)
        assertEquals(project.name, list("project:p +").name)
    }

    @Test fun shownRowsAreBoundedButCountIncludesUnpublishedTasks() {
        val tasks = List(6) { b.copy(id = it.toString()) }
        val slice = PinnedList.resolve("today", model.copy(count = 9, rows = tasks, more = 3), emptySet())!!
        assertEquals(tasks.take(5), slice.rows)
        assertEquals(9, slice.count)
        assertFalse(slice.accepts(model.copy(rows = tasks), "5", null, null))
    }

    @Test fun upcomingTicksOnlyTheDisplayedOccurrenceAndNeverAProjection() {
        val slice = list("upcoming")
        assertTrue(slice.accepts(model, a.id, due, due))
        assertFalse(slice.accepts(model, a.id, null, due))
        assertFalse(slice.accepts(model, a.id, due, "2026-07-13"))
        assertFalse(slice.accepts(model, a.id, later.date, due))
        assertFalse(slice.accepts(model.copy(canComplete = false), a.id, due, due))
        val after = list("upcoming", setOf("a@$due"))
        assertEquals(listOf(later), after.rows)
        assertEquals(0, after.count)
        assertFalse(after.accepts(model, a.id, due, due))
        assertNull(list("today").date(a))
        assertTrue(list("today").accepts(model, a.id, null, due))
    }

    @Test fun aTickUsesTheSameOccurrenceAsTheWidgetQueueEvenIfTheInboxOmitsDue() {
        val dated = model.copy(rows = listOf(b.copy(due = due)))
        val inbox = PinnedList.resolve("inbox", dated, emptySet())!!
        assertFalse(inbox.accepts(dated, b.id, null, null))
        assertTrue(inbox.accepts(dated, b.id, null, due))
        assertFalse(inbox.accepts(dated.copy(rows = listOf(b.copy(due = "2026-07-21"))), b.id, null, due))
    }

    @Test fun noFallbackOrOldActionsWhenALockOrAccessChangeHidesRows() {
        val locked = model.copy(locked = true)
        assertTrue(PinnedList.choices(locked).isEmpty())
        for (key in PinnedList.choices(model)) assertNull(PinnedList.resolve(key, locked, emptySet()))
        assertFalse(list("today").accepts(locked, "a", null, due))
        assertFalse(list("view:v +").accepts(model, "a", null, due))
        val basic = model.copy(views = emptyList(), projects = null, upcoming = null, inbox = null)
        assertEquals(listOf("today"), PinnedList.choices(basic))
        for (key in listOf("inbox", "upcoming", "project:p +", "view:v +", "project:view:v +", "https://example.com", "")) {
            assertNull(PinnedList.resolve(key, basic, emptySet()))
        }
        assertNull(PinnedList.resolve("project:view:v +", model, emptySet()))
    }
}
