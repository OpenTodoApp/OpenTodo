package app.opentodo

import android.accessibilityservice.AccessibilityServiceInfo
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.SystemClock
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
        // The system learns of a new app's widgets from a broadcast. This test runs seconds after the
        // install, and until then the system refuses to ask.
        waitUntil("the widget known to the system", 60_000) {
            AppWidgetManager.getInstance(context).getInstalledProvidersForPackage(context.packageName, null)
                .any { it.provider.className == QuickAddWidget::class.java.name }
        }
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
     */
    private fun ask(place: AddToPhone.Place, vararg starts: String): Boolean {
        repeat(ASKS) {
            waitUntil("the app in front") { focused() }
            val told = AtomicReference<Boolean>()
            val done = CountDownLatch(1)
            lateinit var asker: MainActivity
            scenario.onActivity { asker = it; AddToPhone.ask(it, place) { added -> told.set(added); done.countDown() } }
            if (starts.isEmpty() || pressed(starts, done)) {
                assertTrue("an answer for $place", done.await(30, TimeUnit.SECONDS))
                if (told.get() || !asker.isDestroyed) return told.get()
            } else if (!asker.isDestroyed) {
                throw AssertionError("no question for $place with a button ${starts.toList()}: told ${told.get()}, on screen ${texts()}")
            }
            // Seconds after it starts, the system takes its colours from the wallpaper and opens every
            // screen again. The screen that asked is gone and with it the answer: the new one asks.
            waitUntil("the lost question closed") {
                if (!focused()) click(REFUSALS)
                focused()
            }
        }
        throw AssertionError("the app was opened again during each of $ASKS questions for $place")
    }

    /** False when the page got its answer, or the time passed, without the button on screen. */
    private fun pressed(starts: Array<out String>, done: CountDownLatch): Boolean {
        val deadline = SystemClock.elapsedRealtime() + 20_000
        while (SystemClock.elapsedRealtime() < deadline) {
            if (click(starts)) return true
            if (done.await(100, TimeUnit.MILLISECONDS)) return false
        }
        return false
    }

    private fun click(starts: Array<out String>): Boolean {
        val button = nodes().firstOrNull { n -> starts.any { n.text?.toString()?.startsWith(it, ignoreCase = true) == true } }
        return generateSequence(button) { it.parent }.firstOrNull { it.isClickable }?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
    }

    private fun texts() = nodes().mapNotNull { it.text }.toList()

    private fun nodes(): Sequence<AccessibilityNodeInfo> = automation.windows.asSequence().mapNotNull { it.root }.flatMap(::all)

    private fun all(node: AccessibilityNodeInfo): Sequence<AccessibilityNodeInfo> = sequence {
        yield(node)
        for (i in 0 until node.childCount) node.getChild(i)?.let { yieldAll(all(it)) }
    }

    private companion object {
        const val ASKS = 3
        val REFUSALS = arrayOf("do not add", "cancel")
    }
}
