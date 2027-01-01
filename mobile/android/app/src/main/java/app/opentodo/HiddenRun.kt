package app.opentodo

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.work.ForegroundInfo
import androidx.work.OutOfQuotaPolicy
import android.webkit.ClientCertRequest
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
import java.io.File
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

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
        if (inputData.getString(HABIT_SERVER)?.let { it != origin } == true) return Result.success()
        // android-widget-list D2: a widget run takes every tick queued so far; a later run of the
        // chain that finds the queue empty has nothing to do.
        val widgetRun = inputData.getBoolean(WIDGET_RUN, false)
        val ticks = if (widgetRun) Prefs(applicationContext).takeWidgetQueue().takeIf { it.isNotEmpty() } ?: return Result.success() else emptyList()
        val path = if (widgetRun) WidgetStore.completePath(ticks)
        else if (addText != null && addId != null) QuickAddNotification.replyPath(addText, addId)
        else inputData.getString("path")?.takeIf { it.startsWith("/") } ?: "/"
        // The phone's copy of the web app (native-shells, Offline start), as the visible app uses
        // it: without the server the run still opens the web app, which stores the action as an
        // operation on the phone and syncs it later (#2795).
        val store = ShellStore.open(File(applicationContext.filesDir, "shell-cache"), origin)
        val fromCopy = AtomicBoolean(false)
        val answered = AtomicBoolean(false)
        var result: String? = null
        var heard = false
        var loadFailed = false
        var networkFailed = false
        withContext(Dispatchers.Main) {
            val web = WebView(applicationContext)
            val timer = Handler(Looper.getMainLooper())
            val url = origin + path
            fun openCopy() {
                fromCopy.set(true)
                web.stopLoading()
                web.loadUrl(ShellCache.copyUrl(url, origin, store.paths()))
            }
            web.settings.javaScriptEnabled = true
            web.settings.domStorageEnabled = true
            web.webViewClient = object : WebViewClient() {
                // The hidden run never leaves the server's origin and never opens anything: when a
                // login wall's session has expired, its redirect is dropped and the run ends quietly
                // (the next time the app is opened, the wall asks in the app).
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                    !SignInFlow.hiddenRunStays(request.url.toString(), origin)

                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    if (SignInFlow.originOf(request.url.toString()) != origin) return null
                    if (!request.isForMainFrame) answered.set(true)
                    return if (fromCopy.get()) ShellCopy.answer(store, request) else null
                }

                override fun onPageCommitVisible(view: WebView, url: String?) {
                    answered.set(true)
                }

                override fun onPageFinished(view: WebView, url: String?) {
                    answered.set(true)
                }

                // #2183: the page itself did not load (no network, the server down or answering an error).
                // A network failure opens the copy once, when the phone has one.
                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    if (!request.isForMainFrame) return
                    if (ShellCache.networkError(error.errorCode)) networkFailed = true
                    if (!fromCopy.get() && networkFailed && store.hasShell()) timer.post { openCopy() }
                    else loadFailed = true
                }

                override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                    if (request.isForMainFrame) loadFailed = true
                }

                // The certificate chosen in the app for the server (android-client-certificates D2); a run never asks.
                override fun onReceivedClientCertRequest(view: WebView, request: ClientCertRequest) {
                    ClientCerts.answer(applicationContext, null, request)
                }
            }
            val done = CompletableDeferred<Unit>()
            Bridge(applicationContext, origin, null) { r -> result = r; done.complete(Unit) }.install(web)
            web.loadUrl(url)
            // A server that never answers (a home address seen from another network) opens the copy too.
            timer.postDelayed({ if (!answered.get() && !fromCopy.get() && store.hasShell()) openCopy() }, COPY_DEADLINE_MS)
            try { heard = awaitBackgroundDone(done, LIMIT_MS) } finally { timer.removeCallbacksAndMessages(null); web.stopLoading(); web.destroy() }
        }
        // A saved check-in needs only a sync. Replaying its tap could undo a later change.
        val syncOnly = inputData.getBoolean(HABIT_SYNC, false)
        if (syncOnly || path.startsWith("/habits?habit=")) {
            val offline = networkFailed || fromCopy.get()
            val pending = runCatching { JSONObject(result ?: "{}").optBoolean("syncPending") }.getOrDefault(false)
            if (syncOnly) {
                val incomplete = pending || !heard || loadFailed || runFailed(result)
                return if (offline || (incomplete && runAttemptCount + 1 < ACTION_ATTEMPTS)) Result.retry() else Result.success()
            }
            val entry = java.net.URLDecoder.decode(path.substringAfter("/habits?habit="), "UTF-8")
            if (retriesHabit(entry, result, runAttemptCount, offline)) return Result.retry()
            if (offline || pending) HiddenRun.enqueueHabitSync(applicationContext, origin)
            return Result.success()
        }
        addFailed(addText, addId, QuickAddNotification.added(result))
        // #2795: ticks the run did not store go back to the queue, for this run's next try or the next tick.
        if (widgetRun && notStored(heard, loadFailed, result)) ticks.forEach { Prefs(applicationContext).queueWidgetCompletion(it) }
        val again = if (widgetRun) retriesWidget(heard, loadFailed, result, runAttemptCount) else retriesAction(path, heard, loadFailed, result, runAttemptCount)
        return if (again) Result.retry() else Result.success()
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
        /** How long a run waits for the server's page before it opens the phone's copy (#2795). */
        const val COPY_DEADLINE_MS = 10_000L
        /** Runs of one notification action at most, the first included (#2183). */
        const val ACTION_ATTEMPTS = 5
        const val WIDGET_RUN = "widget"
        const val HABIT_SERVER = "habitServer"
        const val HABIT_SYNC = "habitSync"
        const val QUICK_ADD_TEXT = "quickAddText"
        const val QUICK_ADD_ID = "quickAddId"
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
    path.startsWith("/?reminder=") && notStored(heard, loadFailed, result) && attempt + 1 < HiddenRunWorker.ACTION_ATTEMPTS

