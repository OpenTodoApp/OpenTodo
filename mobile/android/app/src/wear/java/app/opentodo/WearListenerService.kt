package app.opentodo

import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.WearableListenerService

/** Receives Wear OS watch actions (`/opentodo/action`) and executes them through [WearSync]. */
class WearListenerService : WearableListenerService() {
    private val requests = java.util.concurrent.Executors.newSingleThreadExecutor()

    override fun onRequest(nodeId: String, path: String, data: ByteArray): Task<ByteArray> = Tasks.call(requests) {
        val prefix = WearProtocol.PATH_ACTION + "/"
        val id = if (path.startsWith(prefix)) runCatching { java.util.UUID.fromString(path.removePrefix(prefix)) }.getOrNull() else null
        val raw = data.toString(Charsets.UTF_8)
        val action = WearProtocol.parseAction(raw)
        if (id != null && action != null && HiddenRun.receiveWearAction(this, id, action, raw)) byteArrayOf(1) else byteArrayOf(0)
    }

    override fun onDestroy() {
        requests.shutdown()
        super.onDestroy()
    }

    override fun onMessageReceived(event: MessageEvent) {
        if (event.path != WearProtocol.PATH_ACTION) return
        val raw = String(event.data, Charsets.UTF_8)
        requests.execute { WearSync.handleAction(applicationContext, raw) }
    }
}
