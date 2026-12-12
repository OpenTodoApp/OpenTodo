package app.opentodo

import android.graphics.Color
import android.graphics.Rect
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.RemoteViews
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.activity.ComponentActivity
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class WidgetMenuAnchorTest {
    @get:Rule val compose = createEmptyComposeRule()

    @Test fun widgetClickAnchorsTheMenuAndLeavesTheHostUndimmed() {
        val automation = InstrumentationRegistry.getInstrumentation().uiAutomation
        val anchor = Rect()
        val density = context.resources.displayMetrics.density
        fun dp(value: Int) = (value * density + 0.5f).toInt()

        ActivityScenario.launch(ComponentActivity::class.java).use { scenario ->
            lateinit var button: View
            scenario.onActivity { activity ->
                val host = FrameLayout(activity).apply { setBackgroundColor(Color.rgb(144, 178, 205)) }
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
            automation.waitForIdle(300, 5_000)
            val before = automation.takeScreenshot()
            val sampleX = dp(12)
            val sampleY = before.height * 3 / 4
            val background = before.getPixel(sampleX, sampleY)
            before.recycle()
            // The framework handles the click and supplies the source bounds in its fill-in intent.
            scenario.onActivity { button.performClick() }
            val refresh = context.getString(R.string.widget_menu_refresh)
            val actions = compose.onAllNodes(hasText(refresh) and hasClickAction())
            compose.waitUntil(20_000) { actions.fetchSemanticsNodes().isNotEmpty() }
            val row = actions[0].fetchSemanticsNode().boundsInWindow
            automation.waitForIdle(300, 5_000)
            val after = automation.takeScreenshot()
            val outside = after.getPixel(sampleX, sampleY)
            after.recycle()
            assertTrue("button $anchor, Refresh row $row", kotlin.math.abs(row.right - anchor.right) <= dp(4)
                && row.top >= anchor.bottom && row.top <= anchor.bottom + dp(100))
            assertEquals("the screen outside the menu keeps the host's color", background, outside)
            shell("input tap $sampleX $sampleY")
            waitUntil("the outside tap returns to the widget") {
                var focused = false
                scenario.onActivity { focused = it.hasWindowFocus() }
                focused
            }
        }
    }
}
