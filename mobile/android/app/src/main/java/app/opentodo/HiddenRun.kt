package app.opentodo

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.work.ForegroundInfo
import androidx.work.OutOfQuotaPolicy
import android.webkit.ClientCertRequest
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
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.TimeZone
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
        // android-widget-list D2: a widget run takes every tick queued so far; a later run of the
        // chain that finds the queue empty has nothing to do.
        val prefs = Prefs(applicationContext)
        val widgetRun = inputData.getBoolean(WIDGET_RUN, false)
        val fallbackHabits = ArrayList<String>()
        val confirmedHabits = mutableSetOf<String>()
        val habitRun = inputData.getBoolean(HABIT_RUN, false)
        var retryHabits = false
        val path = if (widgetRun) {
            val taskIds = prefs.widgetTaskBatch()
            if (taskIds.isEmpty()) return Result.success()
            WidgetStore.completePath(taskIds)
        } else if (habitRun) {
            val model = HabitModel.parse(prefs.widget)
            val habitEntries = prefs.habitBatch(model)
            if (habitEntries.isEmpty()) return Result.success()
            val tz = TimeZone.getDefault().id
            for (entry in habitEntries) {
                val action = HabitCompat.parseWireEntry(entry)
                if (action == null) { prefs.acknowledgeHabit(entry); continue }
                val body = HabitCompat.restLogBody(action, model?.habit(action.id), tz)
                when (withContext(Dispatchers.IO) { postHabitLog(origin, action.id, body) }) {
                    HabitRestResult.OK -> prefs.acknowledgeHabit(entry)
                    HabitRestResult.RETRY -> retryHabits = true
                    HabitRestResult.FALLBACK -> fallbackHabits += entry
                }
            }
            WidgetStore.widgetActionPath(emptyList(), fallbackHabits) ?: run {
                // Publication can take a full hidden run. Keep the serialized tap queue free
                // for the next REST write while the normal coalesced refresh updates widgets.
                HiddenRun.enqueueRefresh(applicationContext)
                return if (retryHabits) Result.retry() else Result.success()
            }
        }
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
                    if (!fromCopy.get() && ShellCache.networkError(error.errorCode) && store.hasShell()) timer.post { openCopy() }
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
            val habitDone = CompletableDeferred<Unit>()
            val hasHabitAction = fallbackHabits.isNotEmpty()
            fun confirm(matches: (HabitCompat.HabitAction) -> Boolean) {
                for (entry in fallbackHabits) {
                    if (HabitCompat.parseWireEntry(entry)?.let(matches) == true) confirmedHabits += entry
                }
                if (confirmedHabits.size == fallbackHabits.size) habitDone.complete(Unit)
            }
            var lastPublication: HabitModel? = null
            val bridge = Bridge(
                context = applicationContext,
                origin = origin,
                host = null,
                backgroundDone = { r ->
                    result = r
                    val receipts = habitReceipts(r)
                    confirm { it in receipts || lastPublication?.let { model -> publishedHabitMatches(model, it) } == true }
                    done.complete(Unit)
                },
                habitPublication = { model ->
                    lastPublication = model
                    if (done.isCompleted) confirm { publishedHabitMatches(model, it) }
                },
                compatHabitDone = { lastPublication?.let { model -> confirm { publishedHabitMatches(model, it) } } },
            )
            bridge.install(web)
            if (hasHabitAction && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(web, HabitCompat.toggleScript(HabitModel.parse(prefs.widget)?.logicalToday()?.toString() ?: java.time.LocalDate.now().toString()), setOf(origin))
            }
            web.loadUrl(url)
            // A server that never answers (a home address seen from another network) opens the copy too.
            timer.postDelayed({ if (!answered.get() && !fromCopy.get() && store.hasShell()) openCopy() }, COPY_DEADLINE_MS)
            try {
                withTimeoutOrNull(LIMIT_MS) {
                    if (hasHabitAction) habitDone.await() else done.await()
                }
                heard = done.isCompleted
            } finally {
                timer.removeCallbacksAndMessages(null)
                web.stopLoading()
                web.destroy()
            }
        }
        if (habitRun) {
            confirmedHabits.forEach(prefs::acknowledgeHabit)
            if (retryHabits || confirmedHabits.size < fallbackHabits.size) return Result.retry()
        }
        // Failed ticks stay in the active batch until the next run.
        if (widgetRun && !notStored(heard, loadFailed, result)) prefs.acknowledgeWidgetTasks()
        addFailed(addText, addId, QuickAddNotification.added(result))
        val again = if (widgetRun) retriesWidget(heard, loadFailed, result, runAttemptCount) else retriesAction(path, heard, loadFailed, result, runAttemptCount)
        return if (again) Result.retry() else Result.success()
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
            ClientCerts.secure(applicationContext, conn)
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
                in 200..299 -> if (conn.contentType?.substringBefore(';')?.trim()?.equals("application/json", ignoreCase = true) == true)
                    HabitRestResult.OK else HabitRestResult.FALLBACK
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
        /** How long a run waits for the server's page before it opens the phone's copy (#2795). */
        const val COPY_DEADLINE_MS = 10_000L
        /** Runs of one notification action at most, the first included (#2183). */
        const val ACTION_ATTEMPTS = 5
        const val WIDGET_RUN = "widget"
        const val HABIT_RUN = "habit"
        const val QUICK_ADD_TEXT = "quickAddText"
        const val QUICK_ADD_ID = "quickAddId"
        private const val HABIT_LOG_TAG = "OpenTodoHabit"
        private const val SYNC_CHANNEL = "sync"
        private const val SYNC_NOTIFICATION = 7301
    }
}

/** Older bundles can confirm a date through a fresh widget publication. */
internal fun publishedHabitMatches(model: HabitModel, action: HabitCompat.HabitAction): Boolean {
    if (model.locked) return false
    val habit = model.habit(action.id) ?: return false
    if (action.amount != null) return model.today == action.date && habit.amount == action.amount
    val day = habit.days.find { it.day == action.date } ?: return false
    return when (action.op) {
        HabitPending.OP_CHECK -> day.state == "done"
        HabitPending.OP_TINY -> day.state == "tiny"
        else -> day.state in setOf("missed", "pending", "rest", "blank")
    }
}

/** A web bundle with dated actions acknowledges each operation it stored. */
internal fun habitReceipts(json: String?): Set<HabitCompat.HabitAction> {
    val entries = try { JSONObject(json ?: return emptySet()).optJSONArray("habits") } catch (_: Exception) { null } ?: return emptySet()
    return buildSet {
        for (i in 0 until entries.length()) {
            val item = entries.optJSONObject(i) ?: continue
            add(HabitCompat.HabitAction(item.optString("id"), item.optString("date"), item.optString("op"),
                item.optDouble("amount").takeIf { it.isFinite() && it >= 0 }))
        }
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

    // Declare network use so Android can grant background network access when it runs the job.
    private val connected = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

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

    /** Serialize each queue independently so offline task ticks can use the cached app immediately. */
    fun enqueueWidgetRun(context: Context, habit: Boolean = false) {
        if (Prefs(context).server == null) return
        val key = if (habit) HiddenRunWorker.HABIT_RUN else HiddenRunWorker.WIDGET_RUN
        val req = OneTimeWorkRequestBuilder<HiddenRunWorker>()
            .setInputData(workDataOf(key to true))
            .apply { if (habit) setConstraints(connected) }
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(key, ExistingWorkPolicy.APPEND_OR_REPLACE, req)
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
