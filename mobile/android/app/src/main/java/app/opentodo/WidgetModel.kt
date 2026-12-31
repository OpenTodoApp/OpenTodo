package app.opentodo

import java.time.LocalDate
import java.time.LocalDateTime
import org.json.JSONObject

/**
 * What the Today, Upcoming, Inbox and Project widgets show, built from the web app's last publication only
 * (native-shells D6): every published row (at most [MAX_ROWS]), whether the web app can complete
 * a task from the widget (android-widget-list D3), the Upcoming list by day and the Inbox, each null
 * when the web app publishes none (android-upcoming-calendar-widgets D1, inbox-widget D1). Pure for tests.
 */
data class WidgetModel(
    val updatedAt: Long,
    val locked: Boolean,
    val count: Int,
    val overdue: Int,
    val canComplete: Boolean,
    val rows: List<Row>,
    val more: Int,
    val upcoming: Upcoming? = null,
    /** The web app reads `<id>@<due>`, the occurrence ticked (android-upcoming-calendar-widgets D6). */
    val canCompleteOn: Boolean = false,
    /** The app's logical today when published, and the minutes after midnight its day starts (D7). */
    val today: String? = null,
    val dayStart: Int? = null,
    /** The Inbox in the app's order (inbox-widget D1). */
    val inbox: Inbox? = null,
    /** The account shows deadlines as dates, not as the countdown (deadline-dates D1, widget-rows-like-app D2). */
    val deadlineDates: Boolean = false,
    /** The sidebar's projects with their first rows (android-project-widget D1); null when the web app publishes none. */
    val projects: List<Project>? = null,
    /** The saved list views with their first rows (widget-saved-view), ids prefixed [VIEW_PREFIX]; empty from an older web app. */
    val views: List<Project> = emptyList(),
    val workspaceLists: List<WorkspaceLists> = emptyList(),
    /** Workspaces for Quick add presets (android-quick-add-presets D1); null when the web app publishes none. */
    val workspaces: List<Workspace>? = null,
    /** Labels across workspaces for Quick add presets (android-quick-add-presets D1); null when the web app publishes none. */
    val labels: List<Label>? = null,
    /** The web app moves a task to tomorrow from a widget, `/?tomorrow=<id>` (android-next-task-widget D3). */
    val canTomorrow: Boolean = false,
) {
    data class Row(
        val id: String,
        val title: String?,
        val time: String?,
        val date: String?,
        val project: String?,
        val priority: Int,
        val overdue: Boolean,
        /** The task's due date, the occurrence a tick names (android-upcoming-calendar-widgets D6). */
        val due: String? = null,
        /** The task's deadline, `YYYY-MM-DD` (widget-rows-like-app D1). */
        val deadline: String? = null,
        /** Its subtasks, done of all; null without any (widget-rows-like-app D1). */
        val subtasks: Subtasks? = null,
        /** An Upcoming row that is a repeating task's projected date (upcoming-widget-options D2): read-only, outside the count. */
        val projected: Boolean = false,
        /** Its project's colour, `#RRGGBB` (iphone-widgets-glance D1); null without one or from an older web app. */
        val projectColor: String? = null,
    )

    /** A row's subtasks: [done] of [total], as the app's row counts them. */
    data class Subtasks(val done: Int, val total: Int)

    /**
     * The Upcoming list (android-upcoming-calendar-widgets D1): rows in day order, each [Row.date] the day it is under,
     * as the app's Upcoming options lay it out (upcoming-widget-options); [more] the tasks counted but not published.
     */
    data class Upcoming(val count: Int, val rows: List<Row>, val more: Int)

    /** The Inbox (inbox-widget D1): rows with a title and a priority only, in the app's order. */
    data class Inbox(val count: Int, val rows: List<Row>, val more: Int)

    /** A project of the Project widget (android-project-widget D1): [name] null while locked; rows in the project's order. */
    data class WorkspaceLists(val id: String, val name: String, val hidden: Boolean, val today: Project, val inbox: Project)

    data class Project(val id: String, val name: String?, val count: Int, val rows: List<Row>, val more: Int, val workspaceId: String? = null)

    /** A workspace for Quick add presets (android-quick-add-presets D1): [name] null while locked. */
    data class Workspace(val id: String, val name: String?, val isDefault: Boolean = false)

    /** A label for Quick add presets (android-quick-add-presets D1): [name] null while locked. */
    data class Label(val id: String, val name: String?, val workspaceId: String? = null)

    /** One line of a list: a group heading, a day heading (Upcoming) or a task (android-widget-list D1). */
    sealed interface Item {
        data class Heading(val group: Group) : Item
        /** The day the following Upcoming rows are listed under, `YYYY-MM-DD`. */
        data class Day(val date: String) : Item
        data class Task(val row: Row) : Item
        /** Tasks counted but not published (beyond [MAX_ROWS]); a tap opens the list in the app. */
        data class More(val count: Int) : Item
    }

    enum class Group { EARLIER, TODAY }

    /** The rows still to show once the [pending] completions are hidden. */
    fun visibleRows(pending: Set<String>): List<Row> {
        val ids = WidgetPending.ids(pending)
        return rows.filter { it.id !in ids }
    }

    /** The header's count: the published count less the rows hidden as completed. */
    fun visibleCount(pending: Set<String>): Int {
        val ids = WidgetPending.ids(pending)
        return (count - rows.count { it.id in ids }).coerceAtLeast(0)
    }

    /**
     * The Next task widget's task (android-next-task-widget D2), as the iPhone's: among today's rows
     * still shown (not overdue), the first whose time is still to come at [nowMinutes] after midnight,
     * else the first row shown, overdue ones included; null while locked or with nothing left.
     */
    fun next(pending: Set<String>, nowMinutes: Int): Row? {
        if (locked) return null
        val shown = visibleRows(pending)
        return shown.filter { !it.overdue }.firstOrNull { (minutes(it.time) ?: -1) >= nowMinutes } ?: shown.firstOrNull()
    }

    /** The first day after [today] with tasks in the published Upcoming, and how many (android-next-task-widget D4); null without one. */
    fun nextDay(pending: Set<String>, today: LocalDate): Pair<String, Int>? {
        val u = upcoming ?: return null
        if (locked) return null
        val later = u.rows.filter { !hiddenUpcoming(it, pending) && (it.date ?: "") > today.toString() }
        val first = later.firstOrNull()?.date ?: return null
        return first to later.count { it.date == first }
    }

    /**
     * The list's lines: the rows in the web app's order (overdue first), under "Earlier" and
     * "Today" headings only when both groups have rows, then the tasks not published.
     */
    fun items(pending: Set<String>): List<Item> {
        // Locked: counts only, said by the empty view.
        if (locked) return emptyList()
        val shown = visibleRows(pending)
        val (earlier, today) = shown.partition { it.overdue }
        val tasks = if (earlier.isEmpty() || today.isEmpty()) shown.map { Item.Task(it) }
        else listOf<Item>(Item.Heading(Group.EARLIER)) + earlier.map { Item.Task(it) } + Item.Heading(Group.TODAY) + today.map { Item.Task(it) }
        return if (more > 0) tasks + Item.More(more) else tasks
    }

    /** Whether an Upcoming row is hidden: ticked there (its occurrence), or ticked in Today (android-upcoming-calendar-widgets D3). */
    private fun hiddenUpcoming(row: Row, pending: Set<String>): Boolean = WidgetPending.key(row.id, row.date) in pending || row.id in pending

    /** The Upcoming header's count once the [pending] completions are hidden. */
    fun upcomingCount(pending: Set<String>): Int =
        upcoming?.let { u -> (u.count - u.rows.count { !it.projected && hiddenUpcoming(it, pending) }).coerceAtLeast(0) } ?: 0

    /** The Upcoming list's lines: a [Item.Day] heading before each day's rows, then the tasks not published. */
    fun upcomingItems(pending: Set<String>): List<Item> {
        val u = upcoming ?: return emptyList()
        if (locked) return emptyList()
        val out = ArrayList<Item>()
        var day: String? = null
        for (row in u.rows) {
            if (hiddenUpcoming(row, pending)) continue
            if (row.date != day) { day = row.date; out += Item.Day(row.date ?: "") }
            out += Item.Task(row)
        }
        if (u.more > 0) out += Item.More(u.more)
        return out
    }

    /** The Inbox header's count once the [pending] completions are hidden. */
    fun inboxCount(pending: Set<String>): Int {
        val ids = WidgetPending.ids(pending)
        return inbox?.let { i -> (i.count - i.rows.count { it.id in ids }).coerceAtLeast(0) } ?: 0
    }

    /** The Inbox list's lines: its rows in the app's order, then the tasks not published. */
    fun inboxItems(pending: Set<String>): List<Item> {
        val i = inbox ?: return emptyList()
        if (locked) return emptyList()
        val ids = WidgetPending.ids(pending)
        val tasks = i.rows.filter { it.id !in ids }.map { Item.Task(it) }
        return if (i.more > 0) tasks + Item.More(i.more) else tasks
    }

    /** The project a Project widget chose (android-project-widget D2); null when none is chosen or the publication no longer lists it. */
    fun project(id: String?, workspaceIds: Set<String>? = null): Project? {
        if (id == null) return null
        if (id != TODAY && id != INBOX) return projects?.firstOrNull { it.id == id } ?: views.firstOrNull { it.id == id }
        if (locked || workspaceLists.isEmpty()) return null
        val selected = workspaceLists.filter { workspaceIds?.contains(it.id) ?: !it.hidden }
        if (selected.isEmpty() && workspaceIds != null) return null
        val parts = selected.map { if (id == TODAY) it.today else it.inbox }
        val count = parts.sumOf { it.count }
        val rows = parts.flatMap { it.rows }.take(MAX_ROWS)
        val names = if (workspaceIds == null) null else selected.joinToString(", ") { it.name }
        return Project(id, names, count, rows, (count - rows.size).coerceAtLeast(0))
    }

    /** The projects the picker offers (D3), then the saved views (widget-saved-view): every published one with its name; none while locked. */
    fun pickable(): List<Project> = if (locked) emptyList() else (projects.orEmpty() + views).filter { it.name != null }

    /** Workspaces available in the Quick add preset picker; none while locked. */
    fun pickableWorkspaces(): List<Workspace> = if (locked) emptyList() else workspaces.orEmpty().filter { it.name != null }

    /** Projects available for [workspaceId] (all projects when [workspaceId] is null or projects have no workspaceId). */
    fun pickableProjects(workspaceId: String?): List<Project> =
        if (locked) emptyList() else projects.orEmpty().filter { it.name != null && (workspaceId == null || it.workspaceId == null || it.workspaceId == workspaceId) }

    /** Labels available for [workspaceId] (all labels when [workspaceId] is null or labels have no workspaceId); none while locked. */
    fun pickableLabels(workspaceId: String?): List<Label> =
        if (locked) emptyList() else labels.orEmpty().filter { it.name != null && (workspaceId == null || it.workspaceId == null || it.workspaceId == workspaceId) }

    /** A project's header count once the [pending] completions are hidden. */
    fun projectCount(project: Project, pending: Set<String>): Int {
        val ids = WidgetPending.ids(pending)
        return (project.count - project.rows.count { it.id in ids }).coerceAtLeast(0)
    }

    /** A project's list lines: its rows in the project's order, then the tasks not published. */
    fun projectItems(project: Project, pending: Set<String>): List<Item> {
        if (locked) return emptyList()
        val ids = WidgetPending.ids(pending)
        val tasks = project.rows.filter { it.id !in ids }.map { Item.Task(it) }
        return if (project.more > 0) tasks + Item.More(project.more) else tasks
    }

    /** The row a tick is for: in Today, the Inbox or a project ([date] null) or in Upcoming on [date]; null when the publication does not list it. */
    fun row(taskId: String, date: String?): Row? =
        if (date == null) rows.firstOrNull { it.id == taskId } ?: inbox?.rows?.firstOrNull { it.id == taskId }
            ?: projects?.firstNotNullOfOrNull { p -> p.rows.firstOrNull { it.id == taskId } }
            ?: views.firstNotNullOfOrNull { p -> p.rows.firstOrNull { it.id == taskId } }
            ?: workspaceLists.firstNotNullOfOrNull { w ->
                w.today.rows.firstOrNull { it.id == taskId } ?: w.inbox.rows.firstOrNull { it.id == taskId }
            }
        else upcoming?.rows?.firstOrNull { it.id == taskId && it.date == date }

    fun lists(taskId: String, date: String?): Boolean = row(taskId, date) != null

    /** What a run sends for a tick on [row]: `<id>@<due>` when the web app reads it, so an occurrence is completed once (D6). */
    fun completion(row: Row): String = if (canCompleteOn && row.due != null) "${row.id}@${row.due}" else row.id

    /** The app's logical today at [now] (android-upcoming-calendar-widgets D7). */
    fun logicalToday(now: LocalDateTime = LocalDateTime.now()): LocalDate = logicalToday(dayStart, today, now)

    companion object {
        /** The web app publishes at most 50 (shellPublish.ts WIDGET_MAX). */
        const val MAX_ROWS = 50
        /** At most 50 projects of at most 20 rows (shellPublish.ts PROJECT_MAX, PROJECT_ROWS). */
        const val MAX_PROJECTS = 50
        /** A saved view's id in the Project widget's choice, so it opens at /views/<id> (widget-saved-view). */
        const val VIEW_PREFIX = "view:"
        const val TODAY = "list:today"
        const val INBOX = "list:inbox"
        const val MAX_PROJECT_ROWS = 20
        const val MAX_WORKSPACES = 50
        const val MAX_LABELS = 200
        private val TIME = Regex("""\d\d:\d\d""")
        private val DATE = Regex("""\d{4}-\d\d-\d\d""")

        /** Minutes after midnight of an `HH:MM`; null for anything else. */
        fun minutes(time: String?): Int? {
            val m = time?.let { Regex("""^(\d\d?):(\d\d)$""").find(it) } ?: return null
            val h = m.groupValues[1].toInt()
            val min = m.groupValues[2].toInt()
            return if (h in 0..23 && min in 0..59) h * 60 + min else null
        }

        /** Null when nothing was published yet (or the publication is unreadable). Locked: counts, no titles. */
        fun parse(json: String?): WidgetModel? {
            if (json.isNullOrEmpty()) return null
            val o = try { JSONObject(json) } catch (e: Exception) { return null }
            val locked = o.optBoolean("locked", false)
            val tasks = o.optJSONArray("tasks")
            val all = ArrayList<Row>()
            if (!locked && tasks != null) for (i in 0 until tasks.length()) {
                val t = tasks.optJSONObject(i) ?: continue
                all += Row(
                    id = t.optString("id"),
                    title = text(t, "title", 200),
                    time = text(t, "time", 5)?.takeIf { TIME.matches(it) },
                    date = text(t, "date", 10)?.takeIf { DATE.matches(it) },
                    project = text(t, "project", 100),
                    priority = t.optInt("priority", 4).coerceIn(1, 4),
                    overdue = t.optBoolean("overdue", false),
                    due = text(t, "due", 10)?.takeIf { DATE.matches(it) },
                    deadline = deadline(t),
                    subtasks = subtasks(t),
                    projectColor = colour(t),
                )
            }
            val rows = all.filter { it.id.isNotEmpty() }.take(MAX_ROWS)
            val count = o.optInt("count", rows.size).coerceAtLeast(0)
            val actions = o.optJSONArray("actions")
            val complete = actions != null && (0 until actions.length()).any { actions.optString(it) == "complete" }
            val upcoming = o.optJSONObject("upcoming")?.let { u ->
                val list = u.optJSONArray("tasks")
                val upRows = ArrayList<Row>()
                if (!locked && list != null) for (i in 0 until list.length()) {
                    val t = list.optJSONObject(i) ?: continue
                    val date = text(t, "date", 10)?.takeIf { DATE.matches(it) } ?: continue
                    upRows += Row(
                        id = t.optString("id"),
                        title = text(t, "title", 200),
                        time = text(t, "time", 5)?.takeIf { TIME.matches(it) },
                        date = date,
                        project = text(t, "project", 100),
                        priority = t.optInt("priority", 4).coerceIn(1, 4),
                        overdue = false,
                        due = text(t, "due", 10)?.takeIf { DATE.matches(it) },
                        deadline = deadline(t),
                        subtasks = subtasks(t),
                        projected = t.optBoolean("projected", false),
                    )
                }
                val shown = upRows.filter { it.id.isNotEmpty() }.take(MAX_ROWS)
                val upCount = u.optInt("count", shown.size).coerceAtLeast(0)
                // Projected dates are outside the count (upcoming-widget-options D2).
                Upcoming(upCount, shown, (upCount - shown.count { !it.projected }).coerceAtLeast(0))
            }
            val inbox = o.optJSONObject("inbox")?.let { i ->
                val list = i.optJSONArray("tasks")
                val inRows = ArrayList<Row>()
                if (!locked && list != null) for (n in 0 until list.length()) {
                    val t = list.optJSONObject(n) ?: continue
                    inRows += Row(
                        id = t.optString("id"),
                        title = text(t, "title", 200),
                        time = null,
                        date = null,
                        project = null,
                        priority = t.optInt("priority", 4).coerceIn(1, 4),
                        overdue = false,
                        deadline = deadline(t),
                        subtasks = subtasks(t),
                    )
                }
                val shown = inRows.filter { it.id.isNotEmpty() }.take(MAX_ROWS)
                val inCount = i.optInt("count", shown.size).coerceAtLeast(0)
                Inbox(inCount, shown, (inCount - shown.size).coerceAtLeast(0))
            }
            // android-project-widget D1: each project's rows carry their due date (the occurrence a tick names) and time.
            fun projectRows(p: JSONObject, id: String): Project {
                val tasksOf = p.optJSONArray("tasks")
                val pRows = ArrayList<Row>()
                if (!locked && tasksOf != null) for (i in 0 until tasksOf.length()) {
                    val t = tasksOf.optJSONObject(i) ?: continue
                    pRows += Row(
                        id = t.optString("id"),
                        title = text(t, "title", 200),
                        time = text(t, "time", 5)?.takeIf { TIME.matches(it) },
                        date = null,
                        // A saved view's row names its project (widget-view-project, #3586); a project's rows don't.
                        project = text(t, "project", 100),
                        priority = t.optInt("priority", 4).coerceIn(1, 4),
                        overdue = t.optBoolean("overdue"),
                        due = text(t, "due", 10)?.takeIf { DATE.matches(it) },
                        deadline = deadline(t),
                        subtasks = subtasks(t),
                    )
                }
                val shown = pRows.filter { it.id.isNotEmpty() }.take(MAX_PROJECT_ROWS)
                val pCount = p.optInt("count", shown.size).coerceAtLeast(0)
                val wsId = if (locked) null else text(p, "workspaceId", 200)
                return Project(id, if (locked) null else text(p, "name", 100), pCount, shown, (pCount - shown.size).coerceAtLeast(0), wsId)
            }
            fun listsOf(key: String, prefix: String) = o.optJSONArray(key)?.let { list ->
                val out = ArrayList<Project>()
                for (n in 0 until list.length()) {
                    val p = list.optJSONObject(n) ?: continue
                    val id = p.optString("id").takeIf { it.isNotEmpty() } ?: continue
                    out += projectRows(p, prefix + id)
                    if (out.size == MAX_PROJECTS) break
                }
                out
            }
            val projects = listsOf("projects", "")
            val views = listsOf("views", VIEW_PREFIX).orEmpty()
            val workspaceLists = mutableListOf<WorkspaceLists>()
            val lists = o.optJSONArray("workspaceLists")
            if (!locked && lists != null) for (n in 0 until minOf(lists.length(), MAX_PROJECTS)) {
                val w = lists.optJSONObject(n) ?: continue
                val id = text(w, "id", 200) ?: continue
                val name = text(w, "name", 100) ?: continue
                val today = w.optJSONObject("today") ?: continue
                val inbox = w.optJSONObject("inbox") ?: continue
                workspaceLists += WorkspaceLists(id, name, w.optBoolean("hidden"), projectRows(today, TODAY), projectRows(inbox, INBOX))
            }
            val workspaces = o.optJSONArray("workspaces")?.let { list ->
                val out = ArrayList<Workspace>()
                for (n in 0 until list.length()) {
                    val w = list.optJSONObject(n) ?: continue
                    val id = w.optString("id").takeIf { it.isNotEmpty() } ?: continue
                    out += Workspace(id, if (locked) null else text(w, "name", 100), w.optBoolean("default", false))
                    if (out.size == MAX_WORKSPACES) break
                }
                out
            }
            val labels = o.optJSONArray("labels")?.let { list ->
                val out = ArrayList<Label>()
                for (n in 0 until list.length()) {
                    val l = list.optJSONObject(n) ?: continue
                    val id = l.optString("id").takeIf { it.isNotEmpty() } ?: continue
                    out += Label(id, if (locked) null else text(l, "name", 100), if (locked) null else text(l, "workspaceId", 200))
                    if (out.size == MAX_LABELS) break
                }
                out
            }
            return WidgetModel(
                updatedAt = o.optLong("updatedAt", 0),
                locked = locked,
                count = count,
                overdue = o.optInt("overdue", 0).coerceAtLeast(0),
                canComplete = complete && !locked,
                canCompleteOn = complete && !locked && actions != null && (0 until actions.length()).any { actions.optString(it) == "complete-on" },
                today = text(o, "today", 10)?.takeIf { DATE.matches(it) },
                dayStart = if (o.has("dayStart")) o.optInt("dayStart", -1).takeIf { it in 0 until 24 * 60 } else null,
                rows = rows,
                more = (count - rows.size).coerceAtLeast(0),
                upcoming = upcoming,
                inbox = inbox,
                deadlineDates = o.optBoolean("deadlineDates", false),
                projects = projects,
                views = views,
                workspaceLists = workspaceLists,
                workspaces = workspaces,
                labels = labels,
                canTomorrow = !locked && actions != null && (0 until actions.length()).any { actions.optString(it) == "tomorrow" },
            )
        }

        private val COLOUR = Regex("""#[0-9A-Fa-f]{6}""")

        /** A row's project colour (iphone-widgets-glance D1); null when absent or not `#RRGGBB`. */
        private fun colour(t: JSONObject): String? = text(t, "projectColor", 7)?.takeIf { COLOUR.matches(it) }

        /** A row's deadline (widget-rows-like-app D1); null when absent or not a date. */
        private fun deadline(t: JSONObject): String? = text(t, "deadline", 10)?.takeIf { DATE.matches(it) }

        /** A row's subtasks (widget-rows-like-app D1); null when absent, empty or not counts. */
        private fun subtasks(t: JSONObject): Subtasks? {
            val s = t.optJSONObject("subtasks") ?: return null
            val total = s.optInt("total", 0)
            val done = s.optInt("done", -1)
            return if (total > 0 && done in 0..total) Subtasks(done, total) else null
        }

        /**
         * The app's logical today (android-upcoming-calendar-widgets D7): the phone's date [dayStart]
         * minutes earlier, as the web app's logicalDay; without one the published [today], else the phone's date.
         */
        fun logicalToday(dayStart: Int?, today: String?, now: LocalDateTime = LocalDateTime.now()): LocalDate = when {
            dayStart != null -> now.minusMinutes(dayStart.toLong()).toLocalDate()
            today != null -> try { LocalDate.parse(today) } catch (e: Exception) { now.toLocalDate() }
            else -> now.toLocalDate()
        }

        private fun text(o: JSONObject, key: String, max: Int): String? =
            if (o.isNull(key)) null else o.optString(key).take(max).ifEmpty { null }
    }
}

