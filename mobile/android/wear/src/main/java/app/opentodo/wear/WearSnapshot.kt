package app.opentodo.wear

import org.json.JSONArray
import org.json.JSONObject

/**
 * Pure Kotlin model of the phone's published widget snapshot on Wear OS (wear-companion D2):
 * parses Today, Inbox, Upcoming, Habits, Projects, Workspaces, and Custom Views, applies
 * optimistic pending completions / habit toggles, and composes quick-add lines. Unit-tested on JVM.
 */
data class WearSnapshot(
    val updatedAt: Long,
    val locked: Boolean,
    val today: String?,
    val count: Int,
    val overdue: Int,
    val canComplete: Boolean,
    val canCheckHabits: Boolean,
    val tasks: List<TaskRow>,
    val inboxTasks: List<TaskRow> = emptyList(),
    val inboxCount: Int = 0,
    val upcomingTasks: List<TaskRow> = emptyList(),
    val upcomingCount: Int = 0,
    val habits: List<HabitRow> = emptyList(),
    val projects: List<ProjectSlice> = emptyList(),
    val workspaces: List<WorkspaceItem> = emptyList(),
    val views: List<ViewSlice> = emptyList(),
    val labels: List<LabelItem> = emptyList(),
    val priorityNames: List<String> = listOf("", "", "", ""),
) {
    data class TaskRow(
        val id: String,
        val title: String?,
        val overdue: Boolean,
        val priority: Int,
        val date: String?,
        val time: String?,
        val project: String?,
    )

    data class HabitRow(
        val id: String,
        val title: String?,
        val checked: Boolean,
        val state: String?,
        val streak: Int,
    ) {
        val isTiny: Boolean get() = state == "tiny"
    }

    data class ProjectSlice(
        val id: String,
        val name: String,
        val workspaceId: String? = null,
        val count: Int = 0,
        val tasks: List<TaskRow> = emptyList(),
    )

    data class WorkspaceItem(
        val id: String,
        val name: String,
        val isDefault: Boolean = false,
    )

    data class ViewSlice(
        val id: String,
        val name: String,
        val count: Int = 0,
        val tasks: List<TaskRow> = emptyList(),
    )

    data class LabelItem(
        val id: String,
        val name: String,
        val color: String? = null,
        val workspaceId: String? = null,
    )

    /** Default workspace id (marked default/personal, else first workspace, else null). */
    fun defaultWorkspaceId(): String? =
        workspaces.firstOrNull { it.isDefault }?.id ?: workspaces.firstOrNull()?.id

    /** Display label for priority 1..4 respecting custom account priority names (level 4 defaults to No priority). */
    fun priorityLabel(level: Int, noPriorityLabel: String = "No priority"): String {
        val custom = priorityNames.getOrNull(level - 1)?.trim().orEmpty()
        if (custom.isNotEmpty()) return "P$level · $custom"
        return if (level == 4) noPriorityLabel else "P$level"
    }

    /** Short display label for summaries (custom name if set, else "P1".."P3", or [noPriorityLabel] for 4). */
    fun priorityShortLabel(level: Int, noPriorityLabel: String = "No priority"): String {
        val custom = priorityNames.getOrNull(level - 1)?.trim().orEmpty()
        if (custom.isNotEmpty()) return custom
        return if (level == 4) noPriorityLabel else "P$level"
    }

    /** Identifies a built-in list, custom saved view, or project across the app, Tiles, and Complications. */
    data class ViewTarget(
        val kind: String,
        val id: String = "",
        val name: String = "",
    ) {
        val key: String get() = "$kind:$id"

        fun toJsonObject(): JSONObject = JSONObject().apply {
            put("kind", kind)
            if (id.isNotEmpty()) put("id", id)
            if (name.isNotEmpty()) put("name", name)
        }

        companion object {
            const val KIND_TODAY = "today"
            const val KIND_HABITS = "habits"
            const val KIND_INBOX = "inbox"
            const val KIND_UPCOMING = "upcoming"
            const val KIND_PROJECT = "project"
            const val KIND_VIEW = "view"

            val TODAY = ViewTarget(KIND_TODAY)
            val HABITS = ViewTarget(KIND_HABITS)
            val INBOX = ViewTarget(KIND_INBOX)
            val UPCOMING = ViewTarget(KIND_UPCOMING)

            fun fromJsonObject(o: JSONObject?): ViewTarget? {
                if (o == null) return null
                val kind = o.optString("kind").trim()
                if (kind !in setOf(KIND_TODAY, KIND_HABITS, KIND_INBOX, KIND_UPCOMING, KIND_PROJECT, KIND_VIEW)) return null
                return ViewTarget(
                    kind = kind,
                    id = o.optString("id").take(200),
                    name = o.optString("name").take(120),
                )
            }

            fun parse(raw: String?): ViewTarget? =
                if (raw.isNullOrBlank()) null else try { fromJsonObject(JSONObject(raw)) } catch (e: Exception) { null }
        }
    }

    data class ResolvedTarget(
        val title: String?,
        val count: Int,
        val maxForRange: Int,
        val tasks: List<TaskRow>,
        val habits: List<HabitRow> = emptyList(),
        val isHabits: Boolean = false,
    )

    /** Today tasks still visible after applying optimistic pending completions. */
    fun visibleTasks(pendingCompleteIds: Set<String>): List<TaskRow> =
        if (locked) emptyList() else tasks.filterNot { it.id in pendingCompleteIds }

    /** Today open count adjusted for optimistic completions. */
    fun visibleCount(pendingCompleteIds: Set<String>): Int {
        if (locked) return count
        val hidden = tasks.count { it.id in pendingCompleteIds }
        return (count - hidden).coerceAtLeast(0)
    }

    fun visibleInbox(pendingCompleteIds: Set<String>): List<TaskRow> =
        if (locked) emptyList() else inboxTasks.filterNot { it.id in pendingCompleteIds }

    fun visibleInboxCount(pendingCompleteIds: Set<String>): Int {
        if (locked) return inboxCount
        val hidden = inboxTasks.count { it.id in pendingCompleteIds }
        return (inboxCount - hidden).coerceAtLeast(0)
    }

    fun visibleUpcoming(pendingCompleteIds: Set<String>): List<TaskRow> =
        if (locked) emptyList() else upcomingTasks.filterNot { it.id in pendingCompleteIds }

    fun visibleUpcomingCount(pendingCompleteIds: Set<String>): Int {
        if (locked) return upcomingCount
        val hidden = upcomingTasks.count { it.id in pendingCompleteIds }
        return (upcomingCount - hidden).coerceAtLeast(0)
    }

    fun visibleProjectTasks(projectId: String, pendingCompleteIds: Set<String>): List<TaskRow> {
        if (locked) return emptyList()
        val proj = projects.firstOrNull { it.id == projectId } ?: return emptyList()
        return proj.tasks.filterNot { it.id in pendingCompleteIds }
    }

    fun visibleProjectCount(projectId: String, pendingCompleteIds: Set<String>): Int {
        val proj = projects.firstOrNull { it.id == projectId } ?: return 0
        if (locked) return proj.count
        val hidden = proj.tasks.count { it.id in pendingCompleteIds }
        return (proj.count - hidden).coerceAtLeast(0)
    }

    fun visibleViewTasks(viewId: String, pendingCompleteIds: Set<String>): List<TaskRow> {
        if (locked) return emptyList()
        val v = views.firstOrNull { it.id == viewId } ?: return emptyList()
        return v.tasks.filterNot { it.id in pendingCompleteIds }
    }

    fun visibleViewCount(viewId: String, pendingCompleteIds: Set<String>): Int {
        val v = views.firstOrNull { it.id == viewId } ?: return 0
        if (locked) return v.count
        val hidden = v.tasks.count { it.id in pendingCompleteIds }
        return (v.count - hidden).coerceAtLeast(0)
    }

    /** Habits with optimistic pending toggles applied. */
    fun effectiveHabits(pendingHabitOps: Map<String, Boolean>): List<HabitRow> {
        if (locked) return emptyList()
        return habits.map { h ->
            val target = pendingHabitOps[h.id] ?: return@map h
            if (target == h.checked) h
            else h.copy(
                checked = target,
                state = if (target) "done" else "due",
                streak = if (target) h.streak + 1 else (h.streak - 1).coerceAtLeast(0),
            )
        }
    }

    /** Resolves any built-in view, custom view, project, or habits target for Tiles & Complications. */
    fun resolveTarget(
        target: ViewTarget,
        pendingTasks: Set<String>,
        pendingHabits: Map<String, Boolean>,
    ): ResolvedTarget = when (target.kind) {
        ViewTarget.KIND_HABITS -> {
            val h = effectiveHabits(pendingHabits)
            val done = h.count { it.checked }
            ResolvedTarget(
                title = null,
                count = done,
                maxForRange = h.size.coerceAtLeast(1),
                tasks = emptyList(),
                habits = h,
                isHabits = true,
            )
        }
        ViewTarget.KIND_INBOX -> ResolvedTarget(
            title = null,
            count = visibleInboxCount(pendingTasks),
            maxForRange = 10,
            tasks = visibleInbox(pendingTasks),
        )
        ViewTarget.KIND_UPCOMING -> ResolvedTarget(
            title = null,
            count = visibleUpcomingCount(pendingTasks),
            maxForRange = 10,
            tasks = visibleUpcoming(pendingTasks),
        )
        ViewTarget.KIND_PROJECT -> {
            val p = projects.firstOrNull { it.id == target.id }
            ResolvedTarget(
                title = p?.name ?: target.name.ifEmpty { null },
                count = visibleProjectCount(target.id, pendingTasks),
                maxForRange = 10,
                tasks = visibleProjectTasks(target.id, pendingTasks),
            )
        }
        ViewTarget.KIND_VIEW -> {
            val v = views.firstOrNull { it.id == target.id }
            ResolvedTarget(
                title = v?.name ?: target.name.ifEmpty { null },
                count = visibleViewCount(target.id, pendingTasks),
                maxForRange = 10,
                tasks = visibleViewTasks(target.id, pendingTasks),
            )
        }
        else -> ResolvedTarget(
            title = null,
            count = visibleCount(pendingTasks),
            maxForRange = 10,
            tasks = visibleTasks(pendingTasks),
        )
    }

    /** All pinnable / selectable targets (custom views + projects) synced from the phone. */
    fun customTargets(): List<ViewTarget> {
        val out = ArrayList<ViewTarget>(views.size + projects.size)
        for (v in views) out += ViewTarget(ViewTarget.KIND_VIEW, v.id, v.name)
        for (p in projects) out += ViewTarget(ViewTarget.KIND_PROJECT, p.id, p.name)
        return out
    }

    companion object {
        const val PENDING_TTL_MS = 30 * 60_000L
        private val DATE = Regex("""\d{4}-\d\d-\d\d""")

        fun parse(json: String?): WearSnapshot? {
            if (json.isNullOrBlank()) return null
            val o = try { JSONObject(json) } catch (e: Exception) { return null }
            val locked = o.optBoolean("locked", false)
            val actions = o.optJSONArray("actions")
            val actionSet = HashSet<String>()
            if (actions != null) {
                for (i in 0 until actions.length()) actionSet += actions.optString(i)
            }
            val tasks = if (!locked) parseRows(o.optJSONArray("rows") ?: o.optJSONArray("tasks")) else emptyList()
            val inboxObj = o.optJSONObject("inbox")
            val inboxTasks = if (!locked && inboxObj != null) parseRows(inboxObj.optJSONArray("rows") ?: inboxObj.optJSONArray("tasks")) else emptyList()
            val inboxCount = inboxObj?.optInt("count", inboxTasks.size)?.coerceAtLeast(0) ?: inboxTasks.size
            val upcomingObj = o.optJSONObject("upcoming")
            val upcomingTasks = if (!locked && upcomingObj != null) parseRows(upcomingObj.optJSONArray("rows") ?: upcomingObj.optJSONArray("tasks")) else emptyList()
            val upcomingCount = upcomingObj?.optInt("count", upcomingTasks.size)?.coerceAtLeast(0) ?: upcomingTasks.size

            val habits = ArrayList<HabitRow>()
            val rawHabits = o.optJSONArray("habits")
            if (!locked && rawHabits != null) {
                for (i in 0 until rawHabits.length()) {
                    val h = rawHabits.optJSONObject(i) ?: continue
                    val id = h.optString("id").takeIf { it.isNotEmpty() } ?: continue
                    habits += HabitRow(
                        id = id,
                        title = text(h, "title", 200),
                        checked = h.optBoolean("checked", false),
                        state = text(h, "state", 16),
                        streak = h.optInt("streak", 0).coerceAtLeast(0),
                    )
                    if (habits.size >= 30) break
                }
            }

            val workspaces = ArrayList<WorkspaceItem>()
            val rawWs = o.optJSONArray("workspaces")
            if (!locked && rawWs != null) {
                for (i in 0 until rawWs.length()) {
                    val w = rawWs.optJSONObject(i) ?: continue
                    val id = w.optString("id").takeIf { it.isNotEmpty() } ?: continue
                    val name = text(w, "name", 80) ?: continue
                    workspaces += WorkspaceItem(
                        id = id,
                        name = name,
                        isDefault = w.optBoolean("default", false) || w.optBoolean("personal", false),
                    )
                    if (workspaces.size >= 20) break
                }
            }

            val projects = ArrayList<ProjectSlice>()
            val rawProjects = o.optJSONArray("projects")
            if (!locked && rawProjects != null) {
                for (i in 0 until rawProjects.length()) {
                    val p = rawProjects.optJSONObject(i) ?: continue
                    val id = p.optString("id").takeIf { it.isNotEmpty() } ?: continue
                    val name = text(p, "name", 80) ?: continue
                    val pRows = parseRows(p.optJSONArray("rows") ?: p.optJSONArray("tasks"))
                    val pCount = p.optInt("count", pRows.size).coerceAtLeast(0)
                    projects += ProjectSlice(
                        id = id,
                        name = name,
                        workspaceId = text(p, "workspaceId", 100),
                        count = pCount,
                        tasks = pRows,
                    )
                    if (projects.size >= 30) break
                }
            }

            val views = ArrayList<ViewSlice>()
            val rawViews = o.optJSONArray("views")
            if (!locked && rawViews != null) {
                for (i in 0 until rawViews.length()) {
                    val v = rawViews.optJSONObject(i) ?: continue
                    val id = v.optString("id").takeIf { it.isNotEmpty() } ?: continue
                    val name = text(v, "name", 80) ?: continue
                    val vRows = parseRows(v.optJSONArray("rows") ?: v.optJSONArray("tasks"))
                    val vCount = v.optInt("count", vRows.size).coerceAtLeast(0)
                    views += ViewSlice(id = id, name = name, count = vCount, tasks = vRows)
                    if (views.size >= 30) break
                }
            }

            val labels = ArrayList<LabelItem>()
            val rawLabels = o.optJSONArray("labels")
            if (!locked && rawLabels != null) {
                for (i in 0 until rawLabels.length()) {
                    val l = rawLabels.optJSONObject(i) ?: continue
                    val id = l.optString("id").takeIf { it.isNotEmpty() } ?: continue
                    val name = text(l, "name", 60) ?: continue
                    labels += LabelItem(
                        id = id,
                        name = name,
                        color = text(l, "color", 20),
                        workspaceId = text(l, "workspaceId", 100),
                    )
                    if (labels.size >= 40) break
                }
            }

            val priorityNames = MutableList(4) { "" }
            val rawPrio = o.optJSONArray("priorityNames")
            if (!locked && rawPrio != null) {
                for (i in 0 until 4.coerceAtMost(rawPrio.length())) {
                    val s = if (rawPrio.isNull(i)) "" else rawPrio.optString(i, "").trim().take(24)
                    priorityNames[i] = s
                }
            }

            return WearSnapshot(
                updatedAt = o.optLong("updatedAt", 0L),
                locked = locked,
                today = text(o, "today", 10)?.takeIf { DATE.matches(it) },
                count = o.optInt("count", tasks.size).coerceAtLeast(0),
                overdue = o.optInt("overdue", tasks.count { it.overdue }).coerceAtLeast(0),
                canComplete = !locked && "complete" in actionSet,
                canCheckHabits = !locked && "habit-check" in actionSet,
                tasks = tasks,
                inboxTasks = inboxTasks,
                inboxCount = inboxCount,
                upcomingTasks = upcomingTasks,
                upcomingCount = upcomingCount,
                habits = habits,
                projects = projects,
                workspaces = workspaces,
                views = views,
                labels = labels,
                priorityNames = priorityNames,
            )
        }

        private fun parseRows(arr: JSONArray?): List<TaskRow> {
            if (arr == null) return emptyList()
            val out = ArrayList<TaskRow>()
            for (i in 0 until arr.length()) {
                val r = arr.optJSONObject(i) ?: continue
                val id = r.optString("id").takeIf { it.isNotEmpty() } ?: continue
                out += TaskRow(
                    id = id,
                    title = text(r, "title", 200),
                    overdue = r.optBoolean("overdue", false),
                    priority = r.optInt("priority", 4).coerceIn(1, 4),
                    date = text(r, "date", 10)?.takeIf { DATE.matches(it) },
                    time = text(r, "time", 20),
                    project = text(r, "project", 80),
                )
                if (out.size >= 30) break
            }
            return out
        }

        /**
         * Composes an OpenTodo quick-add line from the Wear composer's fields.
         * Leaves Inbox default completely clean (`title` alone) when no optional fields are picked.
         */
        fun composeQuickAddText(
            title: String,
            dueToken: String? = null,
            priority: Int = 4,
            projectName: String? = null,
            labels: List<String> = emptyList(),
        ): String {
            val parts = ArrayList<String>(4 + labels.size)
            val clean = title.trim()
            if (clean.isEmpty()) return ""
            parts += clean
            val due = dueToken?.trim().orEmpty()
            if (due.isNotEmpty()) parts += due
            if (priority in 1..3) parts += "p$priority"
            val proj = projectName?.trim().orEmpty()
            if (proj.isNotEmpty()) {
                parts += if (proj.any { it.isWhitespace() }) "#\"${proj.replace("\"", "")}\"" else "#$proj"
            }
            for (rawLbl in labels) {
                val lbl = rawLbl.trim()
                if (lbl.isEmpty()) continue
                parts += if (lbl.any { it.isWhitespace() }) "@\"${lbl.replace("\"", "")}\"" else "@$lbl"
            }
            return parts.joinToString(" ").take(500)
        }

        fun encodeCompleteAction(taskId: String, date: String?): String = JSONObject().apply {
            put("kind", "complete")
            put("id", taskId)
            if (date != null) put("date", date)
        }.toString()

        fun encodeAddAction(text: String, id: String): String = JSONObject().apply {
            put("kind", "add")
            put("text", text.trim().take(500))
            put("id", id)
        }.toString()

        fun encodeHabitAction(habitId: String): String = JSONObject().apply {
            put("kind", "habit")
            put("id", habitId)
        }.toString()

        fun encodeRefreshAction(): String = JSONObject().put("kind", "refresh").toString()

        private fun text(o: JSONObject, key: String, max: Int): String? =
            if (o.isNull(key)) null else o.optString(key).take(max).ifEmpty { null }
    }
}
