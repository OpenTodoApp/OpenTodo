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
}