/**
 * Completions ticked on the widgets that no publication has confirmed yet (android-widget-list D2):
 * `{key: ms}`, the key a Today row's task id, or `id@date` for an Upcoming row, so a repeating task
 * shows again under its next date (android-upcoming-calendar-widgets D3). A row stays hidden until a
 * publication leaves it out, or for [HIDE_MS] at most, so a completion that never ran shows the
 * task again. Pure for tests.
 */
object WidgetPending {
    const val HIDE_MS = 30 * 60 * 1000L

    /** The pending key of a tick: the task id in Today ([date] null), `id@date` in Upcoming. */
    fun key(taskId: String, date: String?): String = if (date == null) taskId else "$taskId@$date"

    private val OCCURRENCE = Regex("""^(.+)@\d{4}-\d\d-\d\d$""")

    /** The tasks of the pending keys: a tick in Upcoming hides the task's Today row too (D3). */
    fun ids(pending: Set<String>): Set<String> = pending.mapTo(HashSet()) { OCCURRENCE.find(it)?.groupValues?.get(1) ?: it }

    fun parse(json: String?): Map<String, Long> {
        if (json.isNullOrEmpty()) return emptyMap()
        val o = try { JSONObject(json) } catch (e: Exception) { return emptyMap() }
        return o.keys().asSequence().associateWith { o.optLong(it, 0) }.filterValues { it > 0 }
    }

