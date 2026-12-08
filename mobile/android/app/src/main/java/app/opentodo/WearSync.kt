package app.opentodo

import android.content.Context
import org.json.JSONArray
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
        data class Uncomplete(val taskId: String) : Action
        data class Edit(
            val taskId: String,
            val title: String,
            val priority: Int,
            val dueDate: String? = null,
            val dueTime: String? = null,
            val projectId: String? = null,
            val workspaceId: String? = null,
            val labelIds: List<String> = emptyList(),
            val changedFields: Set<String>? = null,
        ) : Action
        data class Add(val text: String, val id: String, val workspaceId: String? = null, val projectId: String? = null) : Action
        data class Habit(val habitId: String, val checked: Boolean? = null, val date: String? = null, val amount: Double? = null) : Action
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
            "uncomplete" -> {
                val id = o.optString("id").trim().take(200)
                if (id.isEmpty()) return null
                Action.Uncomplete(id)
            }
            "edit" -> {
                val id = o.optString("id").trim().take(200)
                val title = o.optString("title").trim().take(200)
                if (id.isEmpty() || title.isEmpty()) return null
                val priority = o.optInt("priority", 4).coerceIn(1, 4)
                val dueDate = optNullableText(o, "dueDate", 10)?.takeIf { DATE.matches(it) }
                val dueTime = if (dueDate != null) optNullableText(o, "dueTime", 16) else null
                val projectId = optNullableText(o, "projectId", 100)
                val workspaceId = optNullableText(o, "workspaceId", 100)
                val rawLabels = o.optJSONArray("labels")
                val labels = ArrayList<String>()
                if (rawLabels != null) {
                    for (i in 0 until rawLabels.length()) {
                        val s = rawLabels.optString(i).trim().take(100)
                        if (s.isNotEmpty()) labels += s
                        if (labels.size >= 20) break
                    }
                }
                Action.Edit(
                    taskId = id,
                    title = title,
                    priority = priority,
                    dueDate = dueDate,
                    dueTime = dueTime,
                    projectId = projectId,
                    workspaceId = workspaceId,
                    labelIds = labels,
                    changedFields = o.optJSONArray("fields")?.let { fields ->
                        (0 until fields.length()).map { fields.optString(it) }.toSet()
                    },
                )
            }
            "add" -> {
                val text = o.optString("text").trim().take(QuickAddNotification.MAX_TEXT)
                if (text.isEmpty()) return null
                val id = o.optString("id").trim().take(128).ifEmpty { java.util.UUID.randomUUID().toString() }
                Action.Add(text, id, optNullableText(o, "workspaceId", 200), optNullableText(o, "projectId", 200))
            }
            "habit" -> {
                val id = o.optString("id").trim().take(200)
                if (id.isEmpty()) return null
                Action.Habit(id, if (o.has("checked")) o.optBoolean("checked") else null,
                    o.optString("date").takeIf(DATE::matches), o.optDouble("amount").takeIf { it.isFinite() && it >= 0 })
            }
            "refresh" -> Action.Refresh
            else -> null
        }
    }

    /** REST `PATCH /api/v1/tasks/{id}` body to reopen a completed task. */
    fun uncompletePatchJson(): String = JSONObject().put("completed_at", JSONObject.NULL).toString()

    /** REST `PATCH /api/v1/tasks/{id}` body for a Wear task edit. */
    fun editPatchJson(action: Action.Edit): String = JSONObject().apply {
        put("title", action.title)
        put("priority", action.priority.coerceIn(1, 4))
        if (action.dueDate != null) {
            val due = JSONObject().put("date", action.dueDate)
            if (!action.dueTime.isNullOrBlank()) due.put("time", action.dueTime)
            put("due", due)
        } else {
            put("due", JSONObject.NULL)
        }
        if (action.projectId != null) {
            put("project_id", action.projectId)
        } else {
            put("project_id", JSONObject.NULL)
            if (action.workspaceId != null) put("workspace_id", action.workspaceId)
        }
        put("labels", JSONArray(action.labelIds))
        // Legacy watches send a full edit. New ones identify changes against the original row.
        action.changedFields?.let { fields ->
            keys().asSequence().filterNot(fields::contains).toList().forEach { remove(it) }
        }
    }.toString()

    private fun optNullableText(o: JSONObject, key: String, max: Int): String? =
        if (o.isNull(key)) null else o.optString(key).trim().take(max).ifEmpty { null }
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
            is WearProtocol.Action.Complete -> handleComplete(app, action.taskId, action.date)
            is WearProtocol.Action.Uncomplete -> handleUncomplete(app, action.taskId)
            is WearProtocol.Action.Edit -> {
                if (Prefs(app).server != null) {
                    HiddenRun.enqueueWearPatch(app, action.taskId, WearProtocol.editPatchJson(action))
                }
            }
            is WearProtocol.Action.Add -> {
                if (Prefs(app).server != null) {
                    HiddenRun.enqueueOnce(app, QuickAddNotification.replyPath(action.text, action.id))
                }
            }
            is WearProtocol.Action.Habit -> HiddenRun.receiveWearAction(app, java.util.UUID.randomUUID(), action)
            WearProtocol.Action.Refresh -> {
                val prefs = Prefs(app)
                prefs.widget?.let { pushSnapshot(app, it) }
                if (prefs.server != null) HiddenRun.enqueueOnce(app, "/")
            }
            null -> {}
        }
    }

    private fun handleComplete(context: Context, taskId: String, date: String?) {
        val prefs = Prefs(context)
        val model = WidgetModel.parse(prefs.widget)
        when {
            model != null && model.canComplete && date != null && model.row(taskId, date) != null ->
                WidgetStore.complete(context, taskId, date)
            model != null && model.canComplete && model.row(taskId, null) != null ->
                WidgetStore.complete(context, taskId, null)
            prefs.server != null ->
                HiddenRun.enqueueWearPatch(context, taskId, JSONObject().put("completed_at", System.currentTimeMillis()).toString())
        }
    }

    private fun handleUncomplete(context: Context, taskId: String) {
        val prefs = Prefs(context)
        prefs.unqueueWidgetCompletion(taskId)
        val pending = WidgetPending.parse(prefs.widgetPending)
        val cleaned = pending.filterKeys { it != taskId && !it.startsWith("$taskId@") }
        if (cleaned.size != pending.size) {
            prefs.widgetPending = WidgetPending.toJson(cleaned)
            WidgetStore.redraw(context)
        }
        if (prefs.server != null) {
            HiddenRun.enqueueWearPatch(context, taskId, WearProtocol.uncompletePatchJson())
        }
    }

}
