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
    }

    @Test
    fun `overlay script isolates quick-add sheet and handles focus and close`() {
        val js = QuickAddOverlay.overlayScript()
        assertTrue(js.contains("background: transparent"))
        assertTrue(js.contains("#root"))
        assertTrue(js.contains("[data-quick-add-sheet]"))
        assertTrue(js.contains("opentodoOverlay"))
        assertTrue(js.contains("focusField"))
        assertTrue(js.contains("close:added"))
    }
}
