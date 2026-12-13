package app.opentodo.kit

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.text.BasicText
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeDown
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** The sheet's drag threshold on a device (native-kit task 3.4, web-app "A bottom sheet is dragged away"). */
@RunWith(AndroidJUnit4::class)
class SheetUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })

    private fun dragged(dp: Float, ms: Long, dismissible: Boolean = true): Int {
        var closed = 0
        compose.setContent {
            ProvideKit(theme, systemDark = false) {
                Box(Modifier.fillMaxSize()) {
                    Sheet({ closed++ }, dismissible = dismissible, header = { BasicText("Header", Modifier.testTag("header").height(48.dp)) }) {
                        BasicText("Body", Modifier.height(200.dp))
                    }
                }
            }
        }
        val px = dp * compose.density.density
        compose.onNodeWithTag("header").performTouchInput { swipeDown(centerY, centerY + px, ms) }
        compose.waitForIdle()
        return closed
    }

    @Test
    fun draggedPast80Closes() = assertEquals(1, dragged(140f, 600))

    @Test
    fun aShortSlowDragSpringsBack() = assertEquals(0, dragged(40f, 800))

    @Test
    fun aFlickCloses() = assertEquals(1, dragged(60f, 40))

    @Test
    fun aSheetThatMayNotBeDismissedDoesNotClose() = assertEquals(0, dragged(200f, 300, dismissible = false))

    /** On a tablet the sheet is a dialog 560 dp wide, centred, with its top in the window's top third (native-tablet-android D6). */
    @Test
    fun aTabletSheetIsACentredDialog() {
        var closed = 0
        compose.setContent {
            ProvideKit(theme, systemDark = false) {
                Box(Modifier.testTag("window").fillMaxSize()) {
                    Sheet({ closed++ }, dialogWidth = DIALOG_DP) { BasicText("Body", Modifier.testTag("body").fillMaxWidth().height(120.dp)) }
                }
            }
        }
        // The test device may be a phone: the dialog is 560 dp or the window less its 16 dp margins.
        val w = compose.onNodeWithTag("window").getBoundsInRoot()
        val b = compose.onNodeWithTag("body").getBoundsInRoot()
        val width = (w.right - w.left).value
        assertEquals(minOf(DIALOG_DP.toFloat(), width - 32f), (b.right - b.left).value, 1f)
        assertEquals(width / 2, ((b.left + b.right) / 2).value, 1f)
        val height = (w.bottom - w.top).value
        assertTrue("top ${b.top}", b.top.value in height * 0.1f..height / 3)
        // A drag does not move or close a dialog.
        compose.onNodeWithTag("body").performTouchInput { swipeDown(centerY, centerY + 300f, 300) }
        compose.waitForIdle()
        assertEquals(0, closed)
    }
}
