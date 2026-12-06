package app.opentodo.wear

import org.json.JSONArray
import org.json.JSONObject

/**
 * Pure Kotlin model of the phone's published widget snapshot on Wear OS (wear-companion D2):
 * parses Today, Inbox, Upcoming, and Habits, and applies optimistic pending completions and habit
 * toggles for instant feedback on the watch. Unit-tested on the JVM.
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
            val tasks = if (!locked) parseRows(o.optJSONArray("rows")) else emptyList()
            val inboxObj = o.optJSONObject("inbox")
            val inboxTasks = if (!locked && inboxObj != null) parseRows(inboxObj.optJSONArray("rows")) else emptyList()
            val inboxCount = inboxObj?.optInt("count", inboxTasks.size)?.coerceAtLeast(0) ?: inboxTasks.size
            val upcomingObj = o.optJSONObject("upcoming")
            val upcomingTasks = if (!locked && upcomingObj != null) parseRows(upcomingObj.optJSONArray("rows")) else emptyList()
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
