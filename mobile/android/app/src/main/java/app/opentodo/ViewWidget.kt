package app.opentodo

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import java.time.LocalDate

/** Configurable list widget. Tapping the header reopens the choices for this instance. */
class ViewWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) prefs.setWidgetView(id, null)
    }

    companion object {
        private fun headerLabel(context: Context, config: ViewWidgetConfig, model: WidgetModel?, content: ViewContent): String {
            fun summary(names: List<String>): String =
                if (names.size > 2) "${names.first()} +${names.size - 1}" else names.joinToString(", ")

            val title = summary(content.selected.map { it.name(context) }).ifEmpty { context.getString(R.string.widget_view) }
            val shared = content.selected.map { config.scopes[it.path] }.distinct().singleOrNull() ?: return title
            val names = model?.pickableWorkspaces().orEmpty().filter { it.id in shared }.mapNotNull { it.name }
            return if (names.isEmpty() || content.selected.singleOrNull()?.project != null) title else "${summary(names)} · $title"
        }

        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = Prefs(context)
            val json = prefs.widget
            val model = WidgetModel.parse(json)
            val pending = WidgetStore.pending(context)
            val legacyDone = if (model?.workspaces == null && model?.workspaceInboxes == null) CompletedModel.parse(json)?.today else null

            for (id in ids) {
                val cfg = ViewWidgetConfig.parse(prefs.widgetView(id))
                val content = ViewContent.resolve(cfg, model, pending)
                val title = headerLabel(context, cfg, model, content)
                val message = when {
                    model == null -> R.string.widget_open_app
                    model.locked -> R.string.widget_calendar_locked
                    content.selected.isEmpty() -> R.string.widget_view_choose
                    else -> when (content.selected.singleOrNull()?.path) {
                        "/today" -> R.string.widget_empty
                        "/upcoming" -> R.string.widget_upcoming_empty
                        "/inbox" -> R.string.widget_inbox_empty
                        else -> R.string.widget_view_empty
                    }
                }

                val v = RemoteViews(context.packageName, R.layout.widget_view)
                WidgetTheme.applyListContainer(v, prefs.widgetLook(id), R.id.pick, ring = true)
                WidgetRing.header(context, v, model?.updatedAt, content.count, content.doneToday(cfg, model, pending, legacyDone), neutralTrack = true)
                v.setTextViewText(R.id.pick, title)
                v.setTextViewText(R.id.message, context.getString(message))
                val picker = ViewConfigActivity.pending(context, id)
                v.setOnClickPendingIntent(R.id.header, picker)
                v.setOnClickPendingIntent(R.id.ring_box, picker)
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
    private var content = ViewContent(emptyList(), emptyList(), null)
    private var canComplete = false
    private var monthDay = "MMM d"
    private var dayHeading = "EEE, MMM d"
    private var today = LocalDate.now()
    private var style = WidgetRows.Style(LocalDate.now(), false)

    override fun onCreate() {}
    override fun onDestroy() {}

    override fun onDataSetChanged() {
        val prefs = Prefs(context)
        val config = ViewWidgetConfig.parse(prefs.widgetView(widgetId))
        val model = WidgetModel.parse(prefs.widget)
        content = ViewContent.resolve(config, model, WidgetStore.pending(context))
        canComplete = model?.canComplete == true
        monthDay = TodayWidget.monthDay()
        dayHeading = TodayWidget.weekdayMonthDay()
        today = model?.logicalToday() ?: LocalDate.now()
        style = WidgetRows.Style.of(model, prefs.widgetLook(widgetId))
    }

    override fun getCount(): Int = content.lines.size
    override fun getViewTypeCount(): Int = 2
    override fun hasStableIds(): Boolean = true
    override fun getLoadingView(): RemoteViews? = null
    override fun getItemId(position: Int): Long {
        val line = content.lines.getOrNull(position) ?: return -1L
        return if (line.item is WidgetModel.Item.More) (line.source.path.hashCode().toLong() shl 2) + 3L
        else WidgetRows.itemId(line.item)
    }

    override fun getViewAt(position: Int): RemoteViews {
        val (source, item) = content.lines.getOrNull(position) ?: return WidgetRows.heading(context, "", null, style.theme)
        val mixed = content.selected.size > 1
        return when (item) {
            is WidgetModel.Item.Task -> {
                val upcoming = source.path == "/upcoming"
                val date = when {
                    upcoming && !mixed -> null // A day heading already gives the date.
                    source.project != null -> item.row.due
                    else -> item.row.date
                }
                WidgetRows.row(context, item.row, canComplete && !item.row.projected,
                    date?.let { TodayWidget.shortDate(it, monthDay) }, if (upcoming) item.row.date else null, style, source.path).apply {
                    if (date != null) WidgetTheme.applyViewDate(this, context, style.theme, item.row.overdue)
                }
            }
            is WidgetModel.Item.Heading -> WidgetRows.heading(
                context,
                context.getString(if (item.group == WidgetModel.Group.EARLIER) R.string.widget_earlier else R.string.widget_today),
                null, style.theme,
            )
            is WidgetModel.Item.Day -> WidgetRows.heading(
                context,
                TodayWidget.dayHeading(item.date, today, context.getString(R.string.widget_tomorrow), dayHeading, todayText = context.getString(R.string.widget_today)),
                null, style.theme,
            )
            is WidgetModel.Item.More -> {
                val more = context.getString(R.string.widget_more, item.count)
                val open = when (source.path) {
                    "/today" -> WidgetAction.fillOpenToday()
                    "/upcoming" -> WidgetAction.fillOpenUpcoming()
                    "/inbox" -> WidgetAction.fillOpenInbox()
                    else -> WidgetAction.fillOpenProject(requireNotNull(source.project).id)
                }
                WidgetRows.heading(context, if (mixed) "${source.name(context)} · $more" else more, open, style.theme)
            }
        }
    }
}
