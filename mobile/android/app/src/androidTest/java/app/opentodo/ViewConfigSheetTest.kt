package app.opentodo

import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ViewConfigSheetTest {
    @get:Rule val compose = createComposeRule()

    @Test fun choicesStayIndependentAndOnlyVisibleListsAreSaved() {
        val theme = KitTheme(object : ThemeStore {
            override fun load(): String? = null
            override fun save(json: String) {}
        })
        val model = WidgetModel.parse("""{
            "workspaces":[{"id":"a","name":"Home"},{"id":"b","name":"Work","hidden":true}],
            "projects":[{"id":"p","name":"Garden","workspaceId":"a"}],
            "workspaceInboxes":[{"workspaceId":"a"},{"workspaceId":"b","views":[{"id":"v","name":"Focus"}]}]
        }""")
        var saved: ViewWidgetConfig? = null
        compose.setContent {
            ProvideKit(theme) { ViewConfigSheet(ViewWidgetConfig(), model, onDismiss = {}, onSave = { saved = it }) }
        }
        val all = compose.onNodeWithText(context.getString(R.string.widget_view_all_workspaces))
        val save = compose.onNodeWithText(context.getString(R.string.widget_view_save))
        val home = compose.onNodeWithText("Home")
        val work = compose.onNodeWithText("Work")
        val focus = compose.onNodeWithText("Focus")
        all.assertIsOn()
        focus.assertDoesNotExist()
        compose.onNodeWithText(context.getString(R.string.widget_today)).assertIsOn().performClick()
        save.assertIsNotEnabled()
        work.performClick()
        all.assertIsOff()
        focus.performClick()
        home.performClick()
        work.assertIsOn()
        home.assertIsOn()
        compose.onNodeWithText("Garden").performClick()
        compose.onNodeWithText(context.getString(R.string.widget_inbox)).performClick()
        save.performClick()
        assertEquals(ViewWidgetConfig(setOf("a", "b"), setOf("/views/v", "/project/p", "/inbox")), saved)
        all.performClick()
        focus.assertDoesNotExist()
        save.performClick()
        assertEquals(ViewWidgetConfig(null, setOf("/project/p", "/inbox")), saved)
        home.performClick()
        home.performClick()
        save.assertIsNotEnabled()
    }
}
