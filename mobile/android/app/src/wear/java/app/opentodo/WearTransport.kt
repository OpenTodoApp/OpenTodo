package app.opentodo

import android.content.Context
import android.net.Uri
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable

/** Real Google Play Services Wearable Data Layer transport (compiled in debug & Play/wear builds). */
object WearTransport {
    fun pushSnapshot(context: Context, json: String) {
        try {
            val req = PutDataMapRequest.create(WearProtocol.PATH_SNAPSHOT).apply {
                dataMap.putString(WearProtocol.KEY_JSON, json)
                dataMap.putLong(WearProtocol.KEY_SENT_AT, System.currentTimeMillis())
            }.asPutDataRequest().setUrgent()
            Wearable.getDataClient(context).putDataItem(req)
        } catch (e: Exception) {
            // Device without Play Services or Wear API: ignore quietly.
        }
    }

    fun clearSnapshot(context: Context) {
        try {
            val uri = Uri.Builder().scheme("wear").path(WearProtocol.PATH_SNAPSHOT).build()
            Wearable.getDataClient(context).deleteDataItems(uri)
        } catch (e: Exception) {
            // Ignore quietly.
        }
    }
}
