package app.opentodo

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import androidx.core.app.NotificationCompat
import androidx.work.ForegroundInfo
import androidx.work.OutOfQuotaPolicy
import android.webkit.CookieManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

/**
 * Runs the web app briefly in a hidden web view (native-shells D4): hourly so it syncs and
 * hands over a fresh schedule and widget data, once for a notification's Snooze or
 * Dismiss, which the web app applies as its own reminder ops, and once after a pushed
 * reminder (shell-push D4) or a quick-add notification's reply. The run ends when the web app
 * says it is done (shell-reminders-on D4: capability `background`, `backgroundDone()`), or
 * after 90 seconds when nothing is heard (an older web app, a server that does not answer).
 * A notification action's run whose action the web app says it did not store, or whose page
 * did not load, is run again by WorkManager, a few times at most (#2183). A page that loaded
 * and said nothing (an older web app) ends as before: it may have applied the action.
 */
class HiddenRunWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    @SuppressLint("SetJavaScriptEnabled")
    override suspend fun doWork(): Result {
        // android-quick-add-notification D4: a reply's run knows its text and the id to create it with.
        val addText = inputData.getString(QUICK_ADD_TEXT)
        val addId = inputData.getString(QUICK_ADD_ID)
        val wearHabit = inputData.getBoolean("wearHabit", false)
        val wearPatchId = inputData.getString(WEAR_PATCH_ID)
        val wearPatchJson = inputData.getString(WEAR_PATCH_JSON)
        val origin = Prefs(applicationContext).server ?: return Result.success().also { addFailed(addText, addId, emptySet()) }
        if (inputData.getString("wearServer")?.let { it != origin } == true) return rejectedWearAction(0)
        if (!wearPatchId.isNullOrEmpty() && !wearPatchJson.isNullOrEmpty()) {
            val code = withContext(Dispatchers.IO) { writeWearAction(origin, wearPatchId, wearPatchJson, wearHabit) }
            if (code !in 200..299) {
                if (code == 0 || code == 408 || code == 429 || code >= 500) return Result.retry()
                return rejectedWearAction(code)
            }
        }
        // android-widget-list D2: a widget run takes every tick queued so far; a later run of the
        // chain that finds the queue empty has nothing to do.
        val path = if (inputData.getBoolean(WIDGET_RUN, false)) WidgetStore.takeCompletePath(applicationContext) ?: return Result.success()
        else if (addText != null && addId != null) QuickAddNotification.replyPath(addText, addId, inputData.getString("wearWorkspace"), inputData.getString("wearProject"))
        else inputData.getString("path")?.takeIf { it.startsWith("/") } ?: "/"
        var result: String? = null
        var heard = false
        var loadFailed = false
        withContext(Dispatchers.Main) {
            val web = WebView(applicationContext)
            web.settings.javaScriptEnabled = true
            web.settings.domStorageEnabled = true
            web.webViewClient = object : WebViewClient() {
                // The hidden run never leaves the server's origin and never opens anything: when a
                // login wall's session has expired, its redirect is dropped and the run ends quietly
                // (the next time the app is opened, the wall asks in the app).
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                    !SignInFlow.hiddenRunStays(request.url.toString(), origin)

                // #2183: the page itself did not load (no network, the server down or answering an error).
                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    if (request.isForMainFrame) loadFailed = true
                }

                override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                    if (request.isForMainFrame) loadFailed = true
                }
            }
            val done = CompletableDeferred<Unit>()
            Bridge(applicationContext, origin, null) { r -> result = r; done.complete(Unit) }.install(web)
            web.loadUrl(origin + path)
            try { heard = awaitBackgroundDone(done, LIMIT_MS) } finally { web.stopLoading(); web.destroy() }
        }
        if (inputData.getString("wearServer") != null && (path.contains("complete=") || addId != null) &&
            (!heard || loadFailed || runFailed(result) || (addId != null && addId !in QuickAddNotification.added(result)))) return Result.retry()
        addFailed(addText, addId, QuickAddNotification.added(result))
        return if (retriesAction(path, heard, loadFailed, result, runAttemptCount)) Result.retry() else Result.success()
    }

    /** Terminal for this action. Failing a WorkManager chain would also discard the later taps. */
    private fun rejectedWearAction(status: Int): Result {
        val context = applicationContext
        android.util.Log.w("OpenTodoWear", "Watch action rejected (status=$status)")
        if (Scheduler.notificationsAllowed(context)) {
            Notifier.ensureChannel(context)
            val notice = NotificationCompat.Builder(context, Notifier.CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(context.getString(R.string.app_name))
                .setContentText(context.getString(R.string.wear_action_failed))
                .setContentIntent(Notifier.open(context, "/", id.hashCode()))
                .setAutoCancel(true)
                .build()
            try { context.getSystemService(NotificationManager::class.java).notify(id.hashCode(), notice) }
            catch (_: SecurityException) { /* Notification permission changed after the check. */ }
        }
        return Result.success(workDataOf("httpStatus" to status))
    }

    /** Sends a same-origin REST `PATCH /api/v1/tasks/{id}` using the WebView's session cookie (wear-companion). */
    private fun writeWearAction(origin: String, taskId: String, jsonBody: String, habit: Boolean): Int {
        val id = URLEncoder.encode(taskId, "UTF-8")
        val url = if (habit) "$origin/api/v1/habits/$id/log" else "$origin/api/v1/tasks/$id"
        val cookies = try { CookieManager.getInstance().getCookie(url) } catch (e: Exception) { null }
        val conn = try { URL(url).openConnection() as HttpURLConnection } catch (e: Exception) { return 0 }
        return try {
            conn.instanceFollowRedirects = false
            conn.requestMethod = if (habit) "POST" else "PATCH"
            conn.connectTimeout = 15_000
            conn.readTimeout = 15_000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("Origin", origin)
            conn.setRequestProperty("Sec-Fetch-Site", "same-origin")
            if (!cookies.isNullOrBlank()) conn.setRequestProperty("Cookie", cookies)
            conn.outputStream.use { it.write(jsonBody.toByteArray(Charsets.UTF_8)) }
            conn.responseCode
        } catch (e: Exception) {
            0
        } finally {
            conn.disconnect()
        }
    }

    /** A reply the run did not save comes back as a notification that opens quick add with it (D4). */
    private fun addFailed(text: String?, id: String?, added: Set<String>) {
        if (text != null && id != null && id !in added) QuickAddNotification.failed(applicationContext, text, id)
    }

    /**
     * An expedited widget run on Android 11 and earlier runs as a foreground service, which needs
     * a notification: a silent one on a low "Syncing" channel, gone when the run ends. Android 12
     * and later run expedited work as a job and never ask for it.
     */
    override suspend fun getForegroundInfo(): ForegroundInfo {
        val nm = applicationContext.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(SYNC_CHANNEL, applicationContext.getString(R.string.channel_sync), NotificationManager.IMPORTANCE_MIN).apply { setShowBadge(false) })
        val n = NotificationCompat.Builder(applicationContext, SYNC_CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(applicationContext.getString(R.string.channel_sync))
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setSilent(true)
            .setOngoing(true)
            .build()
        return ForegroundInfo(SYNC_NOTIFICATION, n)
    }

    companion object {
        const val LIMIT_MS = 90_000L
        /** Runs of one notification action at most, the first included (#2183). */
        const val ACTION_ATTEMPTS = 5
        const val WIDGET_RUN = "widget"
        const val QUICK_ADD_TEXT = "quickAddText"
        const val QUICK_ADD_ID = "quickAddId"
        const val WEAR_PATCH_ID = "wearPatchId"
        const val WEAR_PATCH_JSON = "wearPatchJson"
        private const val SYNC_CHANNEL = "sync"
        private const val SYNC_NOTIFICATION = 7301
    }
}

