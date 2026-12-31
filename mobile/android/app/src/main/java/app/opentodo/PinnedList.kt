package app.opentodo

/** A window onto one of the widget lists, in the engine's order. No independent task or view cache. */
internal data class PinnedList(
    val key: String,
    val name: String?,
    val count: Int,
    val rows: List<WidgetModel.Row>,
) {
    val path: String get() = when (key) {
        TODAY, UPCOMING, INBOX -> "/$key"
        else -> WidgetAction.projectPath(key.removePrefix(PROJECT))
    }

    val addPath: String get() =
        if (key.startsWith(WidgetModel.VIEW_PREFIX)) ReminderSchedule.QUICK_ADD_PATH else WidgetStore.addPath(key)

    fun date(row: WidgetModel.Row): String? = if (key == UPCOMING) row.date else null

    /** A tick must still name this row and occurrence in both the notification and the widget queue. */
    fun accepts(model: WidgetModel, id: String, date: String?, due: String?): Boolean {
        if (model.locked || !model.canComplete) return false
        val row = rows.firstOrNull { it.id == id && date(it) == date } ?: return false
        val queued = model.row(id, date) ?: return false
        // The Inbox preview may omit due. Check the occurrence WidgetStore.complete will actually send.
        return !row.projected && !queued.projected && queued.due == due && (row.due == null || row.due == due)
    }

    companion object {
        const val TODAY = "today"
        const val UPCOMING = "upcoming"
        const val INBOX = "inbox"
        private const val PROJECT = "project:"
        private const val LIMIT = 5

        fun key(project: WidgetModel.Project): String =
            if (project.id.startsWith(WidgetModel.VIEW_PREFIX)) project.id else PROJECT + project.id

        /** A workspace matters when otherwise identical choices would be indistinguishable. */
        fun names(model: WidgetModel): Map<String, String> {
            val lists = model.pickable()
            val counts = lists.groupingBy { it.name }.eachCount()
            val workspaces = model.pickableWorkspaces().associate { it.id to it.name }
            return lists.associate {
                val name = it.name.orEmpty()
                val workspace = workspaces[it.workspaceId]
                key(it) to if (counts[name] == 1 || workspace == null) name else "$name · $workspace"
            }
        }

        fun choices(model: WidgetModel): List<String> = if (model.locked) emptyList() else buildList {
            add(TODAY)
            if (model.upcoming != null) add(UPCOMING)
            if (model.inbox != null) add(INBOX)
            for (p in model.pickable()) add(key(p))
        }

        /** Missing and locked publications must never fall back to another list. */
        fun resolve(key: String, model: WidgetModel, pending: Set<String>): PinnedList? {
            if (model.locked) return null
            fun rows(items: List<WidgetModel.Item>) =
                items.filterIsInstance<WidgetModel.Item.Task>().take(LIMIT).map { it.row }
            return when (key) {
                TODAY -> PinnedList(key, null, model.visibleCount(pending), rows(model.items(pending)))
                UPCOMING -> model.upcoming?.let { PinnedList(key, null, model.upcomingCount(pending), rows(model.upcomingItems(pending))) }
                INBOX -> model.inbox?.let { PinnedList(key, null, model.inboxCount(pending), rows(model.inboxItems(pending))) }
                else -> {
                    val project = model.pickable().firstOrNull { key(it) == key } ?: return null
                    PinnedList(key, names(model)[key], model.projectCount(project, pending), rows(model.projectItems(project, pending)))
                }
            }
        }
    }
}
