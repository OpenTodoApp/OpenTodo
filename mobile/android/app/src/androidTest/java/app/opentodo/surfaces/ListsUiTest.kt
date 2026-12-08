package app.opentodo.surfaces

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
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
 * folded section opened through the `fold` intent, and Move to project in the hold menu.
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

    private fun show(route: String, fixture: String): ListSurface {
        val surface = ListSurface(route).apply { attach(channel) }
        surface.start()
        compose.setContent { ProvideKit(theme, systemDark = false) { ListScreen(surface, 64.dp) } }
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
        // Each pill is named by its weekday, its date and its tasks; a day without tasks cannot be chosen.
        compose.onNodeWithContentDescription("2 tasks", substring = true).assertIsDisplayed().performClick()
        compose.onNodeWithContentDescription("Sat", substring = true).assertIsNotEnabled()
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
        assertEquals("s-later", fold.getString("section"))
        assertEquals(true, fold.getBoolean("open"))
        assertEquals("/project/home", fold.getString("route"))
    }

    @Test
    fun theHoldMenuMovesToAProject() {
        val surface = show("/project/home", "list-project.json")
        // The hold opens the row's menu (the gesture itself: ListScreenUiTest and the device check).
        val row = surface.view!!.sections.first().rows.first()
        compose.runOnIdle { surface.openMenu(ListMenu.Row(row, "none")) }
        compose.waitForIdle()
        compose.onNodeWithText("Move to project").performClick()
        compose.waitForIdle()
        val move = intents().last()
        assertEquals("sheet", move.getString("action"))
        assertEquals("move", move.getString("sheet"))
        assertEquals("call", move.getJSONArray("ids").getString(0))
    }

    private fun androidx.compose.ui.test.junit4.ComposeContentTestRule.onAllNodesWithTextCount(text: String): Int =
        onAllNodes(androidx.compose.ui.test.hasText(text)).fetchSemanticsNodes().size
}
