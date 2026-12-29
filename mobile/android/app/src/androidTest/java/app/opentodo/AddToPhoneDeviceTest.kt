package app.opentodo

import android.accessibilityservice.AccessibilityServiceInfo
import android.content.ComponentName
import android.view.accessibility.AccessibilityNodeInfo
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * fastest-capture 3.1: the system's own questions for the tile and the widget, refused and
 * accepted as a person would, with the answer the page gets.
 */
@RunWith(AndroidJUnit4::class)
class AddToPhoneDeviceTest {
    private val automation = InstrumentationRegistry.getInstrumentation().uiAutomation
    private val tile = ComponentName(context, AddTaskTileService::class.java).flattenToString()
    private lateinit var server: FakeServer
    private lateinit var scenario: ActivityScenario<MainActivity>

    @Before fun setUp() {
        resetApp()
        shell("cmd statusbar remove-tile $tile")
        // The questions are drawn by the system and the launcher, in windows of their own.
        automation.serviceInfo = automation.serviceInfo.apply { flags = flags or AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS }
        server = FakeServer()
        Prefs(context).server = server.origin
        scenario = ActivityScenario.launch(MainActivity::class.java)
        waitUntil("the app in front") { focused() }
    }

    @After fun tearDown() {
        scenario.close()
        shell("cmd statusbar remove-tile $tile")
        server.shutdown()
    }

    @Test fun theTileIsAddedOnlyWhenThePersonAccepts() {
        assertFalse("refused", ask(AddToPhone.Place.TILE) { press("do not add") })
        assertFalse(tiles().contains("AddTaskTileService"))
        assertTrue("accepted", ask(AddToPhone.Place.TILE) { press("add tile") })
        assertTrue(tiles(), tiles().contains("AddTaskTileService"))
        // Already there: the system answers without a question.
        assertTrue("again", ask(AddToPhone.Place.TILE) {})
    }

    @Test fun theWidgetIsAddedOnlyWhenThePersonAccepts() {
        assertTrue("the launcher can ask", AddToPhone.canPinWidget(context))
        assertFalse("refused", ask(AddToPhone.Place.WIDGET) { press("cancel") })
        assertTrue("accepted", ask(AddToPhone.Place.WIDGET) { press("add to home", "add automatically") })
    }

    private fun tiles() = shell("settings get secure sysui_qs_tiles")

    private fun focused(): Boolean {
        var on = false
        scenario.onActivity { on = it.hasWindowFocus() }
        return on
    }

    /** Asks from the app in front, lets [person] answer the system, and returns what the page is told. */
    private fun ask(place: AddToPhone.Place, person: () -> Unit): Boolean {
        waitUntil("the app in front") { focused() }
        val told = AtomicReference<Boolean>()
        val done = CountDownLatch(1)
        scenario.onActivity { AddToPhone.ask(it, place) { added -> told.set(added); done.countDown() } }
        person()
        assertTrue("an answer for $place", done.await(30, TimeUnit.SECONDS))
        return told.get()
    }

    /** Presses the button of the system's question whose text starts with one of [starts]. */
    private fun press(vararg starts: String) {
        waitUntil("a button ${starts.toList()} (on screen: ${texts()})") {
            val button = nodes().firstOrNull { n -> starts.any { n.text?.toString()?.startsWith(it, ignoreCase = true) == true } }
            generateSequence(button) { it.parent }.firstOrNull { it.isClickable }?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
        }
    }

    private fun texts() = nodes().mapNotNull { it.text }.toList()

    private fun nodes(): Sequence<AccessibilityNodeInfo> = automation.windows.asSequence().mapNotNull { it.root }.flatMap(::all)

    private fun all(node: AccessibilityNodeInfo): Sequence<AccessibilityNodeInfo> = sequence {
        yield(node)
        for (i in 0 until node.childCount) node.getChild(i)?.let { yieldAll(all(it)) }
    }
}
