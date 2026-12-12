package app.opentodo

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import androidx.core.app.NotificationCompat
import androidx.work.ForegroundInfo
import androidx.work.OutOfQuotaPolicy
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
import java.net.URLEncoder
import java.util.UUID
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
        val origin = Prefs(applicationContext).server ?: return Result.success().also { addFailed(addText, addId, emptySet()) }
        if (inputData.getString("wearServer")?.let { it != origin } == true) return rejectedWearAction()
        val wearAction = inputData.getString(WEAR_ACTION) ?: legacyWearAction(
            inputData.getString("wearPatchId"), inputData.getString("wearPatchJson"), inputData.getBoolean("wearHabit", false),
        )
        val wearRequest = wearAction?.let {
            JSONObject().put("id", id.toString()).put("action", it)
                .put("receivedAt", inputData.getLong(WEAR_RECEIVED_AT, 0)).toString()
        }
        // android-widget-list D2: a widget run takes every tick queued so far; a later run of the
        // chain that finds the queue empty has nothing to do.
        val path = if (wearRequest != null) WEAR_PATH
        else if (inputData.getBoolean(WIDGET_RUN, false)) WidgetStore.takeCompletePath(applicationContext) ?: return Result.success()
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
            Bridge(applicationContext, origin, null, wearAction = wearRequest) { r -> result = r; done.complete(Unit) }.install(web)
            web.loadUrl(origin + path)
            try { heard = awaitBackgroundDone(done, LIMIT_MS) } finally { web.stopLoading(); web.destroy() }
        }
        if (wearRequest != null) {
            return when (wearActionResult(result, id)) {
                "applied" -> Result.success()
                "rejected" -> rejectedWearAction()
                else -> if (runAttemptCount + 1 < ACTION_ATTEMPTS) Result.retry() else rejectedWearAction()
            }
        }
        if (inputData.getString("wearServer") != null && (path.contains("complete=") || addId != null) &&
            (!heard || loadFailed || runFailed(result) || (addId != null && addId !in QuickAddNotification.added(result)))) return Result.retry()
        addFailed(addText, addId, QuickAddNotification.added(result))
        return if (retriesAction(path, heard, loadFailed, result, runAttemptCount)) Result.retry() else Result.success()
    }

    /** Terminal for this action. Failing a WorkManager chain would also discard the later taps. */
    private fun rejectedWearAction(): Result {
        val context = applicationContext
        android.util.Log.w("OpenTodoWear", "Watch action was not saved")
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
        return Result.success()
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
        const val WEAR_ACTION = "wearAction"
        const val WEAR_RECEIVED_AT = "wearReceivedAt"
        private const val WEAR_PATH = "/?wearAction=1"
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

/** The WorkManager ID identifies the action even if the web app committed and the worker died. */
internal fun wearActionResult(result: String?, id: UUID): String? {
    val reply = runCatching { JSONObject(result ?: return null).optJSONObject("wear") }.getOrNull()
    return reply?.takeIf { it.optString("id") == id.toString() }?.optString("status")
}

/** Work accepted by older phone builds already holds the data in a different shape. */
internal fun legacyWearAction(id: String?, body: String?, habit: Boolean): String? {
    if (id.isNullOrEmpty() || body.isNullOrEmpty()) return null
    val patch = runCatching { JSONObject(body) }.getOrNull() ?: return null
    return JSONObject().put("id", id).put("kind", if (habit) "legacyHabit" else "legacyEdit").put("patch", patch).toString()
}

object HiddenRun {
    private val connected = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    private const val PERIODIC = "refresh"
    private const val PUSHED = "pushed"
    // Keep already-enqueued watch actions in their original order across upgrades.
    private const val WATCH = "widget"
    private const val WIDGET = "widget-local"

    /** Returns after the phone has durably accepted the watch request. Its UUID also deduplicates lost replies. */
    fun receiveWearAction(context: Context, id: UUID, action: WearProtocol.Action, raw: String): Boolean {
        val prefs = Prefs(context)
        val server = prefs.server ?: return false
        val wm = WorkManager.getInstance(context)
        if (wm.getWorkInfoById(id).get() != null) return true
        val input = when (action) {
            is WearProtocol.Action.Add -> workDataOf(
                HiddenRunWorker.QUICK_ADD_TEXT to action.text, HiddenRunWorker.QUICK_ADD_ID to action.id,
                "wearWorkspace" to action.workspaceId, "wearProject" to action.projectId,
            )
            is WearProtocol.Action.Edit, is WearProtocol.Action.Uncomplete, is WearProtocol.Action.Habit ->
                workDataOf(HiddenRunWorker.WEAR_ACTION to raw, HiddenRunWorker.WEAR_RECEIVED_AT to System.currentTimeMillis())
            is WearProtocol.Action.Complete -> {
                val entry = action.date?.let { "${action.taskId}@$it" } ?: action.taskId
                workDataOf("path" to "/?complete=" + URLEncoder.encode(entry, "UTF-8"))
            }
            WearProtocol.Action.Refresh -> workDataOf("path" to "/")
        }
        val request = OneTimeWorkRequestBuilder<HiddenRunWorker>().setId(id)
            .setInputData(androidx.work.Data.Builder().putAll(input).putString("wearServer", server).build())
        if (action == WearProtocol.Action.Refresh) request.setConstraints(connected)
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
