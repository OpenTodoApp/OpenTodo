package app.opentodo

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Tablets and foldables (tablet-shells 2.1): the app runs in split screen and freeform windows,
 * and a resize, a fold, a hardware keyboard or a density change reach the running activity
 * instead of restarting it, so the page and an open task stay as they are.
 */
class TabletWindowsTest {
    private val manifest = File("src/main/AndroidManifest.xml").readText()

    @Test fun theAppIsResizeable() {
        assertTrue(manifest.contains("android:resizeableActivity=\"true\""))
    }

    @Test fun theMainActivityKeepsItsStateAcrossWindowChanges() {
        val main = Regex("""<activity\s+android:name="\.MainActivity"[^>]*>""").find(manifest)?.value
            ?: error("no MainActivity in the manifest")
        val changes = Regex("""android:configChanges="([^"]*)"""").find(main)?.groupValues?.get(1)?.split('|').orEmpty().toSet()
        for (c in listOf("orientation", "screenSize", "screenLayout", "smallestScreenSize", "keyboard", "keyboardHidden", "navigation", "density", "uiMode")) {
            assertTrue("MainActivity restarts on $c", c in changes)
        }
    }
}
