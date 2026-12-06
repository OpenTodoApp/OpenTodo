package app.opentodo

import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.WearableListenerService

/** Receives Wear OS watch actions (`/opentodo/action`) and executes them through [WearSync]. */
class WearListenerService : WearableListenerService() {
    override fun onMessageReceived(event: MessageEvent) {
        if (event.path != WearProtocol.PATH_ACTION) return
        val raw = String(event.data, Charsets.UTF_8)
        WearSync.handleAction(applicationContext, raw)
    }
}
