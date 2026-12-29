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
import app.opentodo.contract.ShellBarIcon
import app.opentodo.contract.ShellBarItem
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
            FrameTabBar(ui, reduceMotion, onTap = { taps += "tap:${it.wire}" }, onHold = { taps += "hold:${it.wire}" }, onAdd = { taps += "add" }, onItem = { taps += "item:$it" })
        }
    }

    private fun bar() = FrameUi().apply { shown = true; inbox = 3; today = 5; current = ShellTab.TODAY; add = true }

    private fun description(tag: String) = compose.onNodeWithTag(tag).fetchSemanticsNode().config[SemanticsProperties.ContentDescription].single()

    private fun order() = compose.onAllNodes(SemanticsMatcher("a tab") { it.config.getOrElseNullable(SemanticsProperties.TestTag) { null }?.let { t -> t.startsWith("frame-tab-") && t != "frame-tab-bar" } == true }).fetchSemanticsNodes().map { it.config[SemanticsProperties.TestTag] }

    @Test
    // calm-mobile D2: the lists in the person's order, then Projects; Search is in the page's header.
    fun theDestinationsInThePersonsOrderWithProjectsLast() {
        show(bar().apply { tabs = listOf(ShellTab.UPCOMING, ShellTab.TODAY, ShellTab.INBOX) })
        assertEquals(listOf("frame-tab-upcoming", "frame-tab-today", "frame-tab-inbox", "frame-tab-projects"), order())
    }

    @Test
    // tab-bar-places D6: the person's places, the open one from `navigated.barItem`; a built-in tab keeps its intent.
    fun thePersonsPlaces() {
        show(bar().apply {
            bar = listOf(
                ShellBarItem(id = "today", icon = ShellBarIcon.TODAY, name = "Today"),
                ShellBarItem(id = "calendar", icon = ShellBarIcon.CALENDAR, name = "Calendar"),
                ShellBarItem(id = "view:v1", icon = ShellBarIcon.VIEW, name = "Next few days"),
                ShellBarItem(id = "projects", icon = ShellBarIcon.PROJECTS, name = "Projects"),
            )
            barItem = "view:v1"
        })
        assertEquals(listOf("frame-tab-today", "frame-tab-calendar", "frame-tab-view:v1", "frame-tab-projects"), order())
        compose.onNodeWithTag("frame-tab-view:v1").assertIsSelected()
        compose.onNodeWithTag("frame-tab-today").assertIsNotSelected()
        assertEquals("Next few days", description("frame-tab-view:v1"))
        assertEquals("Today, 5 tasks", description("frame-tab-today"))
        compose.onNodeWithTag("frame-tab-calendar").performClick()
        compose.onNodeWithTag("frame-tab-today").performClick()
        assertEquals(listOf("item:calendar", "tap:today"), taps)
    }

    @Test
    fun anOlderWebAppKeepsSearchLast() {
        show(bar().apply { projects = false })
        assertEquals(listOf("frame-tab-inbox", "frame-tab-today", "frame-tab-upcoming", "frame-tab-search"), order())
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
        compose.onNodeWithTag("frame-tab-projects").performClick()
        compose.onNodeWithTag("frame-add").performClick()
        assertEquals(listOf("tap:upcoming", "hold:today", "tap:projects", "add"), taps)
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
    // The tabs are icons (calm-mobile D2): a large font changes neither their height nor their spoken names.
    fun atTwiceTheFontSizeTheTabsKeepTheirSize() {
        compose.setContent {
            val d = androidx.compose.ui.platform.LocalDensity.current
            androidx.compose.runtime.CompositionLocalProvider(androidx.compose.ui.platform.LocalDensity provides androidx.compose.ui.unit.Density(d.density, 2f)) {
                ProvideKit(theme, systemDark = false) { FrameTabBar(bar(), false, onTap = {}, onHold = {}, onAdd = {}) }
            }
        }
        compose.onNodeWithTag("frame-tab-upcoming").assertHeightIsEqualTo(56.dp)
        assertEquals("Projects", description("frame-tab-projects"))
    }

    @Test
    fun notShownNothingIsDrawn() {
        show(bar().apply { shown = false })
        compose.onAllNodesWithTag("frame-tab-bar").assertCountEquals(0)
    }
}
