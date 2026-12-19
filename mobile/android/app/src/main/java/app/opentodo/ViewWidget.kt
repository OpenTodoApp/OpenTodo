package app.opentodo

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.text.format.DateFormat
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import org.json.JSONObject
import java.time.LocalDate

/**
 * Per-widget Workspace & View configuration for [ViewWidget] (android-view-widget D2).
 * Stored device-local in [Prefs]; never synced. Pure Kotlin for JVM tests.
 */
data class ViewWidgetConfig(
    /** Null means All workspaces (unfiltered Today/Upcoming, default Inbox, all projects). */
    val workspaceId: String? = null,
    val view: Kind = Kind.TODAY,
    val projectId: String? = null,
) {
    enum class Kind(val wire: String) {
        TODAY("today"),
        UPCOMING("upcoming"),
        INBOX("inbox"),
        PROJECT("project"),
        ;

        companion object {
            fun fromWire(s: String?): Kind = entries.firstOrNull { it.wire == s } ?: TODAY
        }
    }

    fun toJson(): String = JSONObject().apply {
        if (!workspaceId.isNullOrEmpty()) put("workspaceId", workspaceId)
        put("view", view.wire)
        if (view == Kind.PROJECT && !projectId.isNullOrEmpty()) put("projectId", projectId)
    }.toString()

    /** The web app route opened by "+ N more" or tapping the view. */
    fun openPath(): String = when (view) {
        Kind.TODAY -> "/today"
        Kind.UPCOMING -> "/upcoming"
        Kind.INBOX -> "/inbox"
        Kind.PROJECT -> projectId?.takeIf { it.isNotEmpty() }?.let { WidgetAction.projectPath(it) } ?: "/projects"
    }

    companion object {
        fun parse(json: String?): ViewWidgetConfig {
            if (json.isNullOrEmpty()) return ViewWidgetConfig()
            val o = try { JSONObject(json) } catch (e: Exception) { return ViewWidgetConfig() }
            val kind = Kind.fromWire(o.optString("view"))
            val ws = if (o.isNull("workspaceId")) null else o.optString("workspaceId").take(200).ifEmpty { null }
            val proj = if (o.isNull("projectId")) null else o.optString("projectId").take(200).ifEmpty { null }
            return ViewWidgetConfig(
                workspaceId = ws,
                view = kind,
                projectId = if (kind == Kind.PROJECT) proj else null,
            )
        }
    }
}

/**
 * Configurable View & Workspace widget (android-view-widget): shows Today, Upcoming, Inbox, or a
 * chosen Project optionally scoped to a chosen Workspace. Tapping the header reopens
 * [ViewConfigActivity] so workspace or view can be switched anytime.
 */
class ViewWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) prefs.setWidgetView(id, null)
    }

    companion object {
        fun headerLabel(context: Context, config: ViewWidgetConfig, model: WidgetModel?): String {
            val viewName = when (config.view) {
                ViewWidgetConfig.Kind.TODAY -> context.getString(R.string.widget_today)
                ViewWidgetConfig.Kind.UPCOMING -> context.getString(R.string.widget_upcoming)
                ViewWidgetConfig.Kind.INBOX -> context.getString(R.string.widget_inbox)
                ViewWidgetConfig.Kind.PROJECT -> model?.project(config.projectId, config.workspaceId)?.name ?: context.getString(R.string.widget_project)
            }
            val wsName = model?.workspaceName(config.workspaceId)
            return if (!wsName.isNullOrEmpty() && config.view != ViewWidgetConfig.Kind.PROJECT) "$wsName · $viewName" else viewName
        }

        fun resolveCount(config: ViewWidgetConfig, model: WidgetModel?, pending: Set<String>): Int? {
            if (model == null) return null
            return when (config.view) {
                ViewWidgetConfig.Kind.TODAY -> model.visibleCountForWorkspace(config.workspaceId, pending)
                ViewWidgetConfig.Kind.UPCOMING -> model.upcomingCountForWorkspace(config.workspaceId, pending)
                ViewWidgetConfig.Kind.INBOX -> model.inboxCountForWorkspace(config.workspaceId, pending)
                ViewWidgetConfig.Kind.PROJECT -> model.project(config.projectId, config.workspaceId)?.let { model.projectCount(it, pending) }
            }
        }

        fun resolveItems(config: ViewWidgetConfig, model: WidgetModel?, pending: Set<String>): List<WidgetModel.Item> {
            if (model == null) return emptyList()
            return when (config.view) {
                ViewWidgetConfig.Kind.TODAY -> model.itemsForWorkspace(config.workspaceId, pending)
                ViewWidgetConfig.Kind.UPCOMING -> model.upcomingItemsForWorkspace(config.workspaceId, pending)
                ViewWidgetConfig.Kind.INBOX -> model.inboxItemsForWorkspace(config.workspaceId, pending)
                ViewWidgetConfig.Kind.PROJECT -> model.project(config.projectId, config.workspaceId)?.let { model.projectItems(it, pending) } ?: emptyList()
            }
        }

        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = Prefs(context)
            val model = WidgetModel.parse(prefs.widget)
            val pending = WidgetStore.pending(context)
            val updatedText = model?.let { context.getString(R.string.widget_updated, DateFormat.getTimeFormat(context).format(it.updatedAt)) } ?: ""

            for (id in ids) {
                val cfg = ViewWidgetConfig.parse(prefs.widgetView(id))
                val count = resolveCount(cfg, model, pending)
                val title = headerLabel(context, cfg, model)
                val project = if (cfg.view == ViewWidgetConfig.Kind.PROJECT) model?.project(cfg.projectId, cfg.workspaceId) else null

                val message = when {
                    model == null -> context.getString(R.string.widget_open_app)
                    model.locked && (count == null || cfg.workspaceId != null && cfg.view == ViewWidgetConfig.Kind.TODAY) ->
                        context.getString(R.string.widget_calendar_locked)
                    model.locked -> when (cfg.view) {
                        ViewWidgetConfig.Kind.TODAY -> context.getString(R.string.widget_locked, count ?: 0, model.overdue)
                        ViewWidgetConfig.Kind.UPCOMING -> context.getString(R.string.widget_upcoming_locked, count ?: 0)
                        ViewWidgetConfig.Kind.INBOX -> context.getString(R.string.widget_inbox_locked, count ?: 0)
                        ViewWidgetConfig.Kind.PROJECT -> if (project != null) context.getString(R.string.widget_project_locked, count ?: 0) else context.getString(R.string.widget_project_choose)
                    }
                    cfg.view == ViewWidgetConfig.Kind.PROJECT && project == null -> context.getString(R.string.widget_project_choose)
                    else -> when (cfg.view) {
                        ViewWidgetConfig.Kind.TODAY -> context.getString(R.string.widget_empty)
                        ViewWidgetConfig.Kind.UPCOMING -> context.getString(R.string.widget_upcoming_empty)
                        ViewWidgetConfig.Kind.INBOX -> context.getString(R.string.widget_inbox_empty)
                        ViewWidgetConfig.Kind.PROJECT -> context.getString(R.string.widget_project_empty)
                    }
                }

                val v = RemoteViews(context.packageName, R.layout.widget_view)
                v.setTextViewText(R.id.pick, title)
                v.setTextViewText(R.id.count, count?.toString() ?: "")
                v.setTextViewText(R.id.updated, updatedText)
                v.setTextViewText(R.id.message, message)
                v.setOnClickPendingIntent(R.id.header, ViewConfigActivity.pending(context, id))
                v.setOnClickPendingIntent(R.id.add, WidgetStore.open(context, ReminderSchedule.QUICK_ADD_PATH, 200))
                val service = Intent(context, ViewListService::class.java)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                    .setData(Uri.parse("opentodo-widget-view:$id"))
                @Suppress("DEPRECATION")
                v.setRemoteAdapter(R.id.list, service)
                v.setEmptyView(R.id.list, R.id.message)
                v.setPendingIntentTemplate(R.id.list, WidgetAction.template(context))
                manager.updateAppWidget(id, v)
            }
            @Suppress("DEPRECATION")
            manager.notifyAppWidgetViewDataChanged(ids, R.id.list)
        }
    }
}