/** Waits for the web app's `backgroundDone()`, at most [limitMs]: true when it came, false at the limit. */
internal suspend fun awaitBackgroundDone(done: Deferred<Unit>, limitMs: Long): Boolean =
    withTimeoutOrNull(limitMs) { done.await() } != null

/**
 * #2183: whether a notification action's run ([path], as ReminderSchedule.actionPath writes it)
 * is run again: its `backgroundDone` [result] says `failed`, or the web app was not [heard]
 * because its page did not load ([loadFailed]), and fewer than [HiddenRunWorker.ACTION_ATTEMPTS]
 * runs were made ([attempt] counts from 0). A page that loaded and was not heard (an older web
 * app, which applies the action without saying so) is not run again.
 */
internal fun retriesAction(path: String, heard: Boolean, loadFailed: Boolean, result: String?, attempt: Int): Boolean =
    path.startsWith("/?reminder=") && (runFailed(result) || (!heard && loadFailed)) && attempt + 1 < HiddenRunWorker.ACTION_ATTEMPTS

/** The `failed` of a run's `backgroundDone(json)`; false for none, an older web app or malformed JSON. */
internal fun runFailed(json: String?): Boolean = try {
    JSONObject(json ?: return false).optBoolean("failed", false)
} catch (e: Exception) {
    false
}

