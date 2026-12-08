package app.opentodo.wear

import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.WearableListenerService

/** Receives `/opentodo/snapshot` updates pushed by the paired OpenTodo phone app. */
class WatchListenerService : WearableListenerService() {
    override fun onDataChanged(events: DataEventBuffer) {
        for (event in events) {
            if (event.dataItem.uri.path != WatchMessenger.PATH_SNAPSHOT) continue
            when (event.type) {
                DataEvent.TYPE_CHANGED -> {
                    val data = DataMapItem.fromDataItem(event.dataItem).dataMap
                    WatchMessenger.snapshotChanged(applicationContext, data)
                }
                DataEvent.TYPE_DELETED -> WatchMessenger.snapshotChanged(applicationContext, null)
            }
        }
    }
}
