package app.opentodo

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.format.DateFormat
import android.view.View
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import java.net.URLEncoder
import java.time.LocalDate
import kotlin.math.roundToInt

/**
 * The resizable Habit tracker widget (android-habit-widget): tracks one chosen habit per
 * widget instance, adapting cleanly from a 1×1 one-tap check tile to a wide card with a
 * 7-day dot strip and a 2×2+ card with a 4-week (28-day) mini heatmap grid.
 * Tapping the check button (or whole 1×1 tile) optimistically flips today's state and syncs
 * through [HiddenRun]; tapping the title/card on larger sizes opens the habit in the app.
 */
class HabitWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, appWidgetId: Int, newOptions: Bundle) {
        draw(context, manager, intArrayOf(appWidgetId))
    }

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) {
            prefs.setWidgetHabit(id, null)
            prefs.setWidgetHabitTiny(id, false)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_TOGGLE) {
            val habitId = intent.getStringExtra(EXTRA_HABIT_ID)
            val allowUpgrade = intent.getBooleanExtra(EXTRA_ALLOW_UPGRADE, false)
            if (!habitId.isNullOrEmpty()) WidgetStore.toggleHabit(context, habitId, allowUpgrade)
            return
        }
        if (intent.action == ACTION_TOGGLE_TINY) {
            val habitId = intent.getStringExtra(EXTRA_HABIT_ID)
            if (!habitId.isNullOrEmpty()) WidgetStore.toggleHabitTiny(context, habitId)
            return
        }
        super.onReceive(context, intent)
    }

    enum class SizeMode { COMPACT, WIDE, LARGE }

    companion object {
        const val ACTION_TOGGLE = "app.opentodo.HABIT_TOGGLE"
        const val ACTION_TOGGLE_TINY = "app.opentodo.HABIT_TOGGLE_TINY"
        const val EXTRA_HABIT_ID = "habitId"
        const val EXTRA_ALLOW_UPGRADE = "allowUpgrade"
        private val DOT_IDS = intArrayOf(R.id.dot0, R.id.dot1, R.id.dot2, R.id.dot3, R.id.dot4, R.id.dot5, R.id.dot6)

        fun habitPath(habitId: String): String = "/habits/" + URLEncoder.encode(habitId, "UTF-8")

        /** Picks the adaptive layout mode from Android widget dp dimensions (android-habit-widget D4). */
        fun sizeMode(minWidthDp: Int, minHeightDp: Int): SizeMode = when {
            minHeightDp >= 150 && minWidthDp >= 150 -> SizeMode.LARGE
            minWidthDp >= 180 -> SizeMode.WIDE
            minWidthDp >= 100 && minHeightDp < 110 -> SizeMode.WIDE
            else -> SizeMode.COMPACT
        }

        /** Shows the 7-day dot strip only when the wide card has room for dots alongside title and check button. */
        fun showWideStrip(minWidthDp: Int, minHeightDp: Int): Boolean =
            minWidthDp >= 180 && minHeightDp >= 72

        fun checkDrawable(habit: HabitModel.Habit?, separateTinyButton: Boolean = false): Int = when {
            habit == null -> R.drawable.widget_habit_unchecked
            separateTinyButton && habit.isTiny -> R.drawable.widget_habit_unchecked
            habit.checked -> R.drawable.widget_habit_checked
            habit.isAmount && (habit.amount ?: 0.0) > 0.0 -> R.drawable.widget_habit_partial
            else -> R.drawable.widget_habit_unchecked
        }

        fun tinyDrawable(habit: HabitModel.Habit?): Int =
            if (habit != null && habit.isTiny) R.drawable.widget_habit_tiny_checked else R.drawable.widget_habit_tiny_unchecked

        fun cellDrawable(state: String, isToday: Boolean): Int = when (state) {
            "done", "tiny" -> R.drawable.widget_habit_cell_done
            "partial", "skipped" -> R.drawable.widget_habit_cell_partial
            else -> if (isToday) R.drawable.widget_habit_cell_today else R.drawable.widget_habit_cell_empty
        }

        /** Formats a concise streak and progress line, always showing the streak day count. */
        fun subtitle(context: Context, habit: HabitModel.Habit, compact: Boolean = false): String {
            val streak = context.getString(R.string.widget_habit_streak, habit.streak)
            if (compact) {
                return if (habit.isAmount) {
                    "${formatNumber(habit.amount ?: 0.0)}/${formatNumber(habit.goal ?: 0.0)} · ${habit.streak}d"
                } else {
                    streak
                }
            }
            if (habit.isAmount) {
                val cur = formatNumber(habit.amount ?: 0.0)
                val goal = formatNumber(habit.goal ?: 0.0)
                val unit = habit.unit
                val amt = if (!unit.isNullOrEmpty()) "$cur/$goal $unit" else "$cur/$goal"
                return "$amt · $streak"
            }
            if (habit.target != null && habit.kept != null) {
                return "${habit.kept}/${habit.target} · $streak"
            }
            return if (habit.checked) "$streak · " + context.getString(R.string.widget_habit_done_today)
            else streak
        }

        internal fun formatNumber(v: Double): String {
            val rounded = v.roundToInt()
            return if (kotlin.math.abs(v - rounded) < 0.001) rounded.toString() else String.format(java.util.Locale.getDefault(), "%.1f", v)
        }

        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = Prefs(context)
            val rawWidget = prefs.widget
            val model = HabitModel.parse(rawWidget)
            val pending = HabitPending.parse(prefs.habitPending)
            val now = System.currentTimeMillis()
            val today = model?.logicalToday() ?: WidgetModel.parse(rawWidget)?.logicalToday() ?: LocalDate.now()
            val todayIso = today.toString()

            for (id in ids) {
                val options = manager.getAppWidgetOptions(id)
                val rawW = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)
                val rawH = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)
                val minW = if (rawW > 0) rawW else 180
                val minH = if (rawH > 0) rawH else 60
                val mode = sizeMode(minW, minH)

                val chosenId = prefs.widgetHabit(id)
                val rawHabit = model?.habit(chosenId)
                val habit = rawHabit?.let { if (model.locked) it else HabitPending.apply(it, today, pending, now) }

                val layout = when (mode) {
                    SizeMode.COMPACT -> R.layout.widget_habit_compact
                    SizeMode.WIDE -> R.layout.widget_habit_wide
                    SizeMode.LARGE -> R.layout.widget_habit_large
                }
                val v = RemoteViews(context.packageName, layout)

                val title = when {
                    habit?.title != null -> habit.title
                    else -> context.getString(R.string.widget_habit)
                }
                val sub = when {
                    model == null -> context.getString(R.string.widget_open_app)
                    model.locked -> if (habit != null) context.getString(R.string.widget_habit_locked, habit.streak) else context.getString(R.string.widget_habit_unlock)
                    habit == null -> context.getString(R.string.widget_habit_choose)
                    else -> subtitle(context, habit, compact = mode == SizeMode.COMPACT || minW < 180)
                }

                val unlocked = model != null && !model.locked
                val showTiny = prefs.widgetHabitTiny(id) && habit != null && unlocked && !habit.isAmount
                val canToggle = habit != null && unlocked && model.canCheck
                val openTarget = when {
                    habit != null && unlocked -> WidgetStore.open(context, habitPath(habit.id), 3000 + id)
                    model == null -> WidgetStore.open(context, "/habits", 3000 + id)
                    else -> HabitPickActivity.pending(context, id)
                }
                val toggleTarget = if (canToggle) togglePending(context, id, habit.id, allowUpgrade = showTiny) else openTarget

                v.setTextViewText(R.id.habit_title, title)
                v.setTextViewText(R.id.habit_subtitle, sub)
                v.setViewVisibility(R.id.habit_subtitle, View.VISIBLE)
                v.setImageViewResource(R.id.habit_check, checkDrawable(if (model?.locked == true) null else habit, separateTinyButton = showTiny))

                v.setOnClickPendingIntent(R.id.habit_body, openTarget)
                v.setOnClickPendingIntent(R.id.habit_check, toggleTarget)
                v.setContentDescription(R.id.habit_check, checkLabel(context, habit, title, separateTinyButton = showTiny))
                v.setViewVisibility(R.id.habit_check, if (habit != null && unlocked) View.VISIBLE else View.GONE)

                if (showTiny && habit != null) {
                    val tinyTarget = if (canToggle) toggleTinyPending(context, id, habit.id) else openTarget
                    v.setImageViewResource(R.id.habit_tiny, tinyDrawable(habit))
                    v.setOnClickPendingIntent(R.id.habit_tiny, tinyTarget)
                    v.setContentDescription(
                        R.id.habit_tiny,
                        if (habit.isTiny) context.getString(R.string.widget_habit_uncheck, title)
                        else context.getString(R.string.widget_habit_tiny_check, title),
                    )
                    v.setViewVisibility(R.id.habit_tiny, View.VISIBLE)
                    if (mode == SizeMode.LARGE) v.setViewVisibility(R.id.habit_tiny_row, View.VISIBLE)
                } else {
                    v.setViewVisibility(R.id.habit_tiny, View.GONE)
                    if (mode == SizeMode.LARGE) v.setViewVisibility(R.id.habit_tiny_row, View.GONE)
                }

                if (mode == SizeMode.WIDE) {
                    val last7 = if (habit != null && unlocked) habit.days.takeLast(7) else emptyList()
                    val showStrip = last7.size == 7 && showWideStrip(minW, minH)
                    v.setViewVisibility(R.id.habit_strip, if (showStrip) View.VISIBLE else View.GONE)
                    if (showStrip) {
                        for (i in 0 until 7) {
                            val d = last7[i]
                            v.setImageViewResource(DOT_IDS[i], cellDrawable(d.state, d.day == todayIso))
                        }
                    }
                } else if (mode == SizeMode.LARGE) {
                    val days = if (habit != null && unlocked) habit.days.takeLast(HabitModel.MAX_DAYS) else emptyList()
                    val showGrid = days.isNotEmpty()
                    v.setViewVisibility(R.id.habit_grid, if (showGrid) View.VISIBLE else View.GONE)
                    v.setViewVisibility(R.id.habit_message, if (showGrid) View.GONE else View.VISIBLE)
                    if (!showGrid) v.setTextViewText(R.id.habit_message, sub)
                    v.removeAllViews(R.id.habit_grid)
                    if (showGrid) {
                        val padded = if (days.size < HabitModel.MAX_DAYS) {
                            List(HabitModel.MAX_DAYS - days.size) { HabitModel.Day("", "blank") } + days
                        } else days
                        for (w in 0 until 4) {
                            val row = RemoteViews(context.packageName, R.layout.widget_habit_row)
                            for (d in 0 until 7) {
                                val day = padded[w * 7 + d]
                                val cell = RemoteViews(context.packageName, R.layout.widget_habit_cell)
                                cell.setImageViewResource(R.id.cell_dot, cellDrawable(day.state, day.day == todayIso))
                                row.addView(R.id.habit_week, cell)
                            }
                            v.addView(R.id.habit_grid, row)
                        }
                        v.setOnClickPendingIntent(R.id.habit_grid, openTarget)
                    }
                }

                manager.updateAppWidget(id, v)
            }
        }

        private fun checkLabel(context: Context, habit: HabitModel.Habit?, title: String, separateTinyButton: Boolean = false): String = when {
            habit == null -> context.getString(R.string.widget_habit_pick)
            habit.checked && !(separateTinyButton && habit.isTiny) -> context.getString(R.string.widget_habit_uncheck, title)
            else -> context.getString(R.string.widget_habit_check, title)
        }

        private fun togglePending(context: Context, widgetId: Int, habitId: String, allowUpgrade: Boolean = false): PendingIntent {
            val intent = Intent(context, HabitWidget::class.java)
                .setAction(ACTION_TOGGLE)
                .putExtra(EXTRA_HABIT_ID, habitId)
                .putExtra(EXTRA_ALLOW_UPGRADE, allowUpgrade)
                .setData(Uri.parse("opentodo-habit-toggle:$widgetId/$habitId"))
            return PendingIntent.getBroadcast(context, 4000 + widgetId, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

        private fun toggleTinyPending(context: Context, widgetId: Int, habitId: String): PendingIntent {
            val intent = Intent(context, HabitWidget::class.java)
                .setAction(ACTION_TOGGLE_TINY)
                .putExtra(EXTRA_HABIT_ID, habitId)
                .setData(Uri.parse("opentodo-habit-toggle-tiny:$widgetId/$habitId"))
            return PendingIntent.getBroadcast(context, 4500 + widgetId, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
    }
}

/**
 * Scrollable Habits list widget (android-habit-widget): shows every active habit with its
 * check-in circle and streak count, reusing TodayWidget's RemoteViewsService list architecture.
 */
class HabitsListWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    companion object {
        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = Prefs(context)
            val rawWidget = prefs.widget
            val model = HabitModel.parse(rawWidget)
            val pending = HabitPending.parse(prefs.habitPending)
            val now = System.currentTimeMillis()
            val today = model?.logicalToday() ?: WidgetModel.parse(rawWidget)?.logicalToday() ?: LocalDate.now()
            val effective = if (model != null && !model.locked) {
                model.habits.map { HabitPending.apply(it, today, pending, now) }
            } else emptyList()
            val countText = when {
                model == null -> ""
                model.locked -> model.habits.size.toString()
                else -> "${effective.count { it.checked }}/${effective.size}"
            }
            val message = when {
                model == null -> context.getString(R.string.widget_open_app)
                model.locked -> context.getString(R.string.widget_habits_locked, model.habits.size)
                else -> context.getString(R.string.widget_habit_none)
            }
            for (id in ids) {
                val v = RemoteViews(context.packageName, R.layout.widget_habits_list)
                v.setOnClickPendingIntent(R.id.header, WidgetStore.open(context, "/habits", 185))
                v.setTextViewText(R.id.count, countText)
                v.setTextViewText(R.id.updated, model?.let { context.getString(R.string.widget_updated, DateFormat.getTimeFormat(context).format(it.updatedAt)) } ?: "")
                v.setTextViewText(R.id.message, message)
                val service = Intent(context, HabitsListService::class.java)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                    .setData(Uri.parse("opentodo-widget-habits:$id"))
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

/** Fills [HabitsListWidget]'s scrollable list from the stored publication. */
class HabitsListService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory = HabitsListFactory(applicationContext)
}

internal class HabitsListFactory(private val context: Context) : RemoteViewsService.RemoteViewsFactory {
    private var habits: List<HabitModel.Habit> = emptyList()
    private var canCheck = false

    override fun onCreate() {}
    override fun onDestroy() {}

    override fun onDataSetChanged() {
        val prefs = Prefs(context)
        val model = HabitModel.parse(prefs.widget)
        if (model == null || model.locked) {
            habits = emptyList()
            canCheck = false
            return
        }
        val pending = HabitPending.parse(prefs.habitPending)
        val now = System.currentTimeMillis()
        val today = model.logicalToday()
        habits = model.habits.map { HabitPending.apply(it, today, pending, now) }
        canCheck = model.canCheck
    }

    override fun getCount(): Int = habits.size
    override fun getViewTypeCount(): Int = 1
    override fun hasStableIds(): Boolean = true
    override fun getLoadingView(): RemoteViews? = null

    override fun getItemId(position: Int): Long = habits.getOrNull(position)?.id?.hashCode()?.toLong() ?: -1L

    override fun getViewAt(position: Int): RemoteViews {
        val habit = habits.getOrNull(position) ?: return RemoteViews(context.packageName, R.layout.widget_habit_list_row)
        val title = habit.title ?: context.getString(R.string.widget_habit)
        return RemoteViews(context.packageName, R.layout.widget_habit_list_row).apply {
            setTextViewText(R.id.title, title)
            setTextViewText(R.id.subtitle, HabitWidget.subtitle(context, habit, compact = false))
            setOnClickFillInIntent(R.id.body, WidgetAction.fillOpenHabit(habit.id))
            setImageViewResource(R.id.check, HabitWidget.checkDrawable(habit))
            if (canCheck) {
                setViewVisibility(R.id.check, View.VISIBLE)
                val desc = if (habit.checked) context.getString(R.string.widget_habit_uncheck, title)
                else context.getString(R.string.widget_habit_check, title)
                setContentDescription(R.id.check, desc)
                setOnClickFillInIntent(R.id.check, WidgetAction.fillToggleHabit(habit.id))
            } else {
                setViewVisibility(R.id.check, View.INVISIBLE)
            }
        }
    }
}