object HiddenRun {
    private val connected = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    private const val PERIODIC = "refresh"
    private const val PUSHED = "pushed"
    // Keep already-enqueued watch actions in their original order across upgrades.
    private const val WATCH = "widget"
    private const val WIDGET = "widget-local"

    /** Returns after the phone has durably accepted the watch request. Its UUID also deduplicates lost replies. */
    fun receiveWearAction(context: Context, id: java.util.UUID, action: WearProtocol.Action): Boolean {
        val prefs = Prefs(context)
        val server = prefs.server ?: return false
        val wm = WorkManager.getInstance(context)
        if (wm.getWorkInfoById(id).get() != null) return true
        val input = when (action) {
            is WearProtocol.Action.Add -> workDataOf(
                HiddenRunWorker.QUICK_ADD_TEXT to action.text, HiddenRunWorker.QUICK_ADD_ID to action.id,
                "wearWorkspace" to action.workspaceId, "wearProject" to action.projectId,
            )
            is WearProtocol.Action.Edit -> workDataOf(HiddenRunWorker.WEAR_PATCH_ID to action.taskId, HiddenRunWorker.WEAR_PATCH_JSON to WearProtocol.editPatchJson(action))
            is WearProtocol.Action.Uncomplete -> workDataOf(HiddenRunWorker.WEAR_PATCH_ID to action.taskId, HiddenRunWorker.WEAR_PATCH_JSON to WearProtocol.uncompletePatchJson())
            is WearProtocol.Action.Complete -> {
                val entry = action.date?.let { "${action.taskId}@$it" } ?: action.taskId
                workDataOf("path" to "/?complete=" + URLEncoder.encode(entry, "UTF-8"))
            }
            is WearProtocol.Action.Habit -> {
                val model = runCatching { JSONObject(prefs.widget ?: "{}") }.getOrNull()
                val habits = model?.optJSONArray("habits")
                val row = (0 until (habits?.length() ?: 0)).mapNotNull { habits?.optJSONObject(it) }.find { it.optString("id") == action.habitId }
                val checked = action.checked ?: (row?.optBoolean("checked") != true)
                val body = JSONObject().put("date", action.date ?: WidgetModel.parse(prefs.widget)?.logicalToday()?.toString() ?: java.time.LocalDate.now().toString())
                    .put("timezone", java.util.TimeZone.getDefault().id)
                val goal = row?.optDouble("goal")?.takeIf { it.isFinite() && it > 0 }
                if (action.amount != null || goal != null) body.put("set_amount", action.amount ?: if (checked) goal else 0.0)
                else body.put("state", if (checked) "done" else "clear")
                workDataOf("wearHabit" to true, HiddenRunWorker.WEAR_PATCH_ID to action.habitId, HiddenRunWorker.WEAR_PATCH_JSON to body.toString())
            }
            WearProtocol.Action.Refresh -> workDataOf("path" to "/")
        }
        val request = OneTimeWorkRequestBuilder<HiddenRunWorker>().setId(id)
            .setInputData(androidx.work.Data.Builder().putAll(input).putString("wearServer", server).build())
        if (action !is WearProtocol.Action.Add && action !is WearProtocol.Action.Complete) request.setConstraints(connected)
        wm.enqueueUniqueWork(WATCH, ExistingWorkPolicy.APPEND_OR_REPLACE, request.build()).result.get()
        return true
    }

