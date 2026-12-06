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
    fun `extracts decoded prefill text from quick-add paths`() {
        assertEquals("", QuickAddOverlay.prefill("/?add="))
        assertEquals("Buy milk tomorrow", QuickAddOverlay.prefill("/?add=Buy%20milk%20tomorrow"))
        assertEquals("Fix bug", QuickAddOverlay.prefill("/?workspace=w1&add=Fix+bug&priority=1"))
        assertEquals("", QuickAddOverlay.prefill("/today"))
        assertEquals("", QuickAddOverlay.prefill(null))
    }

    @Test
    fun `allows background save only when quick-add reply is enabled and account is unlocked`() {
        assertTrue(QuickAddOverlay.canBackgroundSave(quickAddReply = true, locked = false))
        assertFalse(QuickAddOverlay.canBackgroundSave(quickAddReply = false, locked = false))
        assertFalse(QuickAddOverlay.canBackgroundSave(quickAddReply = true, locked = true))
        assertFalse(QuickAddOverlay.canBackgroundSave(quickAddReply = false, locked = true))
    }
}
