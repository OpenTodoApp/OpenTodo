package app.opentodo.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WearSnapshotTest {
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
}
