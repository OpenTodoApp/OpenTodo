package app.opentodo

import app.opentodo.kit.Gestures
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The kit's gesture rules (native-kit tasks 3.4, 3.5), the web app's scenarios; the same cases as the iOS app's `GesturesTests`. */
class GesturesTest {
    @Test
    fun aSheetDraggedPast80OrFlickedCloses() {
        assertTrue("140 dp down", Gestures.Sheet.closes(140f, 0.1f, 300))
        assertFalse("40 dp slowly springs back", Gestures.Sheet.closes(40f, 0.1f, 300))
        assertTrue("a 60 dp flick", Gestures.Sheet.closes(60f, 0.9f, 10))
        assertFalse("a flick after a rest", Gestures.Sheet.closes(60f, 0.9f, 150))
        assertFalse("too short to be a flick", Gestures.Sheet.closes(20f, 2f, 10))
        assertEquals("never above its place", 0f, Gestures.Sheet.offset(-30f))
    }

    @Test
    fun aPullTakesTheGestureOnlyWhenClearlyDownAndSyncsPastTheThreshold() {
        assertNull(Gestures.Pull.lock(2f, 8f))
        assertEquals(Gestures.Pull.Lock.PULL, Gestures.Pull.lock(4f, 20f))
        assertEquals(Gestures.Pull.Lock.LEAVE, Gestures.Pull.lock(14f, 40f))
        assertEquals(Gestures.Pull.Lock.LEAVE, Gestures.Pull.lock(10f, 15f))
        assertEquals(30f, Gestures.Pull.offset(60f))
        assertEquals(96f, Gestures.Pull.offset(500f))
        assertEquals(0f, Gestures.Pull.offset(-10f))
        assertFalse("a short pull", Gestures.Pull.fires(Gestures.Pull.offset(100f)))
        assertTrue(Gestures.Pull.fires(Gestures.Pull.offset(128f)))
    }

    @Test
    fun theBarFrostsOnceTheLargeTitleHasScrolledAway() {
        assertFalse(Gestures.Header.barShown(0f, 90f))
        assertTrue(Gestures.Header.barShown(90f, 90f))
    }
}
