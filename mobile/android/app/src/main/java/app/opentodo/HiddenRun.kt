package app.opentodo

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.work.ForegroundInfo
import androidx.work.OutOfQuotaPolicy
import android.webkit.CookieManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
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
import java.util.TimeZone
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
        // android-widget-list D2: a widget run takes every tick queued so far; a later run of the
        // chain that finds the queue empty has nothing to do.
        val path = if (inputData.getBoolean(WIDGET_RUN, false)) {
            val prefs = Prefs(applicationContext)
            val taskIds = prefs.takeWidgetQueue()
            val habitEntries = prefs.takeHabitQueue()
            if (taskIds.isEmpty() && habitEntries.isEmpty()) return Result.success()
            val model = HabitModel.parse(prefs.widget)
            val tz = TimeZone.getDefault().id
            val fallbackHabits = ArrayList<String>()
            val retryHabits = ArrayList<String>()
            var appliedViaRest = false
            for (entry in habitEntries) {
                val action = HabitCompat.parseWireEntry(entry)
                if (action == null) continue
                val body = HabitCompat.restLogBody(action, model?.habit(action.id), tz)
                when (withContext(Dispatchers.IO) { postHabitLog(origin, action.id, body) }) {
                    HabitRestResult.OK -> appliedViaRest = true
                    HabitRestResult.RETRY -> retryHabits += entry
                    HabitRestResult.FALLBACK -> fallbackHabits += entry
                }
            }
            if (retryHabits.isNotEmpty()) {
                for (id in taskIds) prefs.queueWidgetCompletion(id)
                for (e in retryHabits) prefs.queueHabitAction(e, coalesce = false)
                for (e in fallbackHabits) prefs.queueHabitAction(e, coalesce = false)
                if (runAttemptCount + 1 < ACTION_ATTEMPTS) return Result.retry()
            }
            WidgetStore.widgetActionPath(taskIds, fallbackHabits) ?: if (appliedViaRest) "/" else return Result.success()
        }
        else if (addText != null && addId != null) QuickAddNotification.replyPath(addText, addId)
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
            val compatDone = CompletableDeferred<Unit>()
            val hasHabitAction = path.contains("habit=")
            val bridge = Bridge(
                context = applicationContext,
                origin = origin,
                host = null,
                backgroundDone = { r -> result = r; done.complete(Unit) },
                compatHabitDone = { compatDone.complete(Unit) },
            )
            bridge.install(web)
            if (hasHabitAction && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(web, HabitCompat.toggleScript(), setOf(origin))
            }
            web.loadUrl(origin + path)
            try {
                heard = awaitBackgroundDone(done, LIMIT_MS)
                if (hasHabitAction && !bridge.sawNativeHabits) {
                    withTimeoutOrNull(18_000L) { compatDone.await() }
                }
            } finally {
                web.stopLoading()
                web.destroy()
            }
        }
        addFailed(addText, addId, QuickAddNotification.added(result))
        return if (retriesAction(path, heard, loadFailed, result, runAttemptCount)) Result.retry() else Result.success()
    }

    private enum class HabitRestResult { OK, RETRY, FALLBACK }

    /**
     * Logs a widget habit toggle directly through `POST /api/v1/habits/{id}/log` using the
     * WebView's session cookie so the server writes genuine op-log entries immediately without
     * relying on DOM rendering in a hidden 0x0 WebView. Falls back to WebView if unsupported.
     */
    private fun postHabitLog(origin: String, habitId: String, jsonBody: String): HabitRestResult {
        val url = "$origin/api/v1/habits/${URLEncoder.encode(habitId, "UTF-8")}/log"
        val cookies = try {
            CookieManager.getInstance().getCookie(url)
        } catch (e: Exception) {
            Log.w(HABIT_LOG_TAG, "Habit log cookie lookup failed: ${e.javaClass.simpleName}")
            null
        }
        if (cookies.isNullOrBlank()) {
            Log.i(HABIT_LOG_TAG, "No session cookie for habit log, using WebView")
            return HabitRestResult.FALLBACK
        }
        val conn = try {
            URL(url).openConnection() as HttpURLConnection
        } catch (e: Exception) {
            Log.w(HABIT_LOG_TAG, "Habit log connection failed: ${e.javaClass.simpleName}")
            return HabitRestResult.RETRY
        }
        return try {
            conn.instanceFollowRedirects = false
            conn.requestMethod = "POST"
            conn.connectTimeout = 15_000
            conn.readTimeout = 15_000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("Origin", origin)
            conn.setRequestProperty("Sec-Fetch-Site", "same-origin")
            conn.setRequestProperty("Cookie", cookies)
            conn.outputStream.use { it.write(jsonBody.toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            Log.i(HABIT_LOG_TAG, "Habit log HTTP $code")
            when (code) {
                in 200..299 -> HabitRestResult.OK
                in 500..599 -> HabitRestResult.RETRY
                else -> HabitRestResult.FALLBACK
            }
        } catch (e: Exception) {
            Log.w(HABIT_LOG_TAG, "Habit log request failed: ${e.javaClass.simpleName}")
            HabitRestResult.RETRY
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
        private const val HABIT_LOG_TAG = "OpenTodoHabit"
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
    private const val PERIODIC = "refresh"
    private const val PUSHED = "pushed"
    private const val WIDGET = "widget"

    // Declare network use so Android can grant background network access when it runs the job.
    private val connected = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun schedulePeriodic(context: Context) {
        if (Prefs(context).server == null) return
        val req = PeriodicWorkRequestBuilder<HiddenRunWorker>(1, TimeUnit.HOURS)
            .setConstraints(connected)
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    /** A queued notification action runs when connected and retries when it was not stored (#2183). */
    fun enqueueOnce(context: Context, path: String) {
        // Five runs over about a quarter of an hour (#2183).
        val req = OneTimeWorkRequestBuilder<HiddenRunWorker>().setInputData(workDataOf("path" to path))
            .setConstraints(connected)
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
            .setConstraints(connected)
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .build()
        WorkManager.getInstance(context).enqueue(req)
    }

    /**
     * A widget tap queues a task completion or habit action. Each run drains the queued taps,
     * and the chain serializes taps made while a run is in progress. Expedited when quota allows.
     */
    fun enqueueWidgetRun(context: Context) {
        if (Prefs(context).server == null) return
        val req = OneTimeWorkRequestBuilder<HiddenRunWorker>()
            .setInputData(workDataOf(HiddenRunWorker.WIDGET_RUN to true))
            .setConstraints(connected)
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
            .setInputData(workDataOf("path" to "/"))
            .setConstraints(connected)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(PUSHED, ExistingWorkPolicy.KEEP, req)
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelAllWork()
    }
}
