package app.opentodo

import android.content.Context
import android.content.SharedPreferences

/** App-private settings: the server, the handed-over schedule, location reminders and widget data, the quick-add notification, the wrapped key. Never backed up. */
class Prefs(context: Context) {
    private val p: SharedPreferences = context.applicationContext.getSharedPreferences("opentodo", Context.MODE_PRIVATE)

    var server: String?
        get() = p.getString("server", null)
        set(v) = p.edit().putString("server", v).apply()

    var reminders: String
        get() = p.getString("reminders", "[]") ?: "[]"
        set(v) = p.edit().putString("reminders", v).apply()

    /** The handed-over location reminders (location-reminders D3), stored only while background location is granted. */
    var geofences: String
        get() = p.getString("geofences", "") ?: ""
        set(v) = p.edit().putString("geofences", v).apply()

    /** The location reminders registered as proximity alerts now (at most 19). */
    var geofencesRegistered: String
        get() = p.getString("geofencesRegistered", "") ?: ""
        set(v) = p.edit().putString("geofencesRegistered", v).apply()

    /** The ranking anchor: the one position kept, `{lat, lon}`; never logged or handed to the web view. */
    var geofenceAnchor: String?
        get() = p.getString("geofenceAnchor", null)
        set(v) = p.edit().apply { if (v == null) remove("geofenceAnchor") else putString("geofenceAnchor", v) }.apply()

    /** Per location reminder, when it last notified: `{id: ms}`. */
    var geofencesFired: String
        get() = p.getString("geofencesFired", "{}") ?: "{}"
        set(v) = p.edit().putString("geofencesFired", v).apply()

    /** Per reminder, the fire time it was last shown for (shell-push D4: alarm and push show it once): `{id: ms}`. */
    var remindersShown: String
        get() = p.getString("remindersShown", "{}") ?: "{}"
        set(v) = p.edit().putString("remindersShown", v).apply()

    /** Per reminder, the fire time it was last answered for (android-urgent-alarms D2: one answer per firing): `{id: ms}`. */
    var remindersActed: String
        get() = p.getString("remindersActed", "{}") ?: "{}"
        set(v) { p.edit().putString("remindersActed", v).commit() }

    /**
     * The UnifiedPush registration (shell-push D3): token, distributor, endpoint and the Web Push
     * keys, private key included. It never leaves the phone and goes with the server's data.
     */
    var push: String?
        get() = p.getString("push", null)
        set(v) = p.edit().apply { if (v == null) remove("push") else putString("push", v) }.apply()

    /** The last Focus session the web app published (focus-live-activity D7), only while one runs or is paused. */
    var focus: String?
        get() = p.getString("focus", null)
        set(v) = p.edit().apply { if (v == null) remove("focus") else putString("focus", v) }.apply()

    /** The last `theme` event the web app sent (native-kit D2), drawn at the next cold start before the page is ready. */
    var theme: String?
        get() = p.getString("theme", null)
        set(v) = p.edit().apply { if (v == null) remove("theme") else putString("theme", v) }.apply()

    /** Native screens (native-default D1): this device's switch, never synced; on unless the person turned it off. */
    var nativeScreens: Boolean
        get() = p.getBoolean("nativeScreens", true)
        set(v) = p.edit().putBoolean("nativeScreens", v).apply()

    /** The server the frame's cold-start picture was taken on (native-chrome-android D5). */
    var frameColdServer: String?
        get() = p.getString("frameColdServer", null)
        set(v) = p.edit().apply { if (v == null) remove("frameColdServer") else putString("frameColdServer", v) }.apply()

    /** The app build that took that picture: an update drops it. */
    var frameColdBuild: String?
        get() = p.getString("frameColdBuild", null)
        set(v) = p.edit().apply { if (v == null) remove("frameColdBuild") else putString("frameColdBuild", v) }.apply()

    /** The counts drawn with that picture. */
    var frameColdCounts: String?
        get() = p.getString("frameColdCounts", null)
        set(v) = p.edit().apply { if (v == null) remove("frameColdCounts") else putString("frameColdCounts", v) }.apply()

    /** The route of the cold-start picture, and its day when it is Today's. */
    var frameColdRoute: String?
        get() = p.getString("frameColdRoute", null)
        set(v) = p.edit().apply { if (v == null) remove("frameColdRoute") else putString("frameColdRoute", v) }.apply()

    var frameColdDay: String?
        get() = p.getString("frameColdDay", null)
        set(v) = p.edit().apply { if (v == null) remove("frameColdDay") else putString("frameColdDay", v) }.apply()

    /** The running session's Pause/Resume token (Focus.EXTRA_TOKEN); none outside a session. */
    var focusToken: String?
        get() = p.getString("focusToken", null)
        set(v) = p.edit().apply { if (v == null) remove("focusToken") else putString("focusToken", v) }.apply()

    var widget: String?
        get() = p.getString("widget", null)
        set(v) = p.edit().putString("widget", v).apply()

