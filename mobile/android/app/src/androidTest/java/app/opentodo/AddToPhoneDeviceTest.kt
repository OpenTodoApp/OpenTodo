package app.opentodo

import android.accessibilityservice.AccessibilityServiceInfo
import android.content.ComponentName
import android.os.SystemClock
import android.util.Log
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
        assertFalse("refused", ask(AddToPhone.Place.TILE, "do not add"))
        assertFalse(tiles().contains("AddTaskTileService"))
        assertTrue("accepted", ask(AddToPhone.Place.TILE, "add tile"))
        // The system answers a moment before it writes the list down.
        waitUntil("the tile in the list") { tiles().contains("AddTaskTileService") }
        // Already there: the system answers without a question.
        assertTrue("again", ask(AddToPhone.Place.TILE))
    }

    @Test fun theWidgetIsAddedOnlyWhenThePersonAccepts() {
        assertTrue("the launcher can ask", AddToPhone.canPinWidget(context))
        assertFalse("refused", ask(AddToPhone.Place.WIDGET, "cancel"))
        assertTrue("accepted", ask(AddToPhone.Place.WIDGET, "add to home", "add automatically"))
    }

    private fun tiles() = shell("settings get secure sysui_qs_tiles")

    private fun focused(): Boolean {
        var on = false
        scenario.onActivity { on = it.hasWindowFocus() }
        return on
    }

    /**
     * Asks from the app in front, presses the button of the system's question whose text starts
     * with one of [starts] (none: no question is expected) and returns what the page is told.
     *
     * These tests run first, while the emulator is still busy starting: the launcher may then show
     * no question, or a change of configuration may open the app's screen again. The page hears
     * "not added", and the person presses again; so does this, and says what it saw if none comes.
     */
    private fun ask(place: AddToPhone.Place, vararg starts: String): Boolean {
        val missed = mutableListOf<String>()
        repeat(3) {
            waitUntil("the app in front") { focused() }
            val told = AtomicReference<Boolean>()
            val done = CountDownLatch(1)
            val from = SystemClock.elapsedRealtime()
            scenario.onActivity { AddToPhone.ask(it, place) { added -> told.set(added); done.countDown() } }
            if (starts.isEmpty() || pressed(starts, done)) {
                assertTrue("an answer for $place", done.await(30, TimeUnit.SECONDS))
                return told.get()
            }
            missed += "told ${told.get()} after ${SystemClock.elapsedRealtime() - from} ms, on screen ${texts()}"
            Log.w("AddToPhoneDeviceTest", "no question for $place: ${missed.last()}")
        }
        throw AssertionError("no question for $place with a button ${starts.toList()}: $missed")
    }

    /** False when the page got its answer, or the time passed, without the button on screen. */
    private fun pressed(starts: Array<out String>, done: CountDownLatch): Boolean {
        val deadline = SystemClock.elapsedRealtime() + 20_000
        while (SystemClock.elapsedRealtime() < deadline) {
            val button = nodes().firstOrNull { n -> starts.any { n.text?.toString()?.startsWith(it, ignoreCase = true) == true } }
            if (generateSequence(button) { it.parent }.firstOrNull { it.isClickable }?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true) return true
            if (done.await(100, TimeUnit.MILLISECONDS)) return false
        }
        return false
    }

    private fun texts() = nodes().mapNotNull { it.text }.toList()

    private fun nodes(): Sequence<AccessibilityNodeInfo> = automation.windows.asSequence().mapNotNull { it.root }.flatMap(::all)

    private fun all(node: AccessibilityNodeInfo): Sequence<AccessibilityNodeInfo> = sequence {
        yield(node)
        for (i in 0 until node.childCount) node.getChild(i)?.let { yieldAll(all(it)) }
    }
}
