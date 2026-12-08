package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Unit tests for the configurable Workspace & View widget (android-view-widget). */
class ViewWidgetTest {
    private val sampleJson = """
        {
          "updatedAt": 1700000000000,
          "locked": false,
          "count": 2,
          "overdue": 1,
          "actions": ["complete", "complete-on"],
          "workspaces": [
            {"id": "w-personal", "name": "Personal", "default": true},
            {"id": "w-work", "name": "Work"}
          ],
          "priorityNames": ["Must", "", "", ""],
          "tasks": [
            {"id": "t1", "title": "Buy milk", "overdue": false, "priority": 4, "workspaceId": "w-personal"},
            {"id": "t2", "title": "Ship release", "overdue": true, "date": "2026-04-01", "priority": 1, "workspaceId": "w-work"}
          ],
          "upcoming": {
            "count": 2,
            "tasks": [
              {"id": "u1", "title": "Dentist", "date": "2026-04-05", "priority": 4, "workspaceId": "w-personal"},
              {"id": "u2", "title": "Board review", "date": "2026-04-06", "priority": 2, "workspaceId": "w-work"}
            ]
          },
          "inbox": {
            "count": 1,
            "tasks": [{"id": "i1", "title": "Sort mail", "priority": 4}]
          },
          "workspaceInboxes": [
            {"workspaceId": "w-personal", "count": 1, "tasks": [{"id": "i1", "title": "Sort mail", "priority": 4}]},
            {"workspaceId": "w-work", "count": 2, "tasks": [
              {"id": "iw1", "title": "Triage PR", "priority": 2},
              {"id": "iw2", "title": "Reply vendor", "priority": 3}
            ]}
          ],
          "projects": [
            {"id": "p-home", "name": "Home", "workspaceId": "w-personal", "count": 1, "tasks": [{"id": "ph1", "title": "Paint", "priority": 4}]},
            {"id": "p-road", "name": "Roadmap", "workspaceId": "w-work", "count": 1, "tasks": [{"id": "pr1", "title": "Spec", "priority": 2}]}
          ]
        }
    """.trimIndent()

    @Test fun configRoundTripsAndNormalizesProjectId() {
        val proj = ViewWidgetConfig("w-work", ViewWidgetConfig.Kind.PROJECT, "p-road")
        assertEquals(proj, ViewWidgetConfig.parse(proj.toJson()))
        assertEquals("/project/p-road", proj.openPath())

        val today = ViewWidgetConfig("w-work", ViewWidgetConfig.Kind.TODAY, "ignored")
        val parsed = ViewWidgetConfig.parse(today.toJson())
        assertEquals("w-work", parsed.workspaceId)
        assertEquals(ViewWidgetConfig.Kind.TODAY, parsed.view)
        assertNull(parsed.projectId)
        assertEquals("/today", parsed.openPath())
        assertEquals("/upcoming", ViewWidgetConfig(null, ViewWidgetConfig.Kind.UPCOMING).openPath())
        assertEquals("/inbox", ViewWidgetConfig(null, ViewWidgetConfig.Kind.INBOX).openPath())

        assertEquals(ViewWidgetConfig(), ViewWidgetConfig.parse(null))
        assertEquals(ViewWidgetConfig(), ViewWidgetConfig.parse("{bad"))
    }

    @Test fun filtersTodayUpcomingInboxAndProjectsByWorkspace() {
        val model = WidgetModel.parse(sampleJson)!!
        assertEquals(listOf("w-personal", "w-work"), model.pickableWorkspaces().map { it.id })
        assertEquals("Work", model.workspaceName("w-work"))
        assertEquals(listOf("p-road"), model.pickableProjects("w-work").map { it.id })
        assertEquals(listOf("p-home", "p-road"), model.pickableProjects(null).map { it.id })

        // Today filtered to Work
        val workToday = ViewWidgetConfig("w-work", ViewWidgetConfig.Kind.TODAY)
        assertEquals(1, ViewWidget.resolveCount(workToday, model, emptySet()))
        val workTodayRows = ViewWidget.resolveItems(workToday, model, emptySet()).filterIsInstance<WidgetModel.Item.Task>().map { it.row.id }
        assertEquals(listOf("t2"), workTodayRows)
        // Pending completion hides it
        assertEquals(0, ViewWidget.resolveCount(workToday, model, setOf("t2")))

        // Upcoming filtered to Personal
        val personalUp = ViewWidgetConfig("w-personal", ViewWidgetConfig.Kind.UPCOMING)
        assertEquals(1, ViewWidget.resolveCount(personalUp, model, emptySet()))
        val upRows = ViewWidget.resolveItems(personalUp, model, emptySet()).filterIsInstance<WidgetModel.Item.Task>().map { it.row.id }
        assertEquals(listOf("u1"), upRows)

        // Inbox filtered to Work uses workspaceInboxes and supports completion lookup
        val workInbox = ViewWidgetConfig("w-work", ViewWidgetConfig.Kind.INBOX)
        assertEquals(2, ViewWidget.resolveCount(workInbox, model, emptySet()))
        val inboxRows = ViewWidget.resolveItems(workInbox, model, setOf("iw1")).filterIsInstance<WidgetModel.Item.Task>().map { it.row.id }
        assertEquals(listOf("iw2"), inboxRows)
        assertEquals("Triage PR", model.row("iw1", null)?.title)
    }

