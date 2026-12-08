package app.opentodo.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WearSnapshotTest {
    @Test fun habitTapUsesCurrentLogicalDateEvenWhenTheCachedPublicationIsOld() {
        val snapshot = WearSnapshot.parse("""{"today":"2026-02-01","dayStart":240,"habits":[]}""")!!
        assertTrue(snapshot.canCheckHabits)
        assertEquals("2026-03-04", snapshot.habitDate(java.time.LocalDateTime.parse("2026-03-05T03:59")))
        assertEquals("2026-03-05", snapshot.habitDate(java.time.LocalDateTime.parse("2026-03-05T04:00")))
    }

    @Test fun parsesTasksAndHabitsAndAppliesOptimisticState() {
        val raw = """
            {
              "updatedAt": 1733500000000,
              "locked": false,
              "today": "2026-12-06",
              "count": 3,
              "overdue": 1,
              "actions": ["complete", "habit-check"],
              "rows": [
                {"id": "t1", "title": "Pay rent", "overdue": true, "priority": 1, "date": "2026-12-05", "project": "Home"},
                {"id": "t2", "title": "Buy coffee", "overdue": false, "priority": 3, "time": "14:00"}
              ],
              "inbox": {
                "count": 1,
                "rows": [{"id": "i1", "title": "Sort receipts", "priority": 4}]
              },
              "upcoming": {
                "count": 1,
                "rows": [{"id": "u1", "title": "Dentist", "date": "2026-12-08", "priority": 2}]
              },
              "habits": [
                {"id": "h1", "title": "Read 20m", "checked": false, "state": "pending", "streak": 7}
              ]
            }
        """.trimIndent()

        val snap = WearSnapshot.parse(raw)
        assertNotNull(snap)
        snap!!
        assertEquals(2, snap.visibleTasks(emptySet()).size)
        assertEquals(3, snap.visibleCount(emptySet()))
        assertEquals(1, snap.visibleInboxCount(emptySet()))
        assertEquals(1, snap.visibleUpcomingCount(emptySet()))
        assertEquals(0, snap.visibleInboxCount(setOf("i1")))
        assertTrue(snap.canComplete)
        assertTrue(snap.canCheckHabits)

        // Optimistic completion hides the task and decrements count.
        assertEquals(listOf("t2"), snap.visibleTasks(setOf("t1")).map { it.id })
        assertEquals(2, snap.visibleCount(setOf("t1")))

        // Optimistic habit toggle checks it and bumps streak.
        val toggled = snap.effectiveHabits(mapOf("h1" to true)).single()
        assertTrue(toggled.checked)
        assertEquals(8, toggled.streak)
    }

    @Test fun lockedSnapshotHidesTasksAndHabits() {
        val raw = """{"updatedAt":1,"locked":true,"count":4,"overdue":1,"rows":[{"id":"t1","title":"Secret"}]}"""
        val snap = WearSnapshot.parse(raw)!!
        assertTrue(snap.locked)
        assertFalse(snap.canComplete)
        assertTrue(snap.visibleTasks(emptySet()).isEmpty())
        assertEquals(4, snap.visibleCount(emptySet()))
    }

    @Test fun parsesProjectsWorkspacesCustomViewsAndComposesQuickAdd() {
        val raw = """
            {
              "updatedAt": 1733500000000,
              "locked": false,
              "count": 1,
              "rows": [{"id": "t1", "title": "Ship Wear", "priority": 1}],
              "workspaces": [
                {"id": "w1", "name": "Personal", "default": true},
                {"id": "w2", "name": "Work"}
              ],
              "projects": [
                {"id": "p1", "name": "Home", "workspaceId": "w1", "count": 2, "tasks": [
                  {"id": "pt1", "title": "Fix shelf", "priority": 2},
                  {"id": "pt2", "title": "Paint door", "priority": 4}
                ]}
              ],
              "views": [
                {"id": "v1", "name": "Urgent", "count": 1, "rows": [
                  {"id": "t1", "title": "Ship Wear", "priority": 1}
                ]}
              ],
              "labels": [
                {"id": "l1", "name": "errand", "color": "#f59e0b"}
              ],
              "priorityNames": ["Must", "Should", "", "Later"]
            }
        """.trimIndent()

        val snap = WearSnapshot.parse(raw)!!
        assertEquals(2, snap.workspaces.size)
        assertEquals("w1", snap.defaultWorkspaceId())
        assertEquals(1, snap.projects.size)
        assertEquals(1, snap.views.size)
        assertEquals(1, snap.labels.size)
        assertEquals("P1 · Must", snap.priorityLabel(1))
        assertEquals("P3", snap.priorityLabel(3))
        assertEquals("P4 · Later", snap.priorityLabel(4))
        assertEquals("Later", snap.priorityShortLabel(4))
        val noCustomP4 = snap.copy(priorityNames = listOf("Must", "", "", ""))
        assertEquals("No priority", noCustomP4.priorityLabel(4))
        assertEquals(2, snap.customTargets().size)

        val projResolved = snap.resolveTarget(WearSnapshot.ViewTarget(WearSnapshot.ViewTarget.KIND_PROJECT, "p1", "Home"), setOf("pt1"), emptyMap())
        assertEquals("Home", projResolved.title)
        assertEquals(1, projResolved.count)
        assertEquals(listOf("pt2"), projResolved.tasks.map { it.id })

        val viewResolved = snap.resolveTarget(WearSnapshot.ViewTarget(WearSnapshot.ViewTarget.KIND_VIEW, "v1", "Urgent"), emptySet(), emptyMap())
        assertEquals("Urgent", viewResolved.title)
        assertEquals(1, viewResolved.count)

        assertEquals("Buy milk", WearSnapshot.composeQuickAddText("Buy milk"))
        assertEquals("Buy milk today p1 #Home @errand", WearSnapshot.composeQuickAddText("Buy milk", "today", 1, "Home", listOf("errand")))
        assertEquals("Call boss tomorrow p2 #\"Client Ops\" @\"deep work\"", WearSnapshot.composeQuickAddText("Call boss", "tomorrow", 2, "Client Ops", listOf("deep work")))
    }

    @Test fun keepsCheckedTasksForUndoRemovesOnRefreshAndOverlaysEdits() {
        val raw = """
            {
              "updatedAt": 1733500000000,
              "locked": false,
              "today": "2026-12-06",
              "count": 2,
              "overdue": 0,
              "actions": ["complete"],
              "rows": [
                {"id": "t1", "title": "Pay rent", "priority": 1, "due": "2026-12-06", "project": "Home", "projectId": "p1", "workspaceId": "w1", "labels": ["l1"]},
                {"id": "t2", "title": "Buy coffee", "priority": 4}
              ]
            }
        """.trimIndent()
        val snap = WearSnapshot.parse(raw)!!
        val todayKey = WearSnapshot.ViewTarget.TODAY.key
        val t1 = snap.tasks[0]
        assertEquals("2026-12-06", t1.date)
        assertEquals("p1", t1.projectId)
        assertEquals("w1", t1.workspaceId)
        assertEquals(listOf("l1"), t1.labels)

        // 1. Check t1: stays in list marked checked, while open count drops to 1.
        val checked = mapOf("t1" to WearSnapshot.CheckedTaskEntry(t1, setOf(todayKey), index = 0, at = 100L))
        val shown = snap.displayTasks(snap.tasks, todayKey, checked, emptySet())
        assertEquals(listOf("t1", "t2"), shown.map { it.task.id })
        assertTrue(shown[0].checked)
        assertFalse(shown[1].checked)
        assertEquals(1, snap.displayCount(snap.count, snap.tasks, todayKey, checked, emptySet()))

        // 2. Even if a background phone push removes t1, it stays visible & checked for undo until Refresh.
        val afterPhoneSync = snap.copy(count = 1, tasks = listOf(snap.tasks[1]))
        val stillShown = afterPhoneSync.displayTasks(afterPhoneSync.tasks, todayKey, checked, emptySet())
        assertEquals(listOf("t1", "t2"), stillShown.map { it.task.id })
        assertTrue(stillShown[0].checked)
        assertEquals(1, afterPhoneSync.displayCount(afterPhoneSync.count, afterPhoneSync.tasks, todayKey, checked, emptySet()))

        // 3. Untick t1 after phone sync already dropped it: stays visible unchecked via reopenedTasks and count restores to 2.
        val reopened = mapOf("t1" to WearSnapshot.CheckedTaskEntry(t1, setOf(todayKey), index = 0, at = 200L))
        val afterUndo = afterPhoneSync.displayTasks(afterPhoneSync.tasks, todayKey, emptyMap(), emptySet(), reopened)
        assertEquals(listOf("t1", "t2"), afterUndo.map { it.task.id })
        assertFalse(afterUndo[0].checked)
        assertEquals(2, afterPhoneSync.displayCount(afterPhoneSync.count, afterPhoneSync.tasks, todayKey, emptyMap(), emptySet(), reopened))

        // 4. Refresh moves checked task to dismissedIds: immediately removed from display list.
        val afterRefresh = snap.displayTasks(snap.tasks, todayKey, emptyMap(), dismissedIds = setOf("t1"))
        assertEquals(listOf("t2"), afterRefresh.map { it.task.id })

        // 5. Optimistic edit updates title, date, priority, project, and labels immediately.
        val edit = WearSnapshot.TaskEdit(
            taskId = "t2",
            title = "Buy oat milk",
            dueDate = "2026-12-07",
            dueTime = null,
            priority = 2,
            projectId = "p1",
            projectName = "Home",
            workspaceId = null,
            labelIds = listOf("l1"),
        )
        val editedList = snap.displayTasks(snap.tasks, todayKey, emptyMap(), emptySet(), emptyMap(), mapOf("t2" to edit))
        assertEquals("Buy oat milk", editedList[1].task.title)
        assertEquals("2026-12-07", editedList[1].task.date)
        assertEquals(2, editedList[1].task.priority)
        assertEquals("Home", editedList[1].task.project)
        assertEquals(listOf("l1"), editedList[1].task.labels)

        // 6. Date token resolver + action encoders.
        assertEquals("2026-12-06", WearSnapshot.resolveDateToken("today", "2026-12-06"))
        assertEquals("2026-12-07", WearSnapshot.resolveDateToken("tomorrow", "2026-12-06"))
        assertEquals("2026-12-13", WearSnapshot.resolveDateToken("next week", "2026-12-06"))
        assertEquals("2026-12-24", WearSnapshot.resolveDateToken("2026-12-24", "2026-12-06"))
        assertTrue(WearSnapshot.encodeUncompleteAction("t1").contains("\"uncomplete\""))
        assertTrue(WearSnapshot.encodeEditAction(edit).contains("\"Buy oat milk\""))
    }
}
