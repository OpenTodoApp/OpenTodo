package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Unit tests for configurable left/right task swipe actions (android-swipe-actions). */
class SwipeActionsTest {
    @Test fun configRoundTripsCapsAndSupportsEmptySide() {
        val def = SwipeActionsConfig.parse(null)
        assertTrue(def.isDefault())
        assertEquals(listOf(SwipeAction.COMPLETE), def.right)
        assertEquals(listOf(SwipeAction.EDIT_TITLE, SwipeAction.SCHEDULE), def.left)

        // Supports multiple actions per side (capped at 3) and disabling a side with empty list
        val custom = SwipeActionsConfig(
            right = listOf(SwipeAction.COMPLETE, SwipeAction.TODAY, SwipeAction.PRIORITY, SwipeAction.DELETE),
            left = emptyList(),
        )
        assertFalse(custom.isDefault())
        val parsed = SwipeActionsConfig.parse(custom.toJson())
        assertEquals(listOf(SwipeAction.COMPLETE, SwipeAction.TODAY, SwipeAction.PRIORITY), parsed.right)
        assertTrue(parsed.left.isEmpty())

        // Malformed JSON falls back to defaults
        assertTrue(SwipeActionsConfig.parse("not json").isDefault())
    }

    @Test fun scriptIncludesRuntimeTrayAndSettingsEntry() {
        val js = SwipeActions.script("""{"custom":true,"right":[],"left":[]}""", "Swipe actions", "Configure", "→ Off")
        assertTrue(js.contains("data-ot-swipe-tray"))
        assertTrue(js.contains("openSwipeActions"))
        assertTrue(js.contains("__opentodoSwipeUpdate"))
        assertTrue(js.contains("li[data-task-id][data-swipeable]"))
    }
}
