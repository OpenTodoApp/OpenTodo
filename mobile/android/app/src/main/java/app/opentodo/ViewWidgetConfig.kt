package app.opentodo

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Each selected path follows All (null) or a fixed set of workspaces. Empty never means All. */
internal data class ViewWidgetConfig(val scopes: Map<String, Set<String>?>) {
    constructor(workspaceIds: Set<String>? = null, views: Set<String> = setOf("/today")) :
        this(views.associateWith { workspaceIds })

    val views get() = scopes.keys

    fun withView(choice: ViewChoice, enabled: Boolean): ViewWidgetConfig {
        if (!enabled) return ViewWidgetConfig(scopes - choice.path)
        val owner = choice.project?.workspaceId
        return ViewWidgetConfig(scopes + (choice.path to owner?.let { setOf(it) }))
    }

    /** All is exclusive. Removing the last explicit workspace leaves the choice incomplete. */
    fun toggleWorkspace(path: String, id: String?): ViewWidgetConfig {
        val ids = scopes[path].orEmpty()
        val next = when {
            id == null -> null
            id in ids -> ids - id
            else -> ids + id
        }
        return ViewWidgetConfig(scopes + (path to next))
    }

    /** A publication may change while editing. A lost selection must never silently become All. */
    fun forSave(choices: List<ViewChoice>, model: WidgetModel?): ViewWidgetConfig? {
        if (model?.locked == true) return null
        val available = model?.pickableWorkspaces().orEmpty().map { it.id }.toSet()
        val selected = choices.filter { it.selected(this, model) }
        if (selected.isEmpty()) return null
        return ViewWidgetConfig(selected.associate { choice ->
            val owner = choice.project?.workspaceId
            val ids = if (owner != null && owner in available) setOf(owner) else scopes[choice.path]?.intersect(available)
            if (ids?.isEmpty() == true) return null
            choice.path to ids
        })
    }

    fun toJson(): String = JSONObject().put("scopes", JSONObject().apply {
        for ((path, ids) in scopes) put(path, if (ids == null) JSONObject.NULL else JSONArray(ids))
    }).toString()

    companion object {
        private fun strings(a: JSONArray?): Set<String> {
            if (a == null) return emptySet()
            return (0 until a.length()).mapNotNull { (a.opt(it) as? String)?.takeIf(String::isNotBlank) }.toSet()
        }

        fun parse(json: String?): ViewWidgetConfig {
            if (json.isNullOrEmpty()) return ViewWidgetConfig()
            val o = try { JSONObject(json) } catch (_: Exception) { return ViewWidgetConfig() }
            if (o.has("scopes")) {
                val scopes = o.optJSONObject("scopes") ?: return ViewWidgetConfig(emptyMap())
                return ViewWidgetConfig(scopes.keys().asSequence().associateWith { path ->
                    if (scopes.isNull(path)) null else strings(scopes.optJSONArray(path))
                })
            }

            // Older widgets used one workspace choice for every selected path.
            // A widget saved by the single-choice picker has workspaceId, view and optionally projectId.
            val ids = if (o.has("workspaceIds")) strings(o.optJSONArray("workspaceIds"))
                else (o.opt("workspaceId") as? String)?.takeIf(String::isNotBlank)?.let { setOf(it) }
            val paths = if (o.has("views")) strings(o.optJSONArray("views")) else when (o.optString("view")) {
                "upcoming" -> setOf("/upcoming")
                "inbox" -> setOf("/inbox")
                "project" -> setOfNotNull((o.opt("projectId") as? String)?.takeIf(String::isNotBlank)?.let(WidgetAction::projectPath))
                else -> setOf("/today")
            }
            return ViewWidgetConfig(ids, paths)
        }
    }
}

/** Paths identify lists in the picker. Only lists in the current publication can supply a row or a tap. */
internal data class ViewChoice(val path: String, val label: Int, val project: WidgetModel.Project? = null) {
    fun name(context: Context): String = project?.name ?: context.getString(label)

    /** Legacy selections can have a shared restriction. Never follow a list into a different scope. */
    fun selected(config: ViewWidgetConfig, publication: WidgetModel?): Boolean {
        if (path !in config.views) return false
        if (project == null) return true
        val ids = config.scopes[path]
        if (ids != null) return project.workspaceId in ids
        return publication?.workspaces.orEmpty().none { it.id == project.workspaceId && it.hidden }
    }