/**
 * A cached engine can save a check-in offline. If it cannot, keep the dated work in
 * order until the server is reachable. Bound failures from a reachable engine so
 * one invalid action cannot permanently stall later check-ins.
 */
internal fun retriesHabit(entry: String, result: String?, attempt: Int, offline: Boolean): Boolean {
    val saved = runCatching {
        val receipts = JSONObject(result ?: "{}").getJSONArray("habits")
        if (receipts.length() != 1) return@runCatching false
        val receipt = receipts.getJSONObject(0)
        val wire = HabitPending.wireEntry(receipt.get("id") as String, receipt.get("date") as String, receipt.get("op") as String)
        if (!receipt.has("amount")) entry == wire
        else entry.startsWith("$wire~") && entry.substringAfterLast('~').toDoubleOrNull() == (receipt.get("amount") as Number).toDouble()
    }.getOrDefault(false)
    return !saved && (offline || attempt + 1 < HiddenRunWorker.ACTION_ATTEMPTS)
}

/** #2795: a widget run whose ticks were not stored puts them back in the queue and runs again, as a notification action does. */
internal fun retriesWidget(heard: Boolean, loadFailed: Boolean, result: String?, attempt: Int): Boolean =
    notStored(heard, loadFailed, result) && attempt + 1 < HiddenRunWorker.ACTION_ATTEMPTS

/** The run's action was not stored: the web app said so, or its page did not load and it was not heard. */
internal fun notStored(heard: Boolean, loadFailed: Boolean, result: String?): Boolean = runFailed(result) || (!heard && loadFailed)

/** The `failed` of a run's `backgroundDone(json)`; false for none, an older web app or malformed JSON. */
internal fun runFailed(json: String?): Boolean = try {
    JSONObject(json ?: return false).optBoolean("failed", false)
} catch (e: Exception) {
    false
}

object HiddenRun {
    private const val PERIODIC = "refresh"
    private const val PUSHED = "pushed"
    private const val WIDGET = "widget"

    fun schedulePeriodic(context: Context) {
        if (Prefs(context).server == null) return
        val req = PeriodicWorkRequestBuilder<HiddenRunWorker>(1, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    /** A notification action: applied locally at once and synced when there is a network; run again when it was not stored (#2183). */
    fun enqueueOnce(context: Context, path: String) {
        // Five runs over about a quarter of an hour (#2183).
        val req = OneTimeWorkRequestBuilder<HiddenRunWorker>().setInputData(workDataOf("path" to path))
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
     * every tick queued when it starts (Prefs.takeWidgetQueue), so quick ticks share one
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

    private const val HABITS = "habit-check-ins"

    fun enqueueHabit(context: Context, entry: String) {
        val origin = Prefs(context).server ?: return
        val path = "/habits?habit=" + java.net.URLEncoder.encode(entry, "UTF-8")
        val request = OneTimeWorkRequestBuilder<HiddenRunWorker>()
            .setInputData(workDataOf("path" to path, HiddenRunWorker.HABIT_SERVER to origin))
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(HABITS, ExistingWorkPolicy.APPEND_OR_REPLACE, request)
    }

    // Keep this separate from both taps (they must run offline) and push refreshes
    // (a refresh already running can have synced before this tap reached the outbox).
    internal suspend fun enqueueHabitSync(context: Context, origin: String) {
        val request = OneTimeWorkRequestBuilder<HiddenRunWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setInputData(workDataOf(HiddenRunWorker.HABIT_SYNC to true, HiddenRunWorker.HABIT_SERVER to origin))
            .build()
        // Persist the follow-up before the worker that saved the check-in exits.
        withContext(Dispatchers.IO) {
            WorkManager.getInstance(context).enqueueUniqueWork(HiddenRunWorker.HABIT_SYNC, ExistingWorkPolicy.REPLACE, request).result.get()
        }
    }

    fun clearHabits(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(HABITS)
        WorkManager.getInstance(context).cancelUniqueWork(HiddenRunWorker.HABIT_SYNC)
    }

    /**
     * After a pushed reminder or a changed push endpoint (shell-push D4): one run that syncs and
     * hands over the schedule, the widget and the endpoint. Several messages at once share it.
     * Expedited when the system allows, so it also runs while the phone sleeps
     * (android-withdraw-without-push D6), where an ordinary job can wait for hours.
     */
    fun enqueueRefresh(context: Context) {
        if (Prefs(context).server == null) return
        val req = OneTimeWorkRequestBuilder<HiddenRunWorker>()
            .setInputData(workDataOf("path" to "/"))
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(PUSHED, ExistingWorkPolicy.KEEP, req)
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelAllWork()
    }
}
