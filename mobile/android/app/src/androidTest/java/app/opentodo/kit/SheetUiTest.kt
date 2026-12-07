package app.opentodo.kit

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.text.BasicText
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeDown
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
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
}
