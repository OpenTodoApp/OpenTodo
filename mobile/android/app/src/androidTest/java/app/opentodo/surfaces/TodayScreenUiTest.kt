package app.opentodo.surfaces

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeRight
import androidx.compose.ui.test.swipeLeft
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.opentodo.SurfaceChannel
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore
import app.opentodo.surfaces.today.TodayScreen
import app.opentodo.surfaces.today.TodaySurface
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
class TodayScreenUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })
    private val sent = mutableListOf<JSONObject>()
    private val channel = SurfaceChannel().apply { connect { sent += JSONObject(it) } }
    private val surface = TodaySurface().apply { attach(channel) }
    private val seeded = JSONObject(javaClass.classLoader!!.getResource("fixtures/today-seeded.json")!!.readText()).getString("data")

    private fun intents(name: String) = sent.filter { it.optString("kind") == "intent" && it.optString("name") == name }
    private fun checkNamed(label: String) = SemanticsMatcher("the check named $label") { it.config.getOrNull(SemanticsActions.OnClick)?.label == label }

    private fun show() {
        surface.start()
        compose.setContent { ProvideKit(theme, systemDark = false) { TodayScreen(surface, 64.dp) } }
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
        compose.onNodeWithText("Earlier").assertIsDisplayed()
        compose.onNodeWithContentDescription("Überweisung «Miete», Oct 20, 1/2, Zuhause, Priority 2", substring = true).assertIsDisplayed()
        compose.onNodeWithText("Close the day").assertExists()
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
        compose.onNodeWithText("Call the plumber ☎").assertDoesNotExist()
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
        compose.onNodeWithText("Call the plumber ☎").assertDoesNotExist()
        answer("task", null)
        compose.onNodeWithText("Call the plumber ☎").assertIsDisplayed()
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

        compose.onNodeWithContentDescription("Call the plumber ☎", substring = true).performClick()
        compose.waitForIdle()
        assertEquals("/task/call", intents("navigate").single().getJSONObject("args").getString("route"))

        compose.onNodeWithContentDescription("More actions").performClick()
        compose.onNodeWithText("Select").performClick()
        compose.waitForIdle()
        val select = intents("task").last().getJSONObject("args")
        assertEquals("select", select.getString("sheet"))
        assertEquals("today", select.getString("view"))
        assertTrue(sent.none { it.optString("kind") == "unsubscribe" })
    }
}
