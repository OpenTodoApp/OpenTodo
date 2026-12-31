package app.opentodo.surfaces

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.opentodo.SurfaceChannel
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore
import app.opentodo.surfaces.list.ListMenu
import app.opentodo.surfaces.list.ListScreen
import app.opentodo.surfaces.list.ListSurface
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The native lists on a device (native-lists-android 2.2, 2.3), over the fixtures the web app
 * writes (mobile/contract/fixtures/list-*.json): Upcoming's week and a day's events, a project's
 * folded section opened through the `fold` intent, and Move to project in the hold menu; the
 * Inbox's Process, a parent's chevron and a section's "+" (native-lists-polish 2.1).
 */
@RunWith(AndroidJUnit4::class)
class ListsUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })
    private val sent = mutableListOf<JSONObject>()
    private val channel = SurfaceChannel().apply { connect { sent += JSONObject(it) } }
    private fun data(name: String) = JSONObject(javaClass.classLoader!!.getResource("fixtures/$name")!!.readText()).getString("data")
    private fun intents() = sent.filter { it.optString("kind") == "intent" && it.optString("name") == "task" }.map { it.getJSONObject("args") }

    private var inputMode: androidx.compose.ui.input.InputModeManager? = null

    private fun show(route: String, fixture: String): ListSurface {
        val surface = ListSurface(route).apply { attach(channel) }
        surface.start()
        compose.setContent {
            inputMode = androidx.compose.ui.platform.LocalInputModeManager.current
            ProvideKit(theme, systemDark = false) { ListScreen(surface, 64.dp) }
        }
        compose.runOnIdle { surface.received(JSONObject(data(fixture))) }
        compose.waitForIdle()
        return surface
    }

    @Test
    fun upcomingShowsItsWeekAndADaysEvents() {
        show("/upcoming", "list-upcoming.json")
        val sub = sent.first { it.optString("kind") == "subscribe" }
        assertEquals("list", sub.getString("name"))
        assertEquals("/upcoming", sub.getJSONObject("args").getString("route"))
        // Each day is named by its weekday, its date and its tasks; a day without tasks says so (calm-mobile).
        compose.onNodeWithContentDescription("2 tasks", substring = true).assertIsDisplayed().performClick()
        // Once the list has scrolled, the week also stays pinned under the header: either copy will do.
        compose.onAllNodesWithContentDescription("Sat", substring = true).onFirst().performClick()
        compose.onAllNodesWithText("Nothing planned").onFirst().assertIsDisplayed()
        compose.onNodeWithText("Dentist").assertIsDisplayed()
        compose.onNodeWithText("09:00–10:00").assertIsDisplayed()
    }

    @Test
    fun aFoldedSectionOpensAtOnceAndTheFoldGoesToTheWebApp() {
        show("/project/home", "list-project.json")
        compose.onNodeWithText("Moving checklist").assertIsDisplayed()
        assertTrue(compose.onAllNodesWithTextCount("Water the plants") == 0)
        // The heading reads as the web heading does, and offers to unfold (3.2's TalkBack check).
        val heading = compose.onNodeWithContentDescription("Later, 1 open task").fetchSemanticsNode()
        assertTrue(heading.config.contains(androidx.compose.ui.semantics.SemanticsActions.Expand))
        compose.onNodeWithContentDescription("Later, ", substring = true).performClick()
        compose.waitForIdle()
        compose.onNodeWithText("Water the plants").assertIsDisplayed()
        val fold = intents().last()
        assertEquals("fold", fold.getString("action"))
        assertEquals("section:s-later", fold.getString("section"))
        assertEquals(true, fold.getBoolean("open"))
        assertEquals("/project/home", fold.getString("route"))
    }

    /** A hardware keyboard on a focused row (native-tablet-android D4): Space completes, Delete deletes. */
    @OptIn(ExperimentalTestApi::class, androidx.compose.ui.ExperimentalComposeUiApi::class)
    @Test
    fun aFocusedRowTakesSpaceAndDelete() {
        val surface = show("/project/home", "list-project.json")
        // A hardware keyboard leaves touch mode, where a row can take the focus.
        compose.runOnIdle { inputMode!!.requestInputMode(androidx.compose.ui.input.InputMode.Keyboard) }
        val row = surface.view!!.sections.first().rows.first()
        val node = compose.onNodeWithContentDescription(row.a11y, substring = true)
        node.requestFocus()
        node.performKeyInput { pressKey(Key.Spacebar) }
        compose.waitForIdle()
        assertEquals(row.actions.first { it.id == "complete" }.task.toJson().toString(), intents().last().toString())
        val next = surface.view!!.sections.first().rows.first { it.id != row.id && it.actions.any { a -> a.id == "delete" } }
        val other = compose.onNodeWithContentDescription(next.a11y, substring = true)
        other.requestFocus()
        other.performKeyInput { pressKey(Key.Delete) }
        compose.waitForIdle()
        assertEquals(next.actions.first { it.id == "delete" }.task.toJson().toString(), intents().last().toString())
    }

    @Test
    fun theHoldMenuMovesToAProject() {
        val surface = show("/project/home", "list-project.json")
        // The hold opens the row's menu (the gesture itself: ListScreenUiTest and the device check).
        val row = surface.view!!.sections.first().rows.first()
        compose.runOnIdle { surface.openMenu(ListMenu.Row(row, "section:")) }
        compose.waitForIdle()
        compose.onNodeWithText("Move to project").performClick()
        compose.waitForIdle()
        val move = intents().last()
        assertEquals("sheet", move.getString("action"))
        assertEquals("move", move.getString("sheet"))
        assertEquals("call", move.getJSONArray("ids").getString(0))
    }

    @Test
    fun theInboxProcessesFromItsHeader() {
        show("/inbox", "list-inbox.json")
        compose.onNodeWithText("Process").assertIsDisplayed().performClick()
        compose.waitForIdle()
        val nav = sent.last { it.optString("kind") == "intent" && it.optString("name") == "navigate" }
        assertEquals("/triage", nav.getJSONObject("args").getString("route"))
    }

    /** A project's notes after its tasks (project-notes-native D1): drawn plain by this version, a tap opens the note. */
    @Test
    fun aProjectsNotesShowAfterItsTasksAndOpenTheNote() {
        show("/project/home", "list-project-notes.json")
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Show all (7)"))
        compose.onNodeWithText("Note · 2 h ago").assertIsDisplayed()
        compose.onNodeWithText("Questions for the movers").assertIsDisplayed().performClick()
        compose.waitForIdle()
        val nav = sent.last { it.optString("kind") == "intent" && it.optString("name") == "navigate" }
        assertEquals("/notes/n-movers", nav.getJSONObject("args").getString("route"))
    }

    @Test
    fun aParentsChevronFoldsItsSubtasksAndASectionsPlusAddsToIt() {
        val surface = show("/project/home", "list-project.json")
        var added: String? = null
        surface.addWanted = { added = it }
        val subtask = surface.view!!.sections[0].rows[1].title
        compose.onNodeWithText(subtask).assertIsDisplayed()
        compose.onNodeWithContentDescription("Collapse subtasks").performClick()
        compose.waitForIdle()
        assertEquals(0, compose.onAllNodesWithTextCount(subtask))
        compose.onNodeWithContentDescription("Expand subtasks").assertIsDisplayed()
        val fold = intents().last()
        assertEquals("fold-row", fold.getString("action"))
        assertEquals(false, fold.getBoolean("open"))
        compose.onNodeWithContentDescription("Add a task to Later").performClick()
        assertEquals("section:s-later", added)
    }

    private fun androidx.compose.ui.test.junit4.ComposeContentTestRule.onAllNodesWithTextCount(text: String): Int =
        onAllNodes(androidx.compose.ui.test.hasText(text)).fetchSemanticsNodes().size
}
