package app.opentodo

import android.content.Context
import org.json.JSONObject

/** Pure Wearable Data Layer protocol helpers shared between phone and tests (wear-companion D2). */
object WearProtocol {
    const val PATH_SNAPSHOT = "/opentodo/snapshot"
    const val PATH_ACTION = "/opentodo/action"
    const val KEY_JSON = "json"
    const val KEY_SENT_AT = "sentAt"

    private val DATE = Regex("""\d{4}-\d\d-\d\d""")

    sealed interface Action {
        data class Complete(val taskId: String, val date: String? = null) : Action
        data class Add(val text: String, val id: String) : Action
        data class Habit(val habitId: String) : Action
        data object Refresh : Action
    }

    fun parseAction(raw: String?): Action? {
        if (raw.isNullOrBlank() || raw.length > 4096) return null
        val o = try { JSONObject(raw) } catch (e: Exception) { return null }
        return when (o.optString("kind")) {
            "complete" -> {
                val id = o.optString("id").trim().take(200)
                if (id.isEmpty()) return null
                val date = o.optString("date").trim().takeIf { DATE.matches(it) }
                Action.Complete(id, date)
            }
            "add" -> {
                val text = o.optString("text").trim().take(QuickAddNotification.MAX_TEXT)
                if (text.isEmpty()) return null
                val id = o.optString("id").trim().take(128).ifEmpty { java.util.UUID.randomUUID().toString() }
                Action.Add(text, id)
            }
            "habit" -> {
                val id = o.optString("id").trim().take(200)
                if (id.isEmpty()) return null
                Action.Habit(id)
            }
            "refresh" -> Action.Refresh
            else -> null
        }
    }
}

/**
 * Phone-side entry point for Wear OS sync (wear-companion): forwards published widget snapshots
 * to [WearTransport] (Data Layer in debug/Play builds, no-op in F-Droid release) and handles
 * incoming watch actions through OpenTodo's existing background op-log paths.
 */
object WearSync {
    fun pushSnapshot(context: Context, json: String) {
        val app = context.applicationContext
        val enriched = attachSavedViews(app, json)
        WearTransport.pushSnapshot(app, enriched)
    }

    private fun attachSavedViews(context: Context, json: String): String {
        val savedViewsJson = context.getSharedPreferences("opentodo", Context.MODE_PRIVATE).getString("savedViews", null)
        if (savedViewsJson.isNullOrBlank()) return json
        return try {
            val o = JSONObject(json)
            if (o.optBoolean("locked", false) || o.has("views")) return json
            o.put("views", org.json.JSONArray(savedViewsJson))
            o.toString()
        } catch (e: Exception) {
            json
        }
    }

    fun clearSnapshot(context: Context) {
        WearTransport.clearSnapshot(context.applicationContext)
    }

    fun handleAction(context: Context, raw: String) {
        val app = context.applicationContext
        when (val action = WearProtocol.parseAction(raw)) {
            is WearProtocol.Action.Complete -> WidgetStore.complete(app, action.taskId, action.date)
            is WearProtocol.Action.Add -> {
                if (Prefs(app).server != null) {
                    HiddenRun.enqueueOnce(app, QuickAddNotification.replyPath(action.text, action.id))
                }
            }
            is WearProtocol.Action.Habit -> handleHabit(app, action.habitId)
            WearProtocol.Action.Refresh -> {
                val prefs = Prefs(app)
                prefs.widget?.let { pushSnapshot(app, it) }
                if (prefs.server != null) HiddenRun.enqueueOnce(app, "/")
            }
            null -> {}
        }
    }

    private fun handleHabit(context: Context, habitId: String) {
        // When habit widget toggling is present (e.g. merged habit-widget branch), toggle directly;
        // otherwise trigger a background refresh of /habits.
        try {
            val m = WidgetStore::class.java.getMethod("toggleHabit", Context::class.java, String::class.java)
            m.invoke(WidgetStore, context, habitId)
            return
        } catch (e: Exception) {
            // Fall through to two-arg overload or /habits refresh.
        }
        try {
            val m = WidgetStore::class.java.getMethod("toggleHabit", Context::class.java, String::class.java, Boolean::class.javaPrimitiveType)
            m.invoke(WidgetStore, context, habitId, false)
            return
        } catch (e: Exception) {
            if (Prefs(context).server != null) HiddenRun.enqueueOnce(context, "/habits")
        }
    }
}