    fun toJson(pending: Map<String, Long>): String = JSONObject().apply { pending.forEach { (k, v) -> put(k, v) } }.toString()

    /** The ids hidden now: ticked less than [HIDE_MS] ago. */
    fun active(pending: Map<String, Long>, now: Long): Set<String> =
        pending.filterValues { now - it in 0 until HIDE_MS }.keys

    /** After a new publication: keep only the ticks it still lists (Today, the Inbox and the projects by id, Upcoming by occurrence) and that are not too old. */
    fun prune(pending: Map<String, Long>, published: WidgetModel?, now: Long): Map<String, Long> {
        val listed = (published?.rows?.map { it.id }.orEmpty() + published?.inbox?.rows?.map { it.id }.orEmpty() +
            published?.projects?.flatMap { p -> p.rows.map { it.id } }.orEmpty() +
            published?.views?.flatMap { p -> p.rows.map { it.id } }.orEmpty() +
            published?.workspaceLists?.flatMap { w -> (w.today.rows + w.inbox.rows).map { it.id } }.orEmpty() +
            published?.upcoming?.rows?.map { key(it.id, it.date) }.orEmpty()).toSet()
        return pending.filter { (id, at) -> id in listed && now - at in 0 until HIDE_MS }
    }

    fun add(pending: Map<String, Long>, id: String, now: Long): Map<String, Long> =
        active(pending, now).associateWith { pending.getValue(it) } + (id to now)
}