class ViewListService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
        ViewListFactory(applicationContext, intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID))
}

internal class ViewListFactory(private val context: Context, private val widgetId: Int) : RemoteViewsService.RemoteViewsFactory {
    private var config = ViewWidgetConfig()
    private var items: List<WidgetModel.Item> = emptyList()
    private var canComplete = false
    private var monthDay = "MMM d"
    private var dayHeading = "EEE, MMM d"
    private var today = LocalDate.now()
    private var style = WidgetRows.Style(LocalDate.now(), false)

    override fun onCreate() {}
    override fun onDestroy() {}

    override fun onDataSetChanged() {
        val prefs = Prefs(context)
        config = ViewWidgetConfig.parse(prefs.widgetView(widgetId))
        val model = WidgetModel.parse(prefs.widget)
        items = ViewWidget.resolveItems(config, model, WidgetStore.pending(context))
        canComplete = model?.canComplete == true
        monthDay = TodayWidget.monthDay()
        dayHeading = TodayWidget.weekdayMonthDay()
        today = model?.logicalToday() ?: LocalDate.now()
        style = WidgetRows.Style.of(model)
    }

    override fun getCount(): Int = items.size
    override fun getViewTypeCount(): Int = 2
    override fun hasStableIds(): Boolean = true
    override fun getLoadingView(): RemoteViews? = null
    override fun getItemId(position: Int): Long = WidgetRows.itemId(items.getOrNull(position))

    override fun getViewAt(position: Int): RemoteViews = when (val item = items.getOrNull(position)) {
        is WidgetModel.Item.Task -> {
            val isUpcoming = config.view == ViewWidgetConfig.Kind.UPCOMING
            val shownDate = if (!isUpcoming) item.row.date?.let { TodayWidget.shortDate(it, monthDay) } else null
            val dayArg = if (isUpcoming) item.row.date else null
            WidgetRows.row(context, item.row, canComplete && !item.row.projected, shownDate, dayArg, style, config.openPath())
        }
        is WidgetModel.Item.Heading -> WidgetRows.heading(
            context,
            context.getString(if (item.group == WidgetModel.Group.EARLIER) R.string.widget_earlier else R.string.widget_today),
            null,
        )
        is WidgetModel.Item.Day -> WidgetRows.heading(
            context,
            TodayWidget.dayHeading(item.date, today, context.getString(R.string.widget_tomorrow), dayHeading),
            null,
        )
        is WidgetModel.Item.More -> WidgetRows.heading(
            context,
            context.getString(R.string.widget_more, item.count),
            moreFillIn(config),
        )
        null -> WidgetRows.heading(context, "", null)
    }

    private fun moreFillIn(cfg: ViewWidgetConfig): Intent = when (cfg.view) {
        ViewWidgetConfig.Kind.TODAY -> WidgetAction.fillOpenToday()
        ViewWidgetConfig.Kind.UPCOMING -> WidgetAction.fillOpenUpcoming()
        ViewWidgetConfig.Kind.INBOX -> WidgetAction.fillOpenInbox()
        ViewWidgetConfig.Kind.PROJECT -> cfg.projectId?.let { WidgetAction.fillOpenProject(it) } ?: WidgetAction.fillOpenToday()
    }
}
