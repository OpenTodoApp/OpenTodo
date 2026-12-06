package app.opentodo.wear

import android.content.Context
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import java.util.UUID
import java.util.concurrent.Executors

/**
 * Sends watch actions (`/opentodo/action`) to the paired phone and reads any cached `/opentodo/snapshot`
 * DataItem on app launch via Google Play Services Wearable Data Layer.
 */
object WatchMessenger {
    const val PATH_SNAPSHOT = "/opentodo/snapshot"
    const val PATH_ACTION = "/opentodo/action"
    const val KEY_JSON = "json"

    private val io = Executors.newSingleThreadExecutor()

    fun pullCachedSnapshot(context: Context) {
        val app = context.applicationContext
        io.execute {
            try {
                val uri = Uri.Builder().scheme("wear").path(PATH_SNAPSHOT).build()
                val items = Tasks.await(Wearable.getDataClient(app).getDataItems(uri))
                try {
                    for (item in items) {
                        val json = DataMapItem.fromDataItem(item).dataMap.getString(KEY_JSON)
                        if (!json.isNullOrBlank()) {
                            WearStore.saveSnapshot(app, json)
                            break
                        }
                    }
                } finally {
                    items.release()
                }
            } catch (e: Exception) {
                // No Play Services or no snapshot yet.
            }
        }
    }

    fun sendComplete(context: Context, taskId: String, date: String?) {
        WearStore.markTaskCompleted(context, taskId)
        send(context, WearSnapshot.encodeCompleteAction(taskId, date))
    }

    fun sendCompleteInList(context: Context, task: WearSnapshot.TaskRow, listKey: String, index: Int) {
        WearStore.markTaskChecked(context, task, listKey, index)
        send(context, WearSnapshot.encodeCompleteAction(task.id, task.date))
    }

    fun sendUncomplete(context: Context, taskId: String) {
        WearStore.unmarkTaskChecked(context, taskId)
        send(context, WearSnapshot.encodeUncompleteAction(taskId))
    }

    fun sendEdit(context: Context, edit: WearSnapshot.TaskEdit) {
        WearStore.savePendingEdit(context, edit)
        send(context, WearSnapshot.encodeEditAction(edit))
    }

    fun sendAdd(context: Context, text: String) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        send(context, WearSnapshot.encodeAddAction(trimmed, UUID.randomUUID().toString()))
    }

    fun sendHabitToggle(context: Context, habitId: String, nextChecked: Boolean) {
        WearStore.markHabitToggled(context, habitId, nextChecked)
        send(context, WearSnapshot.encodeHabitAction(habitId))
    }

    fun requestRefresh(context: Context) {
        WearStore.dismissCheckedOnRefresh(context)
        pullCachedSnapshot(context)
        send(context, WearSnapshot.encodeRefreshAction())
    }

    private fun send(context: Context, payload: String) {
        val app = context.applicationContext
        val bytes = payload.toByteArray(Charsets.UTF_8)
        io.execute {
            try {
                val nodes = Tasks.await(Wearable.getNodeClient(app).connectedNodes)
                val msgClient = Wearable.getMessageClient(app)
                for (node in nodes) {
                    msgClient.sendMessage(node.id, PATH_ACTION, bytes)
                }
            } catch (e: Exception) {
                // Offline / watch not connected: ignore gracefully.
            }
        }
    }
}