    /** A picker left open must lose its list names as soon as the publication locks or clears. */
    fun observeWidget(onChange: (String?) -> Unit): () -> Unit {
        val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
            if (key == "widget" || key == null) onChange(widget)
        }
        p.registerOnSharedPreferenceChangeListener(listener)
        onChange(widget)
        return { p.unregisterOnSharedPreferenceChangeListener(listener) }
    }

    /** Completions ticked on the Today widget and not yet confirmed by a publication (WidgetPending): `{taskId: ms}`. */
    var widgetPending: String?
        get() = p.getString("widgetPending", null)
        set(v) = p.edit().apply { if (v == null) remove("widgetPending") else putString("widgetPending", v) }.apply()

    /** android-notification-actions D1: device-local list of 1..3 reminder notification action wire keys. */
    var notificationActions: String?
        get() = p.getString("notificationActions", null)
        set(v) = p.edit().apply { if (v == null) remove("notificationActions") else putString("notificationActions", v) }.apply()

    /** The month a Calendar widget shows, counted from the current one (android-upcoming-calendar-widgets D4); 0 removes it. */
    fun calendarOffset(widgetId: Int): Int = p.getInt("calendarOffset:$widgetId", 0)

    fun setCalendarOffset(widgetId: Int, offset: Int) =
        p.edit().apply { if (offset == 0) remove("calendarOffset:$widgetId") else putInt("calendarOffset:$widgetId", offset) }.apply()

    /** The project a Project widget shows (android-project-widget D2): this home screen's choice, never synced; null removes it. */
    fun widgetProject(widgetId: Int): String? = p.getString("widgetProject:$widgetId", null)

    /** Null follows All workspaces. Store explicit ids under the same prefix so sign-out clears both. */
    fun widgetWorkspaces(widgetId: Int): Set<String>? = p.getStringSet("widgetProject:workspaces:$widgetId", null)

    fun setWidgetProject(widgetId: Int, projectId: String?, workspaces: Set<String>? = null) =
        p.edit().putString("widgetProject:$widgetId", projectId)
            .putStringSet("widgetProject:workspaces:$widgetId", workspaces).apply()

    /** Every Project widget's choice (WidgetStore.clear: signing out). */
    fun clearWidgetProjects() = p.edit().apply { p.all.keys.filter { it.startsWith("widgetProject:") }.forEach { remove(it) } }.apply()

    /** Per-widget theme override (android-widget-theme): system (default), light, or dark. */
    fun widgetTheme(widgetId: Int): WidgetTheme = WidgetTheme.parse(p.getString("widgetTheme:$widgetId", null))

    /** A widget's side and the account's theme colours it wears (glow-and-widget-colours D2). */
    fun widgetLook(widgetId: Int): WidgetLook = WidgetLook(widgetTheme(widgetId), WidgetTheme.appColours(theme), widgetOpacity(widgetId))

    /** calendar-widget-titles D4: how solid a widget's background is, in percent (100: as it always was). */
    fun widgetOpacity(widgetId: Int): Int = p.getInt("widgetOpacity:$widgetId", 100).coerceIn(0, 100)

    fun setWidgetOpacity(widgetId: Int, percent: Int) =
        p.edit().apply { if (percent >= 100) remove("widgetOpacity:$widgetId") else putInt("widgetOpacity:$widgetId", percent.coerceIn(0, 100)) }.apply()

    /** calendar-widget-titles D3: whether a Calendar widget lists the tasks completed on each day. */
    fun calendarCompleted(widgetId: Int): Boolean = p.getBoolean("calendarCompleted:$widgetId", false)

    fun setCalendarCompleted(widgetId: Int, on: Boolean) =
        p.edit().apply { if (!on) remove("calendarCompleted:$widgetId") else putBoolean("calendarCompleted:$widgetId", true) }.apply()

    fun setWidgetTheme(widgetId: Int, theme: WidgetTheme) =
        p.edit().apply {
            if (theme == WidgetTheme.SYSTEM) remove("widgetTheme:$widgetId") else putString("widgetTheme:$widgetId", theme.wire)
        }.apply()

    /** Every widget's theme override (WidgetStore.clear). */
    fun clearWidgetThemes() = p.edit().apply { p.all.keys.filter { it.startsWith("widgetTheme:") }.forEach { remove(it) } }.apply()

    /** The Quick add preset of a QuickAddWidget instance (android-quick-add-presets D2); null removes it. */
    fun widgetQuickAdd(widgetId: Int): String? = p.getString("widgetQuickAdd:$widgetId", null)

    fun setWidgetQuickAdd(widgetId: Int, json: String?) =
        p.edit().apply { if (json == null) remove("widgetQuickAdd:$widgetId") else putString("widgetQuickAdd:$widgetId", json) }.apply()

    /** Every Quick add widget's preset (WidgetStore.clear: signing out). */
    fun clearWidgetQuickAdds() = p.edit().apply { p.all.keys.filter { it.startsWith("widgetQuickAdd:") }.forEach { remove(it) } }.apply()

    /** The habit a Habit widget tracks (android-habit-widget D2): this home screen's choice, never synced; null removes it. */
    fun widgetHabit(widgetId: Int): String? = p.getString("widgetHabit:$widgetId", null)

    fun setWidgetHabit(widgetId: Int, habitId: String?) =
        p.edit().apply { if (habitId == null) remove("widgetHabit:$widgetId") else putString("widgetHabit:$widgetId", habitId) }.apply()

    /** Whether a single-Habit widget shows the optional lower-right tiny-habit button (off by default). */
    fun widgetHabitTiny(widgetId: Int): Boolean = p.getBoolean("widgetHabitTiny:$widgetId", false)

    fun setWidgetHabitTiny(widgetId: Int, enabled: Boolean) =
        p.edit().apply { if (enabled) putBoolean("widgetHabitTiny:$widgetId", true) else remove("widgetHabitTiny:$widgetId") }.apply()

    /** Every Habit widget's choice (WidgetStore.clear: signing out). */
    fun clearWidgetHabits() = p.edit().apply {
        p.all.keys.filter { it.startsWith("widgetHabit:") || it.startsWith("widgetHabitTiny:") }.forEach { remove(it) }
    }.apply()

    /** Optimistic Habit widget toggles not yet confirmed by a publication (HabitPending). */
    var habitPending: String?
        get() = p.getString("habitPending", null)
        set(v) = p.edit().apply { if (v == null) remove("habitPending") else putString("habitPending", v) }.apply()

    /** Every Calendar widget's month (WidgetStore.clear). */
    fun clearCalendarOffsets() = p.edit().apply { p.all.keys.filter { it.startsWith("calendarOffset:") }.forEach { remove(it) } }.apply()

    /** Adds a tick to the ids the next background run completes (android-widget-list D2). */
    fun queueWidgetCompletion(taskId: String) = synchronized(LOCK) {
        val queue = queueOf(p.getString("widgetQueue", null))
        if (taskId !in queue) p.edit().putString("widgetQueue", org.json.JSONArray(queue + taskId).toString()).commit()
    }

    /** The queued ids, removed from the queue at once, so each is sent to the web app once. */
    fun takeWidgetQueue(): List<String> = synchronized(LOCK) {
        val queue = queueOf(p.getString("widgetQueue", null))
        if (queue.isNotEmpty()) p.edit().remove("widgetQueue").commit()
        queue
    }

    private fun queueOf(json: String?): List<String> = try {
        val a = org.json.JSONArray(json ?: "[]")
        (0 until a.length()).map { a.optString(it) }.filter { it.isNotEmpty() }.take(WidgetModel.MAX_ROWS)
    } catch (e: Exception) { emptyList() }

    /**
     * android-urgent-alarms D4: the settings pages already opened for urgent reminders (`exact`,
     * `full-screen`), each once per device: kept apart, so signing out or changing server keeps them.
     */
    private val device: SharedPreferences = context.applicationContext.getSharedPreferences("opentodo-device", Context.MODE_PRIVATE)

    fun urgentAsked(page: String): Boolean = device.getBoolean("urgentAsked.$page", false)

    fun markUrgentAsked(page: String) = device.edit().putBoolean("urgentAsked.$page", true).apply()

    /** The last system bars the web app asked for (theme-engine D8), applied at the next launch before the page draws. */
    var systemBars: String?
        get() = p.getString("systemBars", null)
        set(v) = p.edit().putString("systemBars", v).apply()

    /** The quick-add notification's switch (android-quick-add-notification D1); off by default, gone with the server's data. */
    var quickAddNotification: Boolean
        get() = p.getBoolean("quickAddNotification", false)
        set(v) = p.edit().putBoolean("quickAddNotification", v).apply()

    /** Whether its Add task button takes a title inline (D3: false for an encrypted account). */
    var quickAddReply: Boolean
        get() = p.getBoolean("quickAddReply", false)
        set(v) = p.edit().putBoolean("quickAddReply", v).apply()

    /** The app lock (android-app-lock): off until the user turns it on in Settings, on this phone only. */
    var appLock: Boolean
        get() = p.getBoolean("appLock", false)
        set(v) = p.edit().putBoolean("appLock", v).apply()

    /** The account key, AES-GCM encrypted under the biometric Keystore key: base64 iv and ciphertext. */
    var wrappedKey: Pair<String, String>?
        get() {
            val iv = p.getString("keyIv", null) ?: return null
            val ct = p.getString("keyCt", null) ?: return null
            return iv to ct
        }
        set(v) {
            p.edit().apply { if (v == null) { remove("keyIv"); remove("keyCt") } else { putString("keyIv", v.first); putString("keyCt", v.second) } }.apply()
        }

    /** One device-local selection and its generation. No list names or task content. */
    var pinnedList: String?
        get() = p.getString("pinnedList", null)
        set(value) = p.edit().putString("pinnedList", value).apply()

    private companion object { val LOCK = Any() }

    /** Everything that belongs to the server: kept only the address when [keepServer]. */
    fun clearServerData(keepServer: Boolean) {
        val server = this.server
        p.edit().clear().commit()
        if (keepServer) this.server = server
    }
}