    companion object {
        private val builtins = listOf(
            ViewChoice("/today", R.string.widget_today),
            ViewChoice("/upcoming", R.string.widget_upcoming),
            ViewChoice("/inbox", R.string.widget_inbox),
        )

        fun choices(publication: WidgetModel?): List<ViewChoice> {
            if (publication == null || publication.locked) return builtins
            // A scoped publication has saved lists per workspace. Its global views may contain other tasks.
            val ids = publication.workspaces?.map { it.id }?.toSet()
            val lists = if (ids == null && publication.workspaceInboxes == null) publication.pickable()
            else (publication.projects.orEmpty() + publication.workspaceInboxes.orEmpty().flatMap { it.views })
                .filter { it.name != null && it.workspaceId in ids.orEmpty() }
            return builtins + lists.map {
                ViewChoice(WidgetAction.projectPath(it.id), R.string.widget_project, it)
            }
        }
    }
}

/** Keep the source of each row for Back, the occurrence tick and each list's overflow link. */
internal data class ViewLine(val source: ViewChoice, val item: WidgetModel.Item)

internal data class ViewContent(val selected: List<ViewChoice>, val lines: List<ViewLine>, val count: Int?) {
    /** Count a workspace once even when several lists include it. Never use global progress for a subset. */
    fun doneToday(config: ViewWidgetConfig, model: WidgetModel?, pending: Set<String>, legacyDone: Int? = null): Int? {
        if (model == null || model.locked || count == null) return null
        val published = if (model.workspaces == null && model.workspaceInboxes == null) {
            // Before workspace slices, Today and Upcoming covered the whole account.
            if (config.scopes.values.any { it != null } || selected.none { it.path == "/today" || it.path == "/upcoming" }) return null
            legacyDone ?: return null
        } else {
            val ids = selected.flatMapTo(mutableSetOf()) { source ->
                source.project?.workspaceId?.let { setOf(it) } ?: model.includedWorkspaceIds(config.scopes[source.path])
            }
            if (ids.isEmpty()) return null
            val slices = model.workspaceInboxes?.associateBy { it.workspaceId } ?: return null
            ids.sumOf { slices[it]?.doneToday ?: return null }
        }
        if (pending.isEmpty()) return published
        // The difference between the two deduplicated counts excludes projections and unrelated ticks.
        val before = resolve(config, model, emptySet()).count ?: return null
        return published + (before - count).coerceAtLeast(0)
    }

    companion object {
        fun resolve(config: ViewWidgetConfig, publication: WidgetModel?, pending: Set<String>): ViewContent {
            val selected = ViewChoice.choices(publication).filter { it.selected(config, publication) }
            if (publication == null || selected.isEmpty()) return ViewContent(selected, emptyList(), null)

            val lines = mutableListOf<ViewLine>()
            val seen = mutableSetOf<Pair<String, String?>>()
            var total = 0
            var truncated = false
            var unknown = publication.locked && config.scopes.values.singleOrNull() == null
            for (source in selected) {
                val ids = config.scopes[source.path]
                val model = if (source.project == null) publication.forWorkspaces(ids) else publication
                val slices = model.workspaceInboxes
                if (source.project == null && slices != null && publication.workspaces != null &&
                    slices.size < publication.includedWorkspaceIds(ids).size) unknown = true
                val (items, count) = when (source.path) {
                    "/today" -> {
                        if (slices != null && (slices.isEmpty() || slices.any { it.todayCount == null })) unknown = true
                        model.items(pending) to model.visibleCount(pending)
                    }
                    "/upcoming" -> {
                        if (slices != null && (slices.isEmpty() || slices.any { it.upcoming == null })) unknown = true
                        model.upcomingItems(pending) to model.upcomingCount(pending)
                    }
                    "/inbox" -> model.inboxItems(pending) to model.inboxCount(pending)
                    else -> {
                        val project = requireNotNull(source.project)
                        model.projectItems(project, pending) to model.projectCount(project, pending)
                    }
                }
                total += count
                for (item in items) {
                    when (item) {
                        is WidgetModel.Item.Task -> {
                            val row = item.row
                            if (!seen.add(row.id to if (row.projected) row.date else null)) {
                                if (!row.projected) total--
                                continue
                            }
                        }
                        is WidgetModel.Item.More -> truncated = true
                        // A day heading would also cover the next list. Mixed rows show their own dates.
                        else -> if (selected.size > 1) continue
                    }
                    lines += ViewLine(source, item)
                }
            }
            if (selected.size > 1 && truncated) unknown = true // Unpublished matches may overlap.
            return ViewContent(selected, lines, if (unknown) null else total)
        }
    }
}