    fun schedulePeriodic(context: Context) {
        if (Prefs(context).server == null) return
        val req = PeriodicWorkRequestBuilder<HiddenRunWorker>(1, TimeUnit.HOURS)
            .setConstraints(connected)
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    /** A notification action: applied locally at once and synced when there is a network; run again when it was not stored (#2183). */
    fun enqueueOnce(context: Context, path: String) {
        // Five runs over about a quarter of an hour (#2183).
        val req = OneTimeWorkRequestBuilder<HiddenRunWorker>()
            .setInputData(workDataOf("path" to path))
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
            .build()
        WorkManager.getInstance(context).enqueue(req)
    }

    /**
     * A reply in the quick-add notification (android-quick-add-notification D4): expedited when
     * the system allows, like a widget tick. The id goes with the text, so a run WorkManager
     * repeats after the process died finds the task it created and adds nothing twice.
     */
    fun enqueueQuickAdd(context: Context, text: String, id: String) {
        val req = OneTimeWorkRequestBuilder<HiddenRunWorker>()
            .setInputData(workDataOf(HiddenRunWorker.QUICK_ADD_TEXT to text, HiddenRunWorker.QUICK_ADD_ID to id))
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .build()
        WorkManager.getInstance(context).enqueue(req)
    }

    /**
     * A tap on the Today widget's completion circle (android-widget-list D2): a run that completes
     * every tick queued when it starts (WidgetStore.takeCompletePath), so quick ticks share one
     * web view; appended to one chain, so a tick made while a run is going gets the next run, and
     * each id is sent once. Expedited when the system allows, else as soon as it can. Like a
     * notification action, applied locally at once and synced when there is a network.
     */
    fun enqueueWidgetRun(context: Context) {
        if (Prefs(context).server == null) return
        val req = OneTimeWorkRequestBuilder<HiddenRunWorker>()
            .setInputData(workDataOf(HiddenRunWorker.WIDGET_RUN to true))
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(WIDGET, ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }

    /**
     * A Wear OS task reopen or edit (wear-companion): runs on the same serial queue as widget
     * ticks so an undo never races an in-flight completion, patches via REST, then refreshes the
     * hidden WebView so widgets and Wear converge.
     */
    fun enqueueWearPatch(context: Context, taskId: String, patchJson: String) {
        if (Prefs(context).server == null) return
        val req = OneTimeWorkRequestBuilder<HiddenRunWorker>()
            .setConstraints(connected)
            .setInputData(workDataOf(HiddenRunWorker.WEAR_PATCH_ID to taskId, HiddenRunWorker.WEAR_PATCH_JSON to patchJson))
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(WATCH, ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }

    /**
     * After a pushed reminder or a changed push endpoint (shell-push D4): one run that syncs and
     * hands over the schedule, the widget and the endpoint. Several messages at once share it.
     */
    fun enqueueRefresh(context: Context) {
        if (Prefs(context).server == null) return
        val req = OneTimeWorkRequestBuilder<HiddenRunWorker>()
            .setConstraints(connected)
            .setInputData(workDataOf("path" to "/"))
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(PUSHED, ExistingWorkPolicy.KEEP, req)
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelAllWork()
    }
}
