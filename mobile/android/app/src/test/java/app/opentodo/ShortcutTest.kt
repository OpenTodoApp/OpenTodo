package app.opentodo

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** native-shells "Quick actions on the app icon": what the icon's trampoline hands on. */
class ShortcutTest {
    @Test fun forwardsTheIconsActions() {
        assertTrue(Shortcut.forwards("android.intent.action.VIEW", "opentodo-open"))
        assertTrue(Shortcut.forwards(MainActivity.ACTION_CHANGE_SERVER, null))
    }

    @Test fun dropsEverythingElse() {
        assertFalse(Shortcut.forwards("android.intent.action.VIEW", "https"))
        assertFalse(Shortcut.forwards("android.intent.action.VIEW", "opentodo"))
        assertFalse(Shortcut.forwards("android.intent.action.SEND", "opentodo-open"))
        assertFalse(Shortcut.forwards(null, null))
    }
}

/** capture-everywhere D3: the quick-settings tile opens what the icon's "Add task" opens, and only the system binds it. */
class AddTaskTileTest {
    @Test fun opensTheIconsAddTask() {
        val shortcuts = java.io.File("src/main/res/xml/shortcuts.xml").readText()
        assertTrue(shortcuts.contains("android:data=\"${AddTaskTile.ADDRESS}\""))
        assertTrue(Shortcut.forwards("android.intent.action.VIEW", AddTaskTile.ADDRESS.substringBefore(":")))
    }

    @Test fun onlyTheSystemBindsIt() {
        val manifest = java.io.File("src/main/AndroidManifest.xml").readText()
        val service = manifest.substringAfter("android:name=\".AddTaskTileService\"").substringBefore("</service>")
        assertTrue(service.contains("android:permission=\"android.permission.BIND_QUICK_SETTINGS_TILE\""))
    }
}
