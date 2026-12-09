package app.opentodo.wear

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** The adb shell can seed a snapshot on a Wear OS emulator for screenshot/UI checks. */
class DebugSeedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_SEED) return
        val b64 = intent.getStringExtra("b64")
        val json = if (!b64.isNullOrBlank()) {
            try { String(android.util.Base64.decode(b64, android.util.Base64.DEFAULT), Charsets.UTF_8) }
            catch (_: IllegalArgumentException) { return }
        } else {
            intent.getStringExtra("json")
        }
        WearStore.saveSnapshot(context, json)
    }

    companion object {
        const val ACTION_SEED = "app.opentodo.wear.SEED"
    }
}
