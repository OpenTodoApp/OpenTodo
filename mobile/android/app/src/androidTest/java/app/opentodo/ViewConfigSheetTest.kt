package app.opentodo

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeDown
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.opentodo.kit.DIALOG_FROM_DP
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ViewConfigSheetTest {
    @get:Rule val compose = createComposeRule()

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })
    private val model = WidgetModel.parse("""{
        "workspaces":[{"id":"a","name":"Home"},{"id":"b","name":"Work","hidden":true}],
        "projects":[{"id":"p","name":"Garden","workspaceId":"a"}],
        "workspaceInboxes":[{"workspaceId":"a"},{"workspaceId":"b","views":[{"id":"v","name":"Focus"}]}]
    }""")
    private val today get() = context.getString(R.string.widget_today)
    private val inbox get() = context.getString(R.string.widget_inbox)
    private val all get() = context.getString(R.string.widget_view_all_workspaces)
    private val save get() = compose.onNodeWithText(context.getString(R.string.widget_view_save))

    private fun row(name: String) = compose.onNode(hasText(name) and isToggleable())
    private fun summary(view: String, names: String) = compose.onNodeWithContentDescription(
        context.getString(R.string.widget_view_workspace) + " · " + view + " · " + names,
    )

    @Test fun eachBuiltInKeepsItsOwnWorkspacesAlongsideFixedLists() {
        var saved: ViewWidgetConfig? = null
        compose.setContent {
            ProvideKit(theme) { ViewConfigSheet(ViewWidgetConfig(), model, onDismiss = {}, onSave = { saved = it }) }
        }
        // The row centre can be its independent workspace button. Tap the checkbox.
        row(today).assertIsOn().performTouchInput { click(Offset(width - 24f * density, centerY)) }
        save.assertIsNotEnabled()
        row(today).performClick()
        row(all).assertIsOn()
        row("Home").performClick()
        row(all).assertIsOff()
        row("Home").performClick()
        save.assertIsNotEnabled()
        row("Home").performClick()
        row("Work").performClick()
        summary(today, "Home, Work").assertExists()

        row(inbox).performClick()
        row(all).assertIsOn()
        row("Work").performClick()
        summary(inbox, "Work").assertExists()
        row(context.getString(R.string.widget_upcoming)).performClick()
        row(all).assertIsOn()
        summary(today, "Home, Work").performClick()
        row("Home").assertIsOn()
        row("Work").assertIsOn()
        row("Work").performClick()
        summary(today, "Home").performClick()
        row(all).assertDoesNotExist()
        for (name in listOf("Garden", "Focus")) {
            compose.onNode(hasScrollAction()).performScrollToNode(hasText(name))
            row(name).performClick()
        }
        save.performClick()
        assertEquals(ViewWidgetConfig(mapOf(
            "/today" to setOf("a"), "/upcoming" to null, "/inbox" to setOf("b"),
            "/views/v" to setOf("b"), "/project/p" to setOf("a"),
        )), saved)
    }

    @Test fun changingOneSharedChoiceToAllLeavesTheOtherAloneAndDismissDoesNotSave() {
        val old = ViewWidgetConfig.parse("""{"workspaceIds":["b"],"views":["/today","/inbox"]}""")
        var saved: ViewWidgetConfig? = null
        var dismissed = false
        compose.setContent {
            ProvideKit(theme) { ViewConfigSheet(old, model, onDismiss = { dismissed = true }, onSave = { saved = it }) }
        }
        summary(today, "Work").performClick()
        row(all).performClick()
        summary(today, all).assertExists()
        summary(inbox, "Work").assertExists()
        if (context.resources.configuration.screenWidthDp >= DIALOG_FROM_DP) {
            compose.onRoot().performTouchInput { click(Offset(10f, 10f)) }
        } else {
            val distance = 140f * compose.density.density
            compose.onNodeWithText(context.getString(R.string.widget_view_choose)).performTouchInput {
                swipeDown(centerY, centerY + distance, 500)
            }
        }
        compose.waitForIdle()
        assertEquals(true, dismissed)
        assertNull(saved)
        assertEquals(setOf("b"), old.scopes["/today"])
    }
}
