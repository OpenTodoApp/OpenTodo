package app.opentodo

import java.net.URLEncoder
import org.json.JSONArray
import org.json.JSONObject

/**
 * Per-widget or launcher-shortcut Quick add preset (android-quick-add-presets D2):
 * optional target workspace, project, labels, priority, due date, prefill text and custom button label.
 * Stored on the device only; builds the `/?add=...` address the web app opens in QuickAddSheet.
 * Pure Kotlin for JVM unit tests.
 */
data class QuickAddPreset(
    val workspaceId: String? = null,
    val projectId: String? = null,
    val labelIds: List<String> = emptyList(),
    val priority: Int? = null,
    val due: String? = null,
    val text: String = "",
    val label: String = "",
) {
    fun isEmpty(): Boolean =
        workspaceId == null && projectId == null && labelIds.isEmpty() && priority == null && due == null && text.isBlank() && label.isBlank()

    /** The web app address this preset opens (never saves a task directly; prefills QuickAddSheet). */
    fun path(): String {
        val parts = ArrayList<String>()
        parts += "add=" + encode(text.trim())
        if (!workspaceId.isNullOrEmpty()) parts += "workspace=" + encode(workspaceId)
        if (!projectId.isNullOrEmpty()) parts += "project=" + encode(projectId)
        for (id in labelIds.distinct().take(MAX_LABELS)) {
            if (id.isNotEmpty()) parts += "label=" + encode(id)
        }
        if (priority != null && priority in 1..4) parts += "priority=$priority"
        if (due == DUE_TODAY || due == DUE_TOMORROW || (due != null && ISO_DATE.matches(due))) {
            parts += "due=" + encode(due)
        }
        return "/?" + parts.joinToString("&")
    }

    /** Primary button label on the home-screen widget or launcher shortcut. */
    fun displayTitle(model: WidgetModel?, defaultTitle: String): String {
        val custom = label.trim()
        if (custom.isNotEmpty()) return custom
        if (model != null && !model.locked) {
            projectId?.let { pid -> model.project(pid)?.name?.takeIf { it.isNotBlank() }?.let { return it } }
            workspaceId?.let { wid -> model.workspaces?.firstOrNull { it.id == wid }?.name?.takeIf { it.isNotBlank() }?.let { return it } }
        }
        return defaultTitle
    }

    /** Secondary muted summary under the widget title; null while locked or when nothing extra is set. */
    fun displaySummary(model: WidgetModel?, todayText: String, tomorrowText: String): String? {
        if (model?.locked == true) return null
        val custom = label.trim().isNotEmpty()
        val bits = ArrayList<String>()
        val wsName = workspaceId?.let { wid -> model?.workspaces?.firstOrNull { it.id == wid }?.name }
        val projName = projectId?.let { pid -> model?.project(pid)?.name }
        if (wsName != null && (custom || projName != null)) bits += wsName
        if (projName != null && custom) bits += "#$projName"
        for (lid in labelIds) {
            val lname = model?.labels?.firstOrNull { it.id == lid }?.name ?: continue
            bits += "@$lname"
            if (bits.size >= 3) break
        }
        if (priority != null && priority in 1..3) bits += "P$priority"
        when (due) {
            DUE_TODAY -> bits += todayText
            DUE_TOMORROW -> bits += tomorrowText
            else -> if (due != null && ISO_DATE.matches(due)) bits += due
        }
        return bits.takeIf { it.isNotEmpty() }?.joinToString(" · ")
    }

    fun toJson(): String = JSONObject().apply {
        if (!workspaceId.isNullOrEmpty()) put("workspaceId", workspaceId)
        if (!projectId.isNullOrEmpty()) put("projectId", projectId)
        if (labelIds.isNotEmpty()) put("labelIds", JSONArray(labelIds.distinct().take(MAX_LABELS)))
        if (priority != null && priority in 1..4) put("priority", priority)
        if (due == DUE_TODAY || due == DUE_TOMORROW || (due != null && ISO_DATE.matches(due))) put("due", due)
        if (text.isNotBlank()) put("text", text.trim().take(200))
        if (label.isNotBlank()) put("label", label.trim().take(60))
    }.toString()

    companion object {
        const val DUE_TODAY = "today"
        const val DUE_TOMORROW = "tomorrow"
        private const val MAX_LABELS = 20
        private val ISO_DATE = Regex("""\d{4}-\d\d-\d\d""")

        private fun encode(s: String): String = URLEncoder.encode(s, "UTF-8").replace("+", "%20")

        fun parse(json: String?): QuickAddPreset? {
            if (json.isNullOrEmpty()) return null
            val o = try { JSONObject(json) } catch (e: Exception) { return null }
            val labelsArr = o.optJSONArray("labelIds")
            val labels = ArrayList<String>()
            if (labelsArr != null) {
                for (i in 0 until labelsArr.length()) {
                    val id = labelsArr.optString(i).trim().take(200)
                    if (id.isNotEmpty() && id !in labels) labels += id
                    if (labels.size == MAX_LABELS) break
                }
            }
            val prio = if (o.has("priority")) o.optInt("priority", -1).takeIf { it in 1..4 } else null
            val rawDue = text(o, "due", 16)
            val due = rawDue?.takeIf { it == DUE_TODAY || it == DUE_TOMORROW || ISO_DATE.matches(it) }
            return QuickAddPreset(
                workspaceId = text(o, "workspaceId", 200),
                projectId = text(o, "projectId", 200),
                labelIds = labels,
                priority = prio,
                due = due,
                text = text(o, "text", 200) ?: "",
                label = text(o, "label", 60) ?: "",
            )
        }

        private fun text(o: JSONObject, key: String, max: Int): String? =
            if (o.isNull(key)) null else o.optString(key).trim().take(max).ifEmpty { null }
    }
}
