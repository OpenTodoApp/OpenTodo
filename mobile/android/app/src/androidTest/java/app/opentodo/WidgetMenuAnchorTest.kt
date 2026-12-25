package app.opentodo

import android.graphics.Color
import android.graphics.Rect
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.RemoteViews
import androidx.activity.ComponentActivity
import androidx.compose.ui.geometry.Rect as MenuBounds
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class WidgetMenuAnchorTest {
    @get:Rule val compose = createEmptyComposeRule()

    private fun dp(value: Int) = (value * context.resources.displayMetrics.density + 0.5f).toInt()

    @Test fun widgetClickAnchorsTheMenuAndLeavesTheHostUndimmed() = withMenu {
        shell("input tap ${dp(12)} ${it.center.y.toInt()}")
    }

    @Test fun backDismissesInPlace() = withMenu { shell("input keyevent BACK") }

    @Test fun refreshDismissesInPlaceAndRequestsAnUpdate() {
        val prefs = Prefs(context)
        val previous = prefs.server
        val server = FakeServer()
        try {
            server.rootPage = "<script>window.opentodoShell.backgroundDone()</script>"
            prefs.server = server.origin
            withMenu { refresh ->
                shell("input tap ${refresh.center.x.toInt()} ${refresh.center.y.toInt()}")
            }
            assertEquals("/", server.waitForPath("/"))
        } finally {
            prefs.server = previous
            server.shutdown()
        }
    }

    private fun withMenu(dismiss: (MenuBounds) -> Unit) {
        val automation = InstrumentationRegistry.getInstrumentation().uiAutomation
        val anchor = Rect()
        val background = Color.rgb(144, 178, 205)

        ActivityScenario.launch(ComponentActivity::class.java).use { scenario ->
            lateinit var button: View
            scenario.onActivity { activity ->
                val host = FrameLayout(activity).apply { setBackgroundColor(background) }
                activity.setContentView(host)
                val widget = RemoteViews(context.packageName, R.layout.widget_today)
                widget.setOnClickPendingIntent(R.id.more, WidgetMenuActivity.pending(context, 42, "Today", "/today"))
                host.addView(widget.apply(activity, host), FrameLayout.LayoutParams(dp(260), dp(100), Gravity.TOP or Gravity.RIGHT).apply {
                    topMargin = dp(32)
                    rightMargin = dp(24)
                })
                button = host.findViewById(R.id.more)
            }
            waitUntil("the widget button is on screen") {
                scenario.onActivity { activity ->
                    if (activity.hasWindowFocus() && button.isLaidOut) {
                        val location = IntArray(2)
                        button.getLocationOnScreen(location)
                        anchor.set(location[0], location[1], location[0] + button.width, location[1] + button.height)
                    }
                }
                !anchor.isEmpty
            }
            val sampleX = dp(12)
            fun hostPixel(): Int {
                val frame = automation.takeScreenshot()
                return try { frame.getPixel(sampleX, frame.height * 3 / 4) } finally { frame.recycle() }
            }
            waitUntil("the host has drawn its background") { hostPixel() == background }
            // The framework handles the click and supplies the source bounds in its fill-in intent.
            scenario.onActivity { button.performClick() }
            val refresh = context.getString(R.string.widget_menu_refresh)
            val actions = compose.onAllNodes(hasText(refresh) and hasClickAction())
            compose.waitUntil(20_000) { actions.fetchSemanticsNodes().isNotEmpty() }
            val row = actions[0].fetchSemanticsNode().boundsInWindow
            automation.waitForIdle(300, 5_000)
            assertTrue("button $anchor, Refresh row $row", kotlin.math.abs(row.right - anchor.right) <= dp(4)
                && row.top >= anchor.bottom && row.top <= anchor.bottom + dp(100))
            assertEquals("the screen outside the menu keeps the host's color", background, hostPixel())

            val open = context.getString(R.string.widget_menu_open)
            val last = compose.onNode(hasText(open) and hasClickAction()).fetchSemanticsNode().boundsInWindow
            val margin = dp(12)
            val x = last.right.toInt() - margin
            val edge = last.bottom.toInt()
            // The first composition measures the card while it is still transparent.
            var panel = background
            waitUntil("the last row has been painted") {
                val frame = automation.takeScreenshot()
                panel = frame.getPixel(x, edge - margin)
                frame.recycle()
                panel != background
            }
            dismiss(row)
            // The window can still be moving after the host regains focus. A sliding panel
            // paints its background below the last row before leaving the screen.
            waitUntil("the menu disappears in place") {
                val frame = automation.takeScreenshot()
                try {
                    assertNotEquals("the menu slid below its button", panel, frame.getPixel(x, edge + margin))
                    frame.getPixel(x, edge - margin) == background
                } finally {
                    frame.recycle()
                }
            }
            waitUntil("dismissal returns to the widget") {
                var focused = false
                scenario.onActivity { focused = it.hasWindowFocus() }
                focused
            }
        }
    }
}
