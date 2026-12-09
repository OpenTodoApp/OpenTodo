package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Test

class WidgetMenuTest {
    @Test fun actionsIncludeConfigureOnlyWhenConfigurable() {
        assertEquals(
            listOf(WidgetMenu.Action.REFRESH, WidgetMenu.Action.CONFIGURE, WidgetMenu.Action.OPEN),
            WidgetMenu.actions(hasConfigure = true),
        )
        assertEquals(
            listOf(WidgetMenu.Action.REFRESH, WidgetMenu.Action.OPEN),
            WidgetMenu.actions(hasConfigure = false),
        )
    }

    @Test fun safePathRejectsProtocolRelativeAndForeignUrls() {
        assertEquals("/today", WidgetMenu.safePath("/today"))
        assertEquals("/projects/p1", WidgetMenu.safePath("/projects/p1"))
        assertEquals("/", WidgetMenu.safePath("//evil.example"))
        assertEquals("/", WidgetMenu.safePath("https://evil.example"))
        assertEquals("/today", WidgetMenu.safePath(null, "/today"))
    }

    @Test fun missingBoundsKeepTheMenuAccessibleAtTheUpperRight() {
        assertEquals(760 to 64, WidgetMenu.popoverOrigin(
            anchorLeft = 0, anchorTop = 0, anchorRight = 0, anchorBottom = 0,
            menuWidth = 300, menuHeight = 240, screenWidth = 1080, screenHeight = 1920,
            margin = 20, topInset = 44, bottomInset = 40, gap = 8,
        ))
    }

    @Test fun popoverAnchorsRightAlignedBelowButtonAndFlipsAboveNearBottom() {
        // Button at top-right of widget (x: 920..1000, y: 200..280) on 1080x2400 screen
        val (x1, y1) = WidgetMenu.popoverOrigin(
            anchorLeft = 920, anchorTop = 200, anchorRight = 1000, anchorBottom = 280,
            menuWidth = 600, menuHeight = 420, screenWidth = 1080, screenHeight = 2400,
            margin = 36, topInset = 100, bottomInset = 120, gap = 16,
        )
        assertEquals(400, x1) // right-aligned to anchorRight (1000 - 600)
        assertEquals(296, y1) // directly below anchorBottom + gap (280 + 16)

        // Button near bottom of screen flips popover above the button
        val (x2, y2) = WidgetMenu.popoverOrigin(
            anchorLeft = 920, anchorTop = 2100, anchorRight = 1000, anchorBottom = 2180,
            menuWidth = 600, menuHeight = 420, screenWidth = 1080, screenHeight = 2400,
            margin = 36, topInset = 100, bottomInset = 120, gap = 16,
        )
        assertEquals(400, x2)
        assertEquals(1664, y2) // 2100 - 420 - 16
    }
}
