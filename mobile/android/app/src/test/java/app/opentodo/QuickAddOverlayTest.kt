package app.opentodo

import android.content.Intent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class QuickAddOverlayTest {
    @Test
    fun `detects quick-add shortcut paths and leaves other shortcuts alone`() {
        assertTrue(Shortcut.isQuickAdd(Intent.ACTION_VIEW, "opentodo-open", "/?add="))
        assertTrue(Shortcut.isQuickAdd(Intent.ACTION_VIEW, "opentodo-open", "/?add=Milk&priority=1"))
        assertFalse(Shortcut.isQuickAdd(Intent.ACTION_VIEW, "opentodo-open", "/today"))
        assertFalse(Shortcut.isQuickAdd(MainActivity.ACTION_CHANGE_SERVER, null, null))
        assertFalse(Shortcut.isQuickAdd(Intent.ACTION_VIEW, "https", "/?add="))
    }

    @Test
    fun `validates and normalizes overlay target paths`() {
        assertEquals("/?add=", QuickAddOverlay.targetPath("/?add="))
        assertEquals("/?add=Buy%20milk&project=p1", QuickAddOverlay.targetPath("/?add=Buy%20milk&project=p1"))
        assertEquals("/?add=", QuickAddOverlay.targetPath(null))
        assertEquals("/?add=", QuickAddOverlay.targetPath("https://evil.example/?add=x"))
        assertEquals("/?add=", QuickAddOverlay.targetPath("//evil.example/?add=x"))
        assertTrue(QuickAddOverlay.accepts(Intent.ACTION_VIEW, "opentodo-open", "/?add="))
        assertFalse(QuickAddOverlay.accepts(Intent.ACTION_VIEW, "opentodo-open", "/today"))

        val model = WidgetModel.parse("""{"updatedAt":1,"locked":false,"count":0,"overdue":0,"tasks":[],"projects":[{"id":"p1","name":"Haus bau","count":0,"tasks":[]}]}""")
        val prefill = QuickAddOverlay.buildPrefill("/?add=&workspace=w1&project=p1&priority=1&due=today", model)
        assertEquals(" #Hausbau p1 today", prefill.text)
        assertEquals(0, prefill.cursor)
        assertEquals("w1", prefill.workspaceId)

        val withText = QuickAddOverlay.buildPrefill("/?add=Buy+milk&priority=2&due=tomorrow", model)
        assertEquals("Buy milk p2 tomorrow", withText.text)
        assertEquals(8, withText.cursor)
    }

    @Test
    fun `overlay script isolates quick-add sheet, fast-paths auth, and supports warm reuse`() {
        val js = QuickAddOverlay.overlayScript()
        assertTrue(js.contains("background: transparent"))
        assertTrue(js.contains("#root"))
        assertTrue(js.contains("[data-quick-add-sheet]"))
        assertTrue(js.contains("[data-add-button]"))
        assertTrue(js.contains("/api/v1/auth/status"))
        assertTrue(js.contains("__opentodoQuickAddActivate"))
        assertTrue(js.contains("opentodoOverlay"))
        assertTrue(js.contains("focusField"))
        assertTrue(js.contains("close:added"))
    }
}
