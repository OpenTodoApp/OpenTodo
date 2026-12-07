package app.opentodo.kit

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** The task row's accessibility and taps on a device (native-kit task 3.2). */
@RunWith(AndroidJUnit4::class)
class TaskRowUiTest {
    @get:Rule
    val compose = createComposeRule()

    private fun checkNamed(label: String) = SemanticsMatcher("the check named $label") { it.config.getOrNull(SemanticsActions.OnClick)?.label == label }

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })

    @Test
    fun theRowReadsTheWebAppsNameOffersItsActionsAndSendsTheCheck() {
        val asked = mutableListOf<String>()
        val row = RowModel(
            id = "t1", title = "Call the dentist", priority = 1, checkLabel = "Complete task",
            facts = listOf(RowFact("date", "Yesterday", "danger"), RowFact("project", "Health", mark = "hueRedSolid")),
            accessibleName = "Call the dentist, priority 1, overdue, yesterday, Health",
            actions = listOf(RowAction("reschedule", "Reschedule"), RowAction("delete", "Delete")),
        )
        compose.setContent {
            ProvideKit(theme, systemDark = false) {
                TaskRow(row, onCheck = { asked += "check:$it" }, onOpen = { asked += "open" }, onAction = { asked += "action:$it" })
            }
        }
        val node = compose.onNodeWithContentDescription(row.accessibleName)
        node.assertHeightIsAtLeast(48.dp)
        val actions = node.fetchSemanticsNode().config.getOrNull(SemanticsActions.CustomActions).orEmpty()
        assertEquals(listOf("Reschedule", "Delete"), actions.map { it.label })
        actions.first().action()
        node.performClick()
        compose.onNode(checkNamed("Complete task")).performClick()
        compose.waitForIdle()
        assertEquals(listOf("action:reschedule", "open", "check:COMPLETE"), asked)
        // The check pends: it is off until the web app's next view, so another tap asks nothing more.
        compose.onNode(checkNamed("Complete task")).assertIsNotEnabled()
        assertEquals(3, asked.size)
    }
}
