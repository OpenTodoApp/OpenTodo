package app.opentodo.frame

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.assertHeightIsEqualTo
import androidx.compose.ui.unit.dp
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.longClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.opentodo.contract.ShellTab
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** native-chrome-android 2.2: the native tab bar as app-shell "Phone navigation" describes it. */
@RunWith(AndroidJUnit4::class)
class FrameTabBarTest {
    @get:Rule
    val compose = createComposeRule()

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })
    private val taps = mutableListOf<String>()

    private fun show(ui: FrameUi, reduceMotion: Boolean = false) = compose.setContent {
        ProvideKit(theme, systemDark = false) {
            FrameTabBar(ui, reduceMotion, onTap = { taps += "tap:${it.wire}" }, onHold = { taps += "hold:${it.wire}" }, onAdd = { taps += "add" })
        }
    }

    private fun bar() = FrameUi().apply { shown = true; inbox = 3; today = 5; current = ShellTab.TODAY; add = true }

    private fun description(tag: String) = compose.onNodeWithTag(tag).fetchSemanticsNode().config[SemanticsProperties.ContentDescription].single()

    @Test
    fun theDestinationsInThePersonsOrderWithSearchLast() {
        show(bar().apply { tabs = listOf(ShellTab.UPCOMING, ShellTab.TODAY, ShellTab.INBOX) })
        val order = compose.onAllNodes(SemanticsMatcher("a tab") { it.config.getOrElseNullable(SemanticsProperties.TestTag) { null }?.let { t -> t.startsWith("frame-tab-") && t != "frame-tab-bar" } == true }).fetchSemanticsNodes().map { it.config[SemanticsProperties.TestTag] }
        assertEquals(listOf("frame-tab-upcoming", "frame-tab-today", "frame-tab-inbox", "frame-tab-search"), order)
    }

    @Test
    fun theCurrentTabIsSelectedAndHasNoCountTheOthersSayTheirs() {
        show(bar())
        compose.onNodeWithTag("frame-tab-today").assertIsSelected()
        compose.onNodeWithTag("frame-tab-inbox").assertIsNotSelected()
        assertEquals("Today", description("frame-tab-today"))
        assertEquals("Inbox, 3 tasks", description("frame-tab-inbox"))
        compose.onNodeWithTag("frame-tab-upcoming").assert(SemanticsMatcher.expectValue(SemanticsProperties.Role, androidx.compose.ui.semantics.Role.Tab))
    }

    @Test
    fun aTapAndAHold() {
        show(bar())
        compose.onNodeWithTag("frame-tab-upcoming").performClick()
        compose.onNodeWithTag("frame-tab-today").performTouchInput { longClick() }
        compose.onNodeWithTag("frame-tab-search").performClick()
        compose.onNodeWithTag("frame-add").performClick()
        assertEquals(listOf("tap:upcoming", "hold:today", "tap:search", "add"), taps)
    }

    @Test
    fun minimisedTheTabsShrinkAndTheAddButtonGoes() {
        val ui = bar().apply { minimised = true }
        show(ui)
        compose.onNodeWithTag("frame-tab-upcoming").assertHeightIsEqualTo(40.dp)
        compose.onNodeWithTag("frame-add").assertDoesNotExist()
        // The name stays for TalkBack.
        assertEquals("Upcoming", description("frame-tab-upcoming"))
    }

    @Test
    fun underReducedMotionTheBarNeverMinimises() {
        show(bar().apply { minimised = true }, reduceMotion = true)
        compose.onNodeWithTag("frame-tab-upcoming").assertHeightIsEqualTo(56.dp)
        compose.onNodeWithTag("frame-add").assertExists()
    }

    @Test
    // The names grow up to 1.5x (so all four fit across a phone) and the tab is at least its content plus room for the pill's round ends.
    fun atTwiceTheFontSizeTheTabsNeverShrinkBelowTheirSize() {
        compose.setContent {
            val d = androidx.compose.ui.platform.LocalDensity.current
            androidx.compose.runtime.CompositionLocalProvider(androidx.compose.ui.platform.LocalDensity provides androidx.compose.ui.unit.Density(d.density, 2f)) {
                ProvideKit(theme, systemDark = false) { FrameTabBar(bar(), false, onTap = {}, onHold = {}, onAdd = {}) }
            }
        }
        val h = compose.onNodeWithTag("frame-tab-upcoming").fetchSemanticsNode().size.height / compose.density.density
        org.junit.Assert.assertTrue("at least 56 dp at font scale 2: $h", h >= 56f)
        // One size for every name (native-lists-polish D6): "Upcoming" is not smaller than "Inbox".
        val sizes = listOf("inbox", "today", "upcoming", "search").map { compose.onNodeWithTag("frame-tab-$it").fetchSemanticsNode().config[TabLabelSize] }
        assertEquals("one size: $sizes", 1, sizes.distinct().size)
    }

    @Test
    fun notShownNothingIsDrawn() {
        show(bar().apply { shown = false })
        compose.onAllNodesWithTag("frame-tab-bar").assertCountEquals(0)
    }
}