    @Test fun scopedRowsCanBeCompletedOutsideTheGlobalPublication() {
        val model = WidgetModel.parse("""{"actions":["complete","complete-on"],"inbox":{"count":1,"tasks":[{"id":"other"}]},
            "workspaceInboxes":[{"workspaceId":"work","todayCount":57,"todayTasks":[{"id":"only-today","due":"2026-04-04"}],
            "upcoming":{"count":63,"tasks":[{"id":"only-upcoming","date":"2026-04-06","due":"2026-04-08"}]}}]}""")!!
        val today = ViewWidgetConfig("work", ViewWidgetConfig.Kind.TODAY)
        val upcoming = ViewWidgetConfig("work", ViewWidgetConfig.Kind.UPCOMING)
        assertEquals(57, ViewWidget.resolveCount(today, model, emptySet()))
        assertEquals(62, ViewWidget.resolveCount(upcoming, model, setOf("only-upcoming@2026-04-06")))
        assertEquals("only-today@2026-04-04", model.completion(model.row("only-today", null)!!))
        assertEquals("only-upcoming@2026-04-08", model.completion(model.row("only-upcoming", "2026-04-06")!!))
        val absent = ViewWidgetConfig("gone", ViewWidgetConfig.Kind.INBOX)
        assertEquals(0, ViewWidget.resolveCount(absent, model, emptySet()))
        assertTrue(ViewWidget.resolveItems(absent, model, emptySet()).isEmpty())
    }

    @Test fun oldCappedListsHaveNoExactWorkspaceTotal() {
        val model = WidgetModel.parse("""{"count":80,"tasks":[{"id":"only","workspaceId":"work"}],
            "upcoming":{"count":85,"tasks":[{"id":"future","date":"2026-04-04","workspaceId":"work"}]}}""")!!
        for (kind in listOf(ViewWidgetConfig.Kind.TODAY, ViewWidgetConfig.Kind.UPCOMING)) {
            val config = ViewWidgetConfig("work", kind)
            assertNull(ViewWidget.resolveCount(config, model, emptySet()))
            assertEquals(1, ViewWidget.resolveItems(config, model, emptySet()).filterIsInstance<WidgetModel.Item.Task>().size)
        }
    }

    @Test fun staleProjectSelectionCannotExposeAnotherWorkspace() {
        val model = WidgetModel.parse(sampleJson)!!
        val stale = ViewWidgetConfig("w-work", ViewWidgetConfig.Kind.PROJECT, "p-home")
        assertNull(ViewWidget.resolveCount(stale, model, emptySet()))
        assertTrue(ViewWidget.resolveItems(stale, model, emptySet()).isEmpty())
        val old = WidgetModel.parse("""{"projects":[{"id":"unknown","name":"Old project"}]}""")!!
        assertTrue(old.pickableProjects("w-work").isEmpty())
        assertEquals(listOf("unknown"), old.pickableProjects(null).map { it.id })
    }

    @Test fun metaCompatEnrichesOnlyUnlockedPayloadsMissingWorkspaceMetadata() {
        assertTrue(WidgetMetaCompat.needsEnrich("""{"updatedAt":1,"locked":false,"count":0,"tasks":[]}"""))
        assertFalse(WidgetMetaCompat.needsEnrich("""{"updatedAt":1,"locked":true,"count":0,"tasks":[]}"""))
        assertFalse(WidgetMetaCompat.needsEnrich(sampleJson))
        assertFalse(WidgetMetaCompat.needsEnrich("""{"updatedAt":1,"locked":false,"_metaCompat":true}"""))
        assertTrue(WidgetMetaCompat.enrichScript("""{"locked":false}""").contains("workspaceInboxes"))
        assertTrue(WidgetMetaCompat.enrichScript("""{"locked":false}""").contains("priorityNames"))
    }
}
