package app.opentodo

import android.content.Context
import android.net.Uri
import com.google.android.gms.wearable.Asset
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable

/** Real Google Play Services Wearable Data Layer transport (compiled in debug & Play/wear builds). */
object WearTransport {
    fun pushSnapshot(context: Context, json: String) {
        try {
            val req = PutDataMapRequest.create(WearProtocol.PATH_SNAPSHOT).apply {
                val bytes = json.toByteArray(Charsets.UTF_8)
                // Leave room for the DataMap metadata under DataItem's 100 KB inline limit.
                if (bytes.size < 90 * 1024) dataMap.putString(WearProtocol.KEY_JSON, json)
                else dataMap.putAsset("snapshotAsset", Asset.createFromBytes(bytes))
                dataMap.putLong(WearProtocol.KEY_SENT_AT, System.currentTimeMillis())
            }.asPutDataRequest().setUrgent()
            Wearable.getDataClient(context).putDataItem(req)
        } catch (e: Exception) {
            // Device without Play Services or Wear API: ignore quietly.
        }
    }

    fun clearSnapshot(context: Context) {
        try {
            val uri = Uri.Builder().scheme("wear").authority("*").path(WearProtocol.PATH_SNAPSHOT).build()
            Wearable.getDataClient(context).deleteDataItems(uri)
        } catch (e: Exception) {
            // Ignore quietly.
        }
    }
}
