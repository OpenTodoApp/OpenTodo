package app.opentodo

import org.junit.Assert.assertEquals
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
            {"workspaceId": "w-personal", "upcoming": {"count": 1, "tasks": [{"id":"u1", "date":"2026-04-05"}]}, "count": 1, "tasks": [{"id": "i1", "title": "Sort mail", "priority": 4}]},
            {"workspaceId": "w-work", "todayCount": 1, "todayTasks": [{"id":"t2"}], "count": 2, "tasks": [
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

    private fun ViewContent.taskIds() = lines.mapNotNull { (it.item as? WidgetModel.Item.Task)?.row?.id }

    @Test fun oldChoicesRemainSelectedAndMultiSelectionsRoundTrip() {
        val old = ViewWidgetConfig.parse("""{"workspaceId":"w-work","view":"project","projectId":"p-road"}""")
        assertEquals(ViewWidgetConfig(setOf("w-work"), setOf("/project/p-road")), old)
        assertEquals(ViewWidgetConfig(), ViewWidgetConfig.parse("""{"view":"today","projectId":"ignored"}"""))
        assertEquals(setOf("/upcoming"), ViewWidgetConfig.parse("""{"view":"upcoming"}""").views)
        assertEquals(setOf("/inbox"), ViewWidgetConfig.parse("""{"view":"inbox"}""").views)
        val paths = setOf("/today", "/upcoming", "/project/p-road", "/views/focus")
        for (ids in listOf(null, setOf("w-work", "w-personal"), emptySet())) {
            val config = ViewWidgetConfig(ids, paths)
            assertEquals(config, ViewWidgetConfig.parse(config.toJson()))
        }
        assertEquals(emptySet<String>(), ViewWidgetConfig.parse("""{"workspaceIds":[null, 4, ""]}""").scopes["/today"])
        assertEquals(ViewWidgetConfig(), ViewWidgetConfig.parse(null))
        assertEquals(ViewWidgetConfig(), ViewWidgetConfig.parse("{bad"))
    }

    @Test fun filtersTodayUpcomingInboxAndProjectsByWorkspace() {
        val model = WidgetModel.parse(sampleJson)!!
        assertEquals(listOf("w-personal", "w-work"), model.pickableWorkspaces().map { it.id })
        assertEquals("Work", model.workspaceName("w-work"))
        assertEquals(listOf("p-road"), model.forWorkspaces(setOf("w-work")).pickable().map { it.id })
        assertEquals(listOf("p-home", "p-road"), model.forWorkspaces(null).pickable().map { it.id })

        // Today filtered to Work
        val workToday = ViewWidgetConfig(setOf("w-work"), setOf("/today"))
        assertEquals(1, ViewContent.resolve(workToday, model, emptySet()).count)
        val workTodayRows = ViewContent.resolve(workToday, model, emptySet()).taskIds()
        assertEquals(listOf("t2"), workTodayRows)
        // Pending completion hides it
        assertEquals(0, ViewContent.resolve(workToday, model, setOf("t2")).count)

        // Upcoming filtered to Personal
        val personalUp = ViewWidgetConfig(setOf("w-personal"), setOf("/upcoming"))
        assertEquals(1, ViewContent.resolve(personalUp, model, emptySet()).count)
        val upRows = ViewContent.resolve(personalUp, model, emptySet()).taskIds()
        assertEquals(listOf("u1"), upRows)

        // Inbox filtered to Work uses workspaceInboxes and supports completion lookup
        val workInbox = ViewWidgetConfig(setOf("w-work"), setOf("/inbox"))
        assertEquals(2, ViewContent.resolve(workInbox, model, emptySet()).count)
        val inboxRows = ViewContent.resolve(workInbox, model, setOf("iw1")).taskIds()
        assertEquals(listOf("iw2"), inboxRows)
        assertEquals("Triage PR", model.row("iw1", null)?.title)
    }

    @Test fun scopedRowsCanBeCompletedOutsideTheGlobalPublication() {
        val model = WidgetModel.parse("""{"actions":["complete","complete-on"],"inbox":{"count":1,"tasks":[{"id":"other"}]},
            "workspaceInboxes":[{"workspaceId":"work","todayCount":57,"todayTasks":[{"id":"only-today","due":"2026-04-04"}],
            "upcoming":{"count":63,"tasks":[{"id":"only-upcoming","date":"2026-04-06","due":"2026-04-08"}]}}]}""")!!
        val today = ViewWidgetConfig(setOf("work"), setOf("/today"))
        val upcoming = ViewWidgetConfig(setOf("work"), setOf("/upcoming"))
        assertEquals(57, ViewContent.resolve(today, model, emptySet()).count)
        assertEquals(62, ViewContent.resolve(upcoming, model, setOf("only-upcoming@2026-04-06")).count)
        assertEquals("only-today@2026-04-04", model.completion(model.row("only-today", null)!!))
        assertEquals("only-upcoming@2026-04-08", model.completion(model.row("only-upcoming", "2026-04-06")!!))
        val absent = ViewWidgetConfig(setOf("gone"), setOf("/inbox"))
        assertEquals(0, ViewContent.resolve(absent, model, emptySet()).count)
        assertTrue(ViewContent.resolve(absent, model, emptySet()).lines.isEmpty())
    }

    @Test fun missingSlicesNeverExposeGlobalRows() {
        val model = WidgetModel.parse("""{"count":80,"tasks":[{"id":"only","workspaceId":"work"}],
            "upcoming":{"count":85,"tasks":[{"id":"future","date":"2026-04-04","workspaceId":"work"}]}}""")!!
        for (path in listOf("/today", "/upcoming")) {
            val config = ViewWidgetConfig(setOf("work"), setOf(path))
            assertNull(ViewContent.resolve(config, model, emptySet()).count)
            assertTrue(ViewContent.resolve(config, model, emptySet()).lines.isEmpty())
        }
    }

    @Test fun partialPublicationKeepsRowsButOmitsAnUnreliableRing() {
        val model = WidgetModel.parse(sampleJson)!!
        for (path in listOf("/today", "/upcoming")) {
            val result = ViewContent.resolve(ViewWidgetConfig(views = setOf(path)), model, emptySet())
            assertEquals(1, result.taskIds().size)
            assertNull(result.count)
        }
        val missing = model.copy(workspaceInboxes = model.workspaceInboxes!!.take(1))
        val inbox = ViewContent.resolve(ViewWidgetConfig(views = setOf("/inbox")), missing, emptySet())
        assertEquals(listOf("i1"), inbox.taskIds())
        assertNull(inbox.count)
    }

    @Test fun staleProjectSelectionCannotExposeAnotherWorkspace() {
        val model = WidgetModel.parse(sampleJson)!!
        val stale = ViewWidgetConfig(setOf("w-work"), setOf("/project/p-home"))
        assertNull(ViewContent.resolve(stale, model, emptySet()).count)
        assertTrue(ViewContent.resolve(stale, model, emptySet()).lines.isEmpty())
        val old = WidgetModel.parse("""{"projects":[{"id":"unknown","name":"Old project"}]}""")!!
        assertTrue(old.forWorkspaces(setOf("w-work")).pickable().isEmpty())
        assertEquals(listOf("unknown"), old.forWorkspaces(null).pickable().map { it.id })
    }

    private val scoped = """{
        "workspaces":[{"id":"home","name":"Home"},{"id":"work","name":"Work","hidden":true},{"id":"club","name":"Club"}],
        "count":120,"tasks":[{"id":"global"}],"inbox":{"count":1,"tasks":[{"id":"current"}]},
        "actions":["complete","complete-on"],
        "projects":[{"id":"garden","name":"Garden","workspaceId":"home","count":1,"tasks":[{"id":"one"}]},
            {"id":"launch","name":"Launch","workspaceId":"work","count":1,"tasks":[{"id":"two"}]}],
        "views":[{"id":"focus","name":"Focus","tasks":[{"id":"global"}]}],
        "workspaceInboxes":[
            {"workspaceId":"home","doneToday":2,"count":1,"tasks":[{"id":"a"}],"todayCount":1,"todayTasks":[{"id":"one"}],
             "upcoming":{"count":1,"tasks":[{"id":"one","date":"2026-04-04"},{"id":"one","date":"2026-04-06","projected":true}]}},
            {"workspaceId":"work","doneToday":5,"count":1,"tasks":[{"id":"b"}],"todayCount":1,"todayTasks":[{"id":"two"}],
             "views":[{"id":"focus","name":"Focus","count":2,"tasks":[{"id":"two"},{"id":"unique","due":"2026-04-07"}]}],
             "upcoming":{"count":1,"tasks":[{"id":"soon","date":"2026-04-05"}]}},
            {"workspaceId":"club","doneToday":3,"count":1,"tasks":[{"id":"c"}],"todayCount":1,"todayTasks":[{"id":"three"}]}
        ]}"""

    @Test fun eachListUsesItsOwnWorkspacesBeforeCombiningAndCounting() {
        val model = WidgetModel.parse(scoped)!!
        val config = ViewWidgetConfig(mapOf(
            "/today" to null, "/upcoming" to setOf("work"), "/inbox" to setOf("home", "work"),
            "/views/focus" to setOf("work"), "/project/garden" to setOf("home"),
        ))
        assertEquals(config, ViewWidgetConfig.parse(config.toJson()))
        val list = ViewContent.resolve(config, model, emptySet())
        assertEquals(listOf("one", "three", "soon", "a", "b", "two", "unique"), list.taskIds())
        assertEquals(7, list.count)
        assertEquals("/views/focus", list.lines[5].source.path)
        val pending = ViewContent.resolve(config, model, setOf("one", "b"))
        assertEquals(listOf("three", "soon", "a", "two", "unique"), pending.taskIds())
        assertEquals(5, pending.count)
    }

    @Test fun ringCountsOnlyIncludedWorkspacesAndDistinctPendingTasks() {
        val model = WidgetModel.parse(scoped)!!
        fun done(config: ViewWidgetConfig, pending: Set<String> = emptySet()) =
            ViewContent.resolve(config, model, pending).doneToday(config, model, pending)
        // All includes Home and Club. Work is hidden until explicitly selected.
        assertEquals(5, done(ViewWidgetConfig()))
        assertEquals(5, done(ViewWidgetConfig(mapOf("/views/focus" to setOf("work")))))
        val mixed = ViewWidgetConfig(mapOf(
            "/today" to setOf("home"), "/project/garden" to setOf("home"),
            "/upcoming" to setOf("home", "work"), "/views/focus" to setOf("work"),
        ))
        assertEquals(7, done(mixed))
        assertEquals(9, done(mixed, setOf("one", "soon@2026-04-05", "three", "one@2026-04-06")))
    }

    @Test fun ringNeverFallsBackToGlobalProgressForASubsetOrWhenLocked() {
        val config = ViewWidgetConfig(setOf("work"))
        fun done(json: String, cfg: ViewWidgetConfig = config): Int? {
            val model = WidgetModel.parse(json)!!
            return ViewContent.resolve(cfg, model, emptySet()).doneToday(cfg, model, emptySet(), legacyDone = 92)
        }
        assertNull(done(scoped.replace("\"doneToday\":5", "\"doneToday\":-1")))
        assertNull(done(scoped.replace("\"doneToday\":5,", "")))
        assertNull(done(scoped.replaceFirst("{", "{\"locked\":true,")))
        assertNull(done(scoped.replace("\"todayCount\":1", "\"todayCount\":63"), ViewWidgetConfig(null, setOf("/today", "/inbox"))))
        assertNull(done("{}"))
        assertNull(done("{}", ViewWidgetConfig(null, setOf("/inbox"))))
        assertEquals(92, done("{}", ViewWidgetConfig()))
    }

    @Test fun sharedChoicesMigrateAndMissingScopesNeverWiden() {
        val model = WidgetModel.parse(scoped)!!
        val old = ViewWidgetConfig.parse("""{"workspaceIds":["work"],"views":["/today","/inbox","/project/garden"]}""")
        assertEquals(setOf("work"), old.scopes["/today"])
        assertEquals(setOf("work"), old.scopes["/inbox"])
        assertEquals(listOf("two", "b"), ViewContent.resolve(old, model, emptySet()).taskIds())
        val stale = ViewWidgetConfig.parse("""{"scopes":{"/today":["gone"],"/inbox":["home"],"/upcoming":[],"/project/launch":["home"]}}""")
        val list = ViewContent.resolve(stale, model, emptySet())
        assertEquals(listOf("a"), list.taskIds())
        assertNull(list.count)
        assertTrue(ViewContent.resolve(ViewWidgetConfig.parse("""{"scopes":{"/today":false}}"""), model, emptySet()).lines.isEmpty())
    }

    @Test fun editingOneViewDoesNotChangeTheOthersOrTheOriginalWidget() {
        val model = WidgetModel.parse(scoped)!!
        val choices = ViewChoice.choices(model)
        val inbox = choices.single { it.path == "/inbox" }
        val focus = choices.single { it.path == "/views/focus" }
        val initial = ViewWidgetConfig(setOf("home"))
        val edited = initial.withView(inbox, true).toggleWorkspace("/inbox", "work")
            .toggleWorkspace("/inbox", "club").withView(focus, true)
        assertEquals(mapOf("/today" to setOf("home")), initial.scopes)
        assertEquals(setOf("work", "club"), edited.scopes["/inbox"])
        assertEquals(setOf("work"), edited.scopes["/views/focus"])
        val all = edited.toggleWorkspace("/inbox", null)
        assertEquals(mapOf("/today" to setOf("home"), "/inbox" to null, "/views/focus" to setOf("work")), all.scopes)
        val empty = all.toggleWorkspace("/inbox", "work").toggleWorkspace("/inbox", "work")
        assertNull(empty.forSave(choices, model))
        assertEquals(initial, empty.withView(inbox, false).withView(focus, false).forSave(choices, model))
    }

    @Test fun savingAfterRefreshKeepsValidScopesAndNeverSubstitutesAll() {
        val model = WidgetModel.parse(scoped)!!
        val choices = ViewChoice.choices(model)
        val draft = ViewWidgetConfig(mapOf(
            "/today" to null, "/inbox" to setOf("work", "gone"), "/views/focus" to setOf("work"),
            "/project/archived" to setOf("home"),
        ))
        val saved = draft.forSave(choices, model)!!
        assertEquals(mapOf("/today" to null, "/inbox" to setOf("work"), "/views/focus" to setOf("work")), saved.scopes)
        assertNull(draft.forSave(choices, model.copy(locked = true)))
        assertNull(draft.forSave(choices, model.copy(workspaces = model.workspaces!!.filter { it.id != "work" })))
        assertNull(ViewWidgetConfig(mapOf("/inbox" to emptySet())).forSave(choices, model))
        assertNull(ViewWidgetConfig(emptyMap()).forSave(choices, model))
    }

    @Test fun allFollowsThePreferenceWhileExplicitChoicesIncludeHiddenWorkspaces() {
        val model = WidgetModel.parse(scoped)!!
        val config = ViewWidgetConfig(null, setOf("/today", "/inbox", "/project/launch", "/views/focus"))
        val all = ViewContent.resolve(config, model, emptySet())
        assertEquals(listOf("one", "three", "a", "c"), all.taskIds())
        assertEquals(4, all.count)
        assertEquals(listOf("garden"), model.forWorkspaces(null).pickable().map { it.id })
        val fixed = ViewWidgetConfig(setOf("work", "home"), config.views)
        val result = ViewContent.resolve(fixed, model, emptySet())
        assertEquals(listOf("one", "two", "a", "b", "unique"), result.taskIds())
        assertEquals(5, result.count)
        assertEquals("/views/focus", result.lines.last().source.path)
        val changed = WidgetModel.parse(scoped.replace("\"hidden\":true", "\"hidden\":false"))!!
        assertEquals(7, ViewContent.resolve(config, changed, emptySet()).count)
        assertEquals(result, ViewContent.resolve(fixed, changed, emptySet()))
        assertTrue(ViewContent.resolve(ViewWidgetConfig(emptySet(), fixed.views), model, emptySet()).lines.isEmpty())
        assertEquals(listOf("one", "a"), ViewContent.resolve(ViewWidgetConfig(setOf("home", "gone"), fixed.views), model, emptySet()).taskIds())
    }

    @Test fun overlapUsesOneTaskAndRetainsUpcomingDatesAndScopedTicks() {
        val model = WidgetModel.parse(scoped)!!
        val config = ViewWidgetConfig(setOf("home", "work"), setOf("/today", "/upcoming", "/views/focus", "/project/garden"))
        val list = ViewContent.resolve(config, model, emptySet())
        assertEquals(listOf("one", "two", "soon", "one", "unique"), list.taskIds())
        assertEquals(4, list.count)
        assertEquals("/today", list.lines.first().source.path)
        assertEquals("/upcoming", list.lines[2].source.path)
        assertTrue((list.lines[3].item as WidgetModel.Item.Task).row.projected)
        val pending = setOf("two", "unique", "soon@2026-04-05")
        val after = ViewContent.resolve(config, model, pending)
        assertEquals(listOf("one", "one"), after.taskIds())
        assertEquals(1, after.count)
        assertEquals("unique@2026-04-07", model.completion(model.row("unique", null)!!))
        assertEquals(pending, WidgetPending.prune(pending.associateWith { 10L }, model, 20L).keys)
    }

    @Test fun combinedWorkspacesKeepThePublishedOrderWithoutBorrowingRows() {
        val model = WidgetModel.parse(scoped)!!
        val global = model.rows.single()
        val reordered = model.copy(rows = listOf(global.copy(id = "two"), global, global.copy(id = "one")))
        val config = ViewWidgetConfig(setOf("work", "home", "club"))
        assertEquals(listOf("two", "one", "three"), ViewContent.resolve(config, reordered, emptySet()).taskIds())
        val upcoming = ViewContent.resolve(ViewWidgetConfig(setOf("home", "work", "club"), setOf("/upcoming")), model, emptySet())
        assertEquals(listOf("2026-04-04", "2026-04-05", "2026-04-06"), upcoming.lines.mapNotNull { (it.item as? WidgetModel.Item.Day)?.date })
    }

    @Test fun truncatedListsKeepSourceLinksAndOnlyKnownCounts() {
        val model = WidgetModel.parse(scoped.replace("\"todayCount\":1", "\"todayCount\":63"))!!
        val config = ViewWidgetConfig(setOf("home", "work"))
        val today = ViewContent.resolve(config, model, setOf("one"))
        assertEquals(125, today.count)
        assertEquals(WidgetModel.Item.More(124), today.lines.last().item)
        val mixed = ViewContent.resolve(ViewWidgetConfig(setOf("home", "work"), setOf("/today", "/project/garden")), model, emptySet())
        assertNull(mixed.count)
        assertEquals("/today", mixed.lines.single { it.item is WidgetModel.Item.More }.source.path)
        assertEquals(listOf("one", "two"), mixed.taskIds())
    }

    @Test fun lockedOrMissingPublicationCannotRevealNamesOrRows() {
        val locked = WidgetModel.parse(scoped.replaceFirst("{", "{\"locked\":true,"))!!
        val config = ViewWidgetConfig(null, setOf("/today", "/inbox", "/project/garden", "/views/focus"))
        val result = ViewContent.resolve(config, locked, emptySet())
        assertTrue(result.lines.isEmpty())
        assertNull(result.count)
        val explicit = ViewWidgetConfig(setOf("work"))
        assertEquals(1, ViewContent.resolve(explicit, locked, emptySet()).count)
        val mixed = ViewWidgetConfig(setOf("work"), setOf("/today", "/project/launch"))
        assertNull(ViewContent.resolve(mixed, locked, emptySet()).count)
        assertTrue(locked.pickableWorkspaces().isEmpty())
        assertTrue(locked.forWorkspaces(setOf("work")).pickable().isEmpty())
        assertTrue(ViewContent.resolve(config, null, emptySet()).lines.isEmpty())
    }
}
