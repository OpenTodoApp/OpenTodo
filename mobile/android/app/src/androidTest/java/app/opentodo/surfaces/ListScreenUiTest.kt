package app.opentodo.surfaces

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.unit.Density
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipe
import androidx.compose.ui.test.swipeRight
import androidx.compose.ui.test.swipeLeft
import androidx.compose.ui.test.longClick
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.opentodo.SurfaceChannel
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore
import app.opentodo.surfaces.list.ListScreen
import app.opentodo.surfaces.list.ListSurface
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The native Today on a device (native-today-android 2.1, 2.2), over the seeded day the web app
 * writes (mobile/contract/fixtures/today-seeded.json), against a channel that records what it
 * sends: each part drawn in the phone's order, and each interaction sending the intent the view
 * prepared.
 */
@RunWith(AndroidJUnit4::class)
class ListScreenUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })
    private val sent = mutableListOf<JSONObject>()
    private val channel = SurfaceChannel().apply { connect { sent += JSONObject(it) } }
    private val surface = ListSurface().apply { attach(channel) }
    private val seeded = JSONObject(javaClass.classLoader!!.getResource("fixtures/today-seeded.json")!!.readText()).getString("data")

    private fun intents(name: String) = sent.filter { it.optString("kind") == "intent" && it.optString("name") == name }
    private fun checkNamed(label: String) = SemanticsMatcher("the check named $label") { it.config.getOrNull(SemanticsActions.OnClick)?.label == label }

    private fun show(scale: Float = 1f, search: (() -> Unit)? = null) {
        surface.start()
        compose.setContent {
            val d = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(d.density, scale)) {
                ProvideKit(theme, systemDark = false) { ListScreen(surface, 64.dp, search = search) }
            }
        }
        compose.runOnIdle { surface.received(JSONObject(seeded)) }
        compose.waitForIdle()
    }

    /** The web app's answer to the last intent named [name]. */
    private fun answer(name: String, data: JSONObject?) {
        val id = intents(name).last().getString("id")
        val m = JSONObject().put("v", 2).put("id", id).put("kind", "answer")
        if (data != null) m.put("data", data) else m.put("error", JSONObject().put("code", "not-found"))
        compose.runOnIdle { channel.receive(m.toString()) }
        compose.waitForIdle()
    }

    @Test
    fun drawsTheSeededDayAndSubscribes() {
        show()
        assertEquals("today", sent.first { it.optString("kind") == "subscribe" }.getString("name"))
        compose.onNodeWithContentDescription("Earlier, ", substring = true).assertIsDisplayed()
        compose.onNodeWithContentDescription("Überweisung «Miete», Oct 20, 1/2, Zuhause, Priority 2", substring = true).assertIsDisplayed()
        compose.onNodeWithText("Close the day").assertExists()
    }

    @Test
    fun searchSitsBesideTheMenuOnlyWhenTheFrameGivesIt() {
        var searched = 0
        show(search = { searched++ })
        compose.onNodeWithContentDescription("Open menu").assertExists()
        compose.onNodeWithContentDescription("Search").assertExists().performClick()
        compose.waitForIdle()
        assertEquals(1, searched)
    }

    @Test
    fun noSearchInTheHeaderWithoutIt() {
        show()
        compose.onNodeWithContentDescription("Search").assertDoesNotExist()
    }

    @Test
    fun theCheckCompletesTheRowLeavesAndUndoSendsTheToken() {
        show()
        compose.onAllNodes(checkNamed("Complete"))[1].performClick()
        compose.waitForIdle()
        val task = intents("task").single().getJSONObject("args")
        assertEquals("complete", task.getString("action"))
        assertEquals("call", task.getJSONArray("ids").getString(0))
        // The row leaves at once (the overlay), before the web app's next view.
        compose.onNodeWithContentDescription("Call the plumber ☎, Today", substring = true).assertDoesNotExist()
        answer("task", JSONObject().put("status", "applied").put("undo", "u-1").put("message", "Completed"))
        compose.onNodeWithText("Completed").assertIsDisplayed()
        compose.onNodeWithText("Undo").performClick()
        compose.waitForIdle()
        assertEquals("u-1", intents("undo").single().getJSONObject("args").getString("token"))
    }

    @Test
    fun aRefusedIntentBringsTheRowBack() {
        show()
        compose.onAllNodes(checkNamed("Complete"))[1].performClick()
        compose.waitForIdle()
        compose.onNodeWithContentDescription("Call the plumber ☎, Today", substring = true).assertDoesNotExist()
        answer("task", null)
        compose.onNodeWithContentDescription("Call the plumber ☎, Today", substring = true).assertIsDisplayed()
    }

    @Test
    fun customSwipesStayNativeAndOnlyRunOnReleaseOrPick() {
        show()
        val data = JSONObject(seeded)
        val rows = data.getJSONArray("sections").getJSONObject(1).getJSONArray("rows")
        val task = (0 until rows.length()).map(rows::getJSONObject).first { it.getString("title") == "Water the plants" }
        task.put("swipeRight", JSONObject("""{"more":[]}"""))
        task.put("swipeLeft", JSONObject("""{"primary":{"id":"tomorrow","label":"Tomorrow","action":"swipe-tomorrow"},"more":[{"id":"labels","label":"Change labels","action":"sheet","sheet":"labels"}]}"""))
        compose.runOnIdle { surface.received(data) }
        val row = compose.onNodeWithContentDescription("Water the plants", substring = true)
        row.performTouchInput { swipeRight() }
        row.performTouchInput { down(centerRight); moveTo(centerLeft); cancel() }
        compose.waitForIdle()
        assertTrue(intents("task").isEmpty())
        row.performTouchInput { swipe(center, center - Offset(80.dp.toPx(), 0f), 250) }
        compose.onNodeWithText("Change labels").performClick()
        compose.waitForIdle()
        assertEquals("labels", intents("task").single().getJSONObject("args").getString("sheet"))
        row.performTouchInput { swipeLeft() }
        compose.waitForIdle()
        val args = intents("task").last().getJSONObject("args")
        assertEquals("swipe-tomorrow", args.getString("action"))
        assertEquals(task.getString("id"), args.getJSONArray("ids").getString(0))
    }

    @Test
    fun swipingWithBothSidesOffDoesNotOpenTheTask() {
        show()
        val data = JSONObject(seeded)
        val task = data.getJSONArray("sections").getJSONObject(1).getJSONArray("rows").getJSONObject(1)
        for (side in listOf("swipeLeft", "swipeRight")) task.put(side, JSONObject("""{"more":[]}"""))
        compose.runOnIdle { surface.received(data) }
        val row = compose.onNodeWithContentDescription("Water the plants", substring = true)
        row.performTouchInput { swipeLeft() }
        row.performTouchInput { swipeRight() }
        compose.waitForIdle()
        assertTrue(intents("task").isEmpty())
        assertTrue(intents("navigate").isEmpty())

        row.performTouchInput { down(center); up() }
        compose.waitForIdle()
        assertEquals(task.getString("route"), intents("navigate").single().getJSONObject("args").getString("route"))
    }

    @Test
    fun swipingWhileSelectingDoesNotToggleTheRow() {
        show()
        val data = JSONObject(seeded).put("select", JSONObject("""{"title":"{count} selected","done":"Done","actions":[]}"""))
        compose.runOnIdle {
            surface.received(data)
            surface.select(true)
            surface.tick("plain")
        }
        val row = compose.onNodeWithContentDescription("Water the plants", substring = true)
        row.performTouchInput { swipeLeft() }
        compose.waitForIdle()
        assertEquals(setOf("plain"), surface.ticked)
        assertTrue(intents("task").isEmpty())
        assertTrue(intents("navigate").isEmpty())

        row.performTouchInput { down(center); up() }
        compose.waitForIdle()
        assertEquals(emptySet<String>(), surface.ticked)
    }

    @Test
    fun fullSwipeWithDeleteFirstNeedsAnExplicitTap() {
        show()
        val data = JSONObject(seeded)
        val rows = data.getJSONArray("sections").getJSONObject(1).getJSONArray("rows")
        val task = (0 until rows.length()).map(rows::getJSONObject).first { it.getString("title") == "Water the plants" }
        task.put("swipeRight", JSONObject("""{"primary":{"id":"delete","label":"Confirm trash","action":"delete","destructive":true},"more":[]}"""))
        compose.runOnIdle { surface.received(data) }
        compose.onNodeWithContentDescription("Water the plants", substring = true).performTouchInput { swipeRight() }
        compose.waitForIdle()
        assertTrue(intents("task").isEmpty())
        compose.onNodeWithText("Confirm trash").performClick()
        compose.waitForIdle()
        assertEquals("delete", intents("task").single().getJSONObject("args").getString("action"))
    }

    @Test
    fun swipesHoldTapAndTheMenuSendTheirIntents() {
        show()
        val row = compose.onNodeWithContentDescription("Water the plants", substring = true)
        row.performTouchInput { swipeLeft() }
        compose.waitForIdle()
        assertEquals("sheet", intents("task").last().getJSONObject("args").getString("action"))
        assertEquals("date", intents("task").last().getJSONObject("args").getString("sheet"))

        row.performTouchInput { swipeRight() }
        compose.waitForIdle()
        assertEquals("complete", intents("task").last().getJSONObject("args").getString("action"))

        compose.onNodeWithContentDescription("Call the plumber ☎, Today", substring = true).performClick()
        compose.waitForIdle()
        assertEquals("/task/call", intents("navigate").single().getJSONObject("args").getString("route"))

        // Back closes a sheet first, and it is gone (3.2: it stayed open under the page).
        compose.onNodeWithContentDescription("More actions").performClick()
        compose.waitForIdle()
        assertTrue(surface.closeMenu())
        compose.onNodeWithText("Select").assertDoesNotExist()
        compose.onNodeWithContentDescription("More actions").performClick()
        compose.onNodeWithText("Select").performClick()
        compose.waitForIdle()
        val select = intents("task").last().getJSONObject("args")
        assertEquals("select", select.getString("sheet"))
        assertEquals("today", select.getString("view"))
        assertTrue(sent.none { it.optString("kind") == "unsubscribe" })
    }

    /** android-list-drag: a hold then a move drops the row where the line shows; a hold alone opens its menu. */
    @Test
    fun aHeldRowDropsUnderTheRowItIsMovedOver() {
        show()
        val call = compose.onNodeWithContentDescription("Call the plumber ☎, Today", substring = true)
        val water = compose.onNodeWithContentDescription("Water the plants", substring = true).fetchSemanticsNode().boundsInRoot
        val from = call.fetchSemanticsNode().boundsInRoot
        call.performTouchInput { down(center) }
        // The hold: the long press fires on the clock, before the finger moves.
        compose.mainClock.advanceTimeBy(1_000)
        compose.waitForIdle()
        call.performTouchInput {
            advanceEventTime(1_000)
            // Down to the lower half of the next row, in steps, as a finger moves.
            val by = water.bottom - water.height / 4 - from.center.y
            repeat(8) { moveBy(Offset(0f, by / 8), delayMillis = 16) }
        }
        compose.waitForIdle()
        call.performTouchInput { up() }
        compose.waitForIdle()
        val drop = intents("task").last().getJSONObject("args")
        assertEquals("reorder", drop.getString("action"))
        assertEquals("call", drop.getJSONArray("ids").getString(0))
        assertEquals("plain", drop.getString("before"))

        // A hold and a release where it was: the row's menu, nothing written.
        val writes = intents("task").size
        compose.onNodeWithContentDescription("Water the plants", substring = true).performTouchInput { longClick() }
        compose.waitForIdle()
        assertEquals(writes, intents("task").size)
        assertTrue(surface.closeMenu())
    }

    /** 2.5: the screen reader reads each row by its name and offers the view's actions; tiles and cards are buttons with their summaries. */
    @Test
    fun theSemanticsTreeCarriesTheViewsWordsAndActions() {
        show(scale = 2f)
        // At 200% the tiles stack and the rows start below the fold: the list scrolls to the row, as a screen reader does.
        compose.onNode(hasScrollAction()).performScrollToNode(hasContentDescription("Call the plumber ☎, Today", substring = true))
        val row = compose.onNodeWithContentDescription("Call the plumber ☎, Today", substring = true).fetchSemanticsNode()
        val labels = row.config[SemanticsActions.CustomActions].map { it.label }
        assertEquals(listOf("Complete", "Schedule…", "Tomorrow", "Priority 2", "Priority 3", "No priority", "Move up", "Move down", "Move to project", "More actions…", "Move to Trash"), labels)
        // A custom action sends what the view prepared, as the menu does.
        compose.runOnIdle { row.config[SemanticsActions.CustomActions].first { it.label == "Schedule…" }.action() }
        compose.waitForIdle()
        assertEquals("date", intents("task").last().getJSONObject("args").getString("sheet"))

        for (name in listOf("Up next, 09:30, Call the plumber ☎", "Done today, 1/3", "Close the day")) {
            // At 200% the end card is below the fold: the list scrolls to it as a screen reader does.
            compose.onNode(hasScrollAction()).performScrollToNode(hasContentDescription(name, substring = true))
            val n = compose.onNodeWithContentDescription(name, substring = true).fetchSemanticsNode()
            assertEquals(name, Role.Button, n.config.getOrNull(SemanticsProperties.Role))
        }
        compose.onNode(hasScrollAction()).performScrollToNode(hasContentDescription("Überweisung «Miete»", substring = true))
        // The headings come before their rows in the order of focus.
        val earlier = compose.onNodeWithContentDescription("Earlier, ", substring = true).fetchSemanticsNode()
        val rent = compose.onNodeWithContentDescription("Überweisung «Miete»", substring = true).fetchSemanticsNode()
        assertTrue(earlier.boundsInRoot.top < rent.boundsInRoot.top)
    }
}
