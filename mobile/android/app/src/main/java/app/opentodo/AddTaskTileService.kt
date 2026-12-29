package app.opentodo

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * The "Add task" tile among the phone's quick settings (OpenSpec change capture-everywhere,
 * design D3): a tap opens quick add as the app icon's "Add task" does, through
 * ShortcutActivity, after the phone is unlocked. It holds no state and reads no task data.
 */
class AddTaskTileService : TileService() {
    override fun onStartListening() {
        super.onStartListening()
        qsTile?.apply {
            state = Tile.STATE_INACTIVE
            updateTile()
        }
    }

    override fun onClick() {
        super.onClick()
        if (isLocked) unlockAndRun { open() } else open()
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    private fun open() {
        val intent = Intent(this, ShortcutActivity::class.java)
            .setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse(AddTaskTile.ADDRESS))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(intent)
        }
    }
}

/** What the tile opens: the address of the icon's "Add task" (res/xml/shortcuts.xml). */
object AddTaskTile {
    const val ADDRESS = "opentodo-open:/?add="
}
