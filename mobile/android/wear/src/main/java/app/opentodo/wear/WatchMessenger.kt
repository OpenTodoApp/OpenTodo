package app.opentodo.wear

import android.content.Context
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.DataMap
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
                val uri = Uri.Builder().scheme("wear").authority("*").path(PATH_SNAPSHOT).build()
                val items = Tasks.await(Wearable.getDataClient(app).getDataItems(uri))
                try {
                    for (item in items) {
                        val json = readSnapshot(app, DataMapItem.fromDataItem(item).dataMap)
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

    /** Run reads and deletes on the same thread as the startup pull to preserve event ordering. */
    fun snapshotChanged(context: Context, data: DataMap?) {
        val app = context.applicationContext
        io.execute {
            if (data == null) WearStore.saveSnapshot(app, null)
            else try {
                readSnapshot(app, data)?.let { WearStore.saveSnapshot(app, it) }
            } catch (e: Exception) {
                android.util.Log.w("OpenTodoWear", "Couldn't read snapshot asset", e)
            }
        }
    }

    private fun readSnapshot(context: Context, data: DataMap): String? {
        data.getString(KEY_JSON)?.let { return it }
        val asset = data.getAsset("snapshotAsset") ?: return null
        val response = Tasks.await(Wearable.getDataClient(context).getFdForAsset(asset))
        return response.inputStream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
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
        if (edit.changedFields?.isEmpty() == true) return
        WearStore.savePendingEdit(context, edit)
        send(context, WearSnapshot.encodeEditAction(edit))
    }

    fun sendAdd(context: Context, text: String, workspaceId: String?, projectId: String?) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        send(context, WearSnapshot.encodeAddAction(trimmed, UUID.randomUUID().toString(), workspaceId, projectId))
    }

    fun sendHabitToggle(context: Context, habitId: String, nextChecked: Boolean) {
        val snapshot = WearStore.snapshot(context) ?: return
        val habit = snapshot.habits.find { it.id == habitId } ?: return
        if (!snapshot.canCheckHabits) return
        WearStore.markHabitToggled(context, habitId, nextChecked)
        send(context, WearSnapshot.encodeHabitAction(habitId, nextChecked, snapshot.habitDate(),
            habit.goal?.let { if (nextChecked) it else 0.0 }))
    }

    fun requestRefresh(context: Context) {
        WearStore.dismissCheckedOnRefresh(context)
        pullCachedSnapshot(context)
        send(context, WearSnapshot.encodeRefreshAction())
    }

    private fun send(context: Context, payload: String) {
        val work = OneTimeWorkRequestBuilder<WatchDeliveryWorker>()
            .setInputData(workDataOf("payload" to payload))
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork("watch-actions", ExistingWorkPolicy.APPEND_OR_REPLACE, work)
    }
}

/** A disconnected watch keeps the request until the phone has committed it to WorkManager. */
class WatchDeliveryWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val payload = inputData.getString("payload") ?: return Result.failure()
        return try {
            val phone = Tasks.await(Wearable.getNodeClient(applicationContext).connectedNodes).firstOrNull()
                ?: return Result.retry()
            val answer = Tasks.await(Wearable.getMessageClient(applicationContext).sendRequest(
                phone.id, WatchMessenger.PATH_ACTION + "/" + id, payload.toByteArray(Charsets.UTF_8)))
            if (answer.contentEquals(byteArrayOf(1))) Result.success() else Result.retry()
        } catch (e: Exception) {
            Result.retry()
        }
    }
}
