package app.opentodo.frame

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** native-chrome-android D1: a capture that came back black or empty is no picture. */
class SnapshotTest {
    @Test
    fun blackOrTransparentIsBlankAnythingElseIsAPicture() {
        assertTrue(Snapshot.blank(100, 200) { _, _ -> 0xFF000000.toInt() })
        assertTrue(Snapshot.blank(100, 200) { _, _ -> 0 })
        assertFalse(Snapshot.blank(100, 200) { _, _ -> 0xFFEEF0F2.toInt() })
        // One drawn spot among the samples is enough: a dark theme's page is not black throughout.
        assertFalse(Snapshot.blank(100, 200) { x, y -> if (x == 50 && y == 100) 0xFF14161C.toInt() else 0xFF000000.toInt() })
    }
}
