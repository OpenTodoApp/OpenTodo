package app.opentodo

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.view.ViewGroup
import android.widget.RemoteViews
import android.widget.RemoteViewsService

/** One snapshot for the ring and rows, including local checks waiting for a receipt. */
internal fun HabitModel.listRows(pending: String?): List<HabitModel.Habit> {
    if (locked) return emptyList()
    val changes = HabitPending.parse(pending)
    val today = logicalToday()
    val now = System.currentTimeMillis()
    return pickable().map { HabitPending.apply(it, today, changes, now) }
}

class HabitsListWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
        draw(context, manager, intArrayOf(id))

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) {
            prefs.setWidgetTheme(id, WidgetTheme.SYSTEM)
            prefs.setWidgetOpacity(id, 100)
        }
    }

    companion object {
        const val NEW_HABIT = "/habits?new=1"

        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray, scheduleDay: Boolean = true) {
            if (scheduleDay) CalendarWidget.scheduleNextDay(context)
            val prefs = Prefs(context)
            val raw = prefs.widget
            val model = HabitModel.parse(raw)
            val habits = model?.listRows(prefs.habitPending).orEmpty()
            val done = if (habits.isEmpty()) null else habits.count { it.checked }
            val message = when {
                raw == null -> R.string.widget_open_app
                model == null -> R.string.widget_habit_server_update
                model.locked -> R.string.widget_calendar_locked
                else -> R.string.widget_habit_none
            }
            val title = context.getString(R.string.widget_habits)
            val open = WidgetStore.open(context, "/habits", 185)
            for (id in ids) {
                val look = prefs.widgetLook(id)
                // Leave the ring and overflow reachable even at the minimum two-column width.
                val width = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
                val narrow = width in 1..179
                val showAdd = width !in 1..229 && model?.locked == false
                val v = RemoteViews(context.packageName, R.layout.widget_today)
                WidgetTheme.applyListContainer(v, look, R.id.widget_title, moreId = R.id.more, ring = true)
                WidgetRing.header(context, v, model?.updatedAt, done?.let { habits.size - it }, done)
                v.setTextViewText(R.id.widget_title, title)
                v.setTextViewText(R.id.message, context.getString(message))
                v.setOnClickPendingIntent(R.id.header, open)
                v.setOnClickPendingIntent(R.id.ring_box, open)
                v.setOnClickPendingIntent(R.id.message, open)
                v.setOnClickPendingIntent(R.id.more, WidgetMenuActivity.pending(context, id, title, "/habits"))
                v.setViewVisibility(R.id.header, if (narrow && done != null) View.GONE else View.VISIBLE)
                v.setViewVisibility(R.id.updated, if (width in 1..229) View.GONE else View.VISIBLE)
                v.setViewVisibility(R.id.add, if (showAdd) View.VISIBLE else View.GONE)
                v.setContentDescription(R.id.add, context.getString(R.string.widget_habit_new))
                v.setOnClickPendingIntent(R.id.add, WidgetStore.open(context, NEW_HABIT, 186))
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    // A detached launcher may miss the service's change notification. Reapply both
                    // the collection and its height when it reattaches to the same ListView.
                    val items = RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(1)
                    for ((i, habit) in habits.withIndex()) {
                        items.addItem(i.toLong(), habitRow(context, habit, model?.canCheck == true, look))
                    }
                    v.setRemoteAdapter(R.id.list, items.build())
                    v.setViewLayoutHeight(R.id.list, ViewGroup.LayoutParams.MATCH_PARENT.toFloat(), TypedValue.COMPLEX_UNIT_PX)
                } else {
                    val service = Intent(context, HabitsListService::class.java)
                        .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                        .setData(Uri.parse("opentodo-widget-habits:$id"))
                    @Suppress("DEPRECATION")
                    v.setRemoteAdapter(R.id.list, service)
                }
                v.setEmptyView(R.id.list, R.id.message)
                v.setPendingIntentTemplate(R.id.list, WidgetAction.template(context))
                manager.updateAppWidget(id, v)
            }
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                @Suppress("DEPRECATION")
                manager.notifyAppWidgetViewDataChanged(ids, R.id.list)
            }
        }
    }
}

/** Before Android 12 the launcher reads a collection through a service. */
class HabitsListService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory = HabitsListFactory(
        applicationContext, intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID),
    )
}

internal class HabitsListFactory(private val context: Context, private val widgetId: Int) : RemoteViewsService.RemoteViewsFactory {
    private var habits = emptyList<HabitModel.Habit>()
    private var canCheck = false
    private var look = WidgetLook.DEFAULT
    override fun onCreate() {}
    override fun onDestroy() {}

    override fun onDataSetChanged() {
        val prefs = Prefs(context)
        val model = HabitModel.parse(prefs.widget)
        habits = model?.listRows(prefs.habitPending).orEmpty()
        canCheck = model?.canCheck == true
        look = prefs.widgetLook(widgetId)
    }

    override fun getCount() = habits.size
    override fun getViewTypeCount() = 1
    override fun hasStableIds() = false
    override fun getLoadingView(): RemoteViews? = null
    override fun getItemId(position: Int) = position.toLong()
    override fun getViewAt(position: Int): RemoteViews = habits.getOrNull(position)?.let { habitRow(context, it, canCheck, look) }
        ?: RemoteViews(context.packageName, R.layout.widget_habit_list_row)
}

private fun habitRow(context: Context, habit: HabitModel.Habit, canCheck: Boolean, look: WidgetLook): RemoteViews {
    val title = habit.title.orEmpty()
    return RemoteViews(context.packageName, R.layout.widget_habit_list_row).apply {
        WidgetTheme.applyHabitRow(this, look)
        setTextViewText(R.id.title, title)
        setTextViewText(R.id.subtitle, HabitWidget.subtitle(context, habit))
        setOnClickFillInIntent(R.id.body, WidgetAction.fillOpenHabit(habit.id))
        // The check is cut out of the circle, so tinting it never paints over the tick.
        setImageViewResource(R.id.check, if (habit.checked) R.drawable.widget_habit_list_done else HabitWidget.checkDrawable(habit))
        setViewVisibility(R.id.check, if (canCheck) View.VISIBLE else View.INVISIBLE)
        if (canCheck) {
            setContentDescription(R.id.check, HabitWidget.checkLabel(context, habit, title))
            setOnClickFillInIntent(R.id.check, WidgetAction.fillToggleHabit(habit.id))
        }
    }
}
