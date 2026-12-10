package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class QuickAddPresetTest {
    private val sampleModel = WidgetModel.parse(
        """
        {
          "updatedAt": 1792670400000,
          "locked": false,
          "count": 0,
          "overdue": 0,
          "tasks": [],
          "workspaces": [
            {"id": "w-def", "name": "Personal", "default": true},
            {"id": "w-work", "name": "Work"}
          ],
          "projects": [
            {"id": "p-home", "name": "Home", "workspaceId": "w-def", "count": 0, "tasks": []},
            {"id": "p-api", "name": "Backend", "workspaceId": "w-work", "count": 2, "tasks": []}
          ],
          "labels": [
            {"id": "l-errand", "name": "errands", "workspaceId": "w-def"},
            {"id": "l-urgent", "name": "urgent", "workspaceId": "w-work"},
            {"id": "l-bug", "name": "bug", "workspaceId": "w-work"}
          ]
        }
        """.trimIndent()
    )!!

    @Test
    fun `round trips JSON and builds encoded quick-add URL path`() {
        val preset = QuickAddPreset(
            workspaceId = "w-work",
            projectId = "p-api",
            labelIds = listOf("l-urgent", "l-bug"),
            priority = 1,
            due = QuickAddPreset.DUE_TODAY,
            text = "Fix bug",
            label = "Work Bug",
        )
        assertFalse(preset.isEmpty())
        assertEquals(preset, QuickAddPreset.parse(preset.toJson()))
        assertEquals(
            "/?add=Fix%20bug&workspace=w-work&project=p-api&label=l-urgent&label=l-bug&priority=1&due=today",
            preset.path(),
        )
    }

    @Test
    fun `empty preset produces plain quick-add path`() {
        val empty = QuickAddPreset()
        assertTrue(empty.isEmpty())
        assertEquals("/?add=", empty.path())
        assertEquals("Add task", empty.displayTitle(sampleModel, "Add task"))
        assertNull(empty.displaySummary(sampleModel, "Today", "Tomorrow"))
    }

    @Test
    fun `display title and summary resolve names when unlocked and hide them when locked`() {
        val preset = QuickAddPreset(
            workspaceId = "w-work",
            projectId = "p-api",
            labelIds = listOf("l-urgent"),
            priority = 2,
            due = QuickAddPreset.DUE_TOMORROW,
        )
        assertEquals("Backend", preset.displayTitle(sampleModel, "Add task"))
        assertEquals("Work · @urgent · P2 · Tomorrow", preset.displaySummary(sampleModel, "Today", "Tomorrow"))

        val locked = sampleModel.copy(locked = true)
        assertEquals("Add task", preset.displayTitle(locked, "Add task"))
        assertNull(preset.displaySummary(locked, "Today", "Tomorrow"))
        assertTrue(locked.pickableWorkspaces().isEmpty())
        assertTrue(locked.pickableLabels("w-work").isEmpty())
    }

    @Test
    fun `workspace filtering scopes projects and labels`() {
        assertEquals(listOf("p-api"), sampleModel.pickableProjects("w-work").map { it.id })
        assertEquals(listOf("l-urgent", "l-bug"), sampleModel.pickableLabels("w-work").map { it.id })
        assertEquals(listOf("p-home"), sampleModel.pickableProjects("w-def").map { it.id })
        assertEquals(listOf("l-errand"), sampleModel.pickableLabels("w-def").map { it.id })
    }
}
