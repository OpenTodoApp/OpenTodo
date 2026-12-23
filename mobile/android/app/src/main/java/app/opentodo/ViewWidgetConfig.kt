package app.opentodo

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Device-local choices. A null scope follows All workspaces. An empty set never means All. */
internal data class ViewWidgetConfig(
    val workspaceIds: Set<String>? = null,
    val views: Set<String> = setOf("/today"),
) {
    fun toJson(): String = JSONObject().apply {
        if (workspaceIds != null) put("workspaceIds", JSONArray(workspaceIds))
        put("views", JSONArray(views))
    }.toString()

    companion object {
        fun parse(json: String?): ViewWidgetConfig {
            if (json.isNullOrEmpty()) return ViewWidgetConfig()
            val o = try { JSONObject(json) } catch (_: Exception) { return ViewWidgetConfig() }
            fun strings(key: String): Set<String> {
                val a = o.optJSONArray(key) ?: return emptySet()
                return (0 until a.length()).mapNotNull { (a.opt(it) as? String)?.takeIf(String::isNotBlank) }.toSet()
            }

            // A widget saved by the single-choice picker has workspaceId, view and optionally projectId.
            val ids = if (o.has("workspaceIds")) strings("workspaceIds")
                else (o.opt("workspaceId") as? String)?.takeIf(String::isNotBlank)?.let { setOf(it) }
            val paths = if (o.has("views")) strings("views") else when (o.optString("view")) {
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

    companion object {
        private val builtins = listOf(
            ViewChoice("/today", R.string.widget_today),
            ViewChoice("/upcoming", R.string.widget_upcoming),
            ViewChoice("/inbox", R.string.widget_inbox),
        )

        fun choices(scoped: WidgetModel?): List<ViewChoice> = builtins + scoped?.pickable().orEmpty().map {
            ViewChoice(WidgetAction.projectPath(it.id), R.string.widget_project, it)
        }
    }
}

/** Keep the source of each row for Back, the occurrence tick and each list's overflow link. */
internal data class ViewLine(val source: ViewChoice, val item: WidgetModel.Item)

internal data class ViewContent(val selected: List<ViewChoice>, val lines: List<ViewLine>, val count: Int?) {
    companion object {
        fun resolve(config: ViewWidgetConfig, publication: WidgetModel?, pending: Set<String>): ViewContent {
            val model = publication?.forWorkspaces(config.workspaceIds)
            val selected = ViewChoice.choices(model).filter { it.path in config.views }
            if (model == null || selected.isEmpty()) return ViewContent(selected, emptyList(), null)

            val lines = mutableListOf<ViewLine>()
            val seen = mutableSetOf<Pair<String, String?>>()
            var total = 0
            var truncated = false
            for (source in selected) {
                val (items, count) = when (source.path) {
                    "/today" -> model.items(pending) to model.visibleCount(pending)
                    "/upcoming" -> model.upcomingItems(pending) to model.upcomingCount(pending)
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
            val unknown = when {
                model.locked && (config.views.size > 1 || config.workspaceIds == null) -> true
                selected.size > 1 && truncated -> true // Unpublished matches may overlap.
                model.workspaceInboxes == null -> false
                "/today" in config.views && model.workspaceInboxes.none { it.todayCount != null } -> true
                "/upcoming" in config.views && model.workspaceInboxes.none { it.upcoming != null } -> true
                else -> false
            }
            return ViewContent(selected, lines, if (unknown) null else total)
        }
    }
}
