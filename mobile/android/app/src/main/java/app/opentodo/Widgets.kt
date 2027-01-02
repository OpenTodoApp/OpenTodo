package app.opentodo

import android.app.Activity
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.format.DateFormat
import android.view.View
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import java.text.SimpleDateFormat
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Locale
import java.util.TimeZone

/** Stores the web app's publication and redraws the widgets; the widgets never request anything themselves. */
object WidgetStore {
    fun publish(context: Context, json: String) {
        if (json.length > 512 * 1024) return
        val model = WidgetModel.parse(json) ?: return
        val prefs = Prefs(context)
        val before = prefs.widget
        val now = System.currentTimeMillis()
        // A refresh in another WebView can finish after the tap's final publication.
        // Always honour a lock and allow the device clock to have moved back.
        if (!model.locked && before != null && model.updatedAt > 0) {
            val last = runCatching { org.json.JSONObject(before).optLong("updatedAt") }.getOrDefault(0)
            if (model.updatedAt < last && last <= now) return
        }
        prefs.widget = json
        // encrypted-reminder-titles D6: the account was just locked, so what is already shown with a title goes too.
        if (model.locked && before?.let(WidgetModel::parse)?.locked == false) {
            Notifier.withdraw(context, null)
            Focus.withdrawEnd(context)
        }
        // android-widget-list D2: a completion the publication confirms (the row is gone) is done.
        val pending = WidgetPending.parse(prefs.widgetPending)
        val pruned = WidgetPending.prune(pending, model, now)
        prefs.widgetPending = WidgetPending.toJson(pruned)
        // android-habit-widget D3: prune habit toggles confirmed by the publication.
        val habitModel = HabitModel.parse(json)
        val habitPending = HabitPending.parse(prefs.habitPending)
        val habitPruned = HabitPending.prune(habitPending, habitModel, now)
        prefs.habitPending = HabitPending.toJson(habitPruned)
        // The web app republishes on every local change; the same content within the minute shown changes no pixel.
        if (pruned == pending && habitPruned == habitPending && sameWithinAMinute(before, json)) return
        redraw(context)
    }

    /** Whether the account is locked, by the last publication. */
    fun locked(context: Context): Boolean = Prefs(context).widget?.let(WidgetModel::parse)?.locked == true

    /** Whether two publications differ only in an `updatedAt` less than a minute apart (android-upcoming-calendar-widgets). */
    fun sameWithinAMinute(before: String?, after: String): Boolean {
        val a = try { org.json.JSONObject(before ?: return false) } catch (e: Exception) { return false }
        val b = try { org.json.JSONObject(after) } catch (e: Exception) { return false }
        if (kotlin.math.abs(b.optLong("updatedAt") - a.optLong("updatedAt")) >= 60_000) return false
        a.remove("updatedAt")
        b.remove("updatedAt")
        return a.toString() == b.toString()
    }

    fun clear(context: Context) {
        val prefs = Prefs(context)
        prefs.widget = null
        prefs.widgetPending = null
        prefs.habitPending = null
        prefs.clearCalendarOffsets()
        prefs.clearWidgetProjects()
        prefs.clearWidgetThemes()
        prefs.clearWidgetQuickAdds()
        prefs.clearWidgetHabits()
        HiddenRun.clearHabits(context)
        redraw(context)
    }

    /**
     * Draws every widget again once a picker sheet has closed (#3304). Some home screens (Pixel
     * launcher on Android 17) put back the widget's earlier header when the sheet over them closes,
     * though the list kept the new data; a second draw after the sheet is gone settles it.
     */
    fun redrawAfterSheet(context: Context) {
        val app = context.applicationContext
        Handler(Looper.getMainLooper()).postDelayed({ redraw(app) }, SHEET_REDRAW_MS)
    }

    const val SHEET_REDRAW_MS = 400L

    fun redraw(context: Context) {
        val m = AppWidgetManager.getInstance(context)
        val ids = m.getAppWidgetIds(ComponentName(context, TodayWidget::class.java))
        if (ids.isNotEmpty()) TodayWidget.draw(context, m, ids)
        val done = m.getAppWidgetIds(ComponentName(context, CompletedWidget::class.java))
        if (done.isNotEmpty()) CompletedWidget.draw(context, m, done)
        val upcoming = m.getAppWidgetIds(ComponentName(context, UpcomingWidget::class.java))
        if (upcoming.isNotEmpty()) UpcomingWidget.draw(context, m, upcoming)
        val inbox = m.getAppWidgetIds(ComponentName(context, InboxWidget::class.java))
        if (inbox.isNotEmpty()) InboxWidget.draw(context, m, inbox)
        val project = m.getAppWidgetIds(ComponentName(context, ProjectWidget::class.java))
        if (project.isNotEmpty()) ProjectWidget.draw(context, m, project)
        val calendar = m.getAppWidgetIds(ComponentName(context, CalendarWidget::class.java))
        if (calendar.isNotEmpty()) CalendarWidget.draw(context, m, calendar)
        val quickAdd = m.getAppWidgetIds(ComponentName(context, QuickAddWidget::class.java))
        if (quickAdd.isNotEmpty()) QuickAddWidget.draw(context, m, quickAdd)
        val next = m.getAppWidgetIds(ComponentName(context, NextTaskWidget::class.java))
        if (next.isNotEmpty()) NextTaskWidget.draw(context, m, next)
        val habit = m.getAppWidgetIds(ComponentName(context, HabitWidget::class.java))
        if (habit.isNotEmpty()) HabitWidget.draw(context, m, habit, scheduleDay = false)
        // Day headings, the calendar's ring, habit check-in state and the rows' deadline countdowns move at the start of the
        // app's next day (D7, widget-rows-like-app D2, android-habit-widget D4).
        if (ids.isNotEmpty() || upcoming.isNotEmpty() || inbox.isNotEmpty() || project.isNotEmpty() || calendar.isNotEmpty() || next.isNotEmpty() || habit.isNotEmpty()) {
            CalendarWidget.scheduleNextDay(context)
        }
        // The next task changes as its time passes (android-next-task-widget D2).
        if (next.isNotEmpty()) NextTaskWidget.scheduleNextChange(context)
    }

    /**
     * Habit widget toggle (android-habit-widget D3): optimistically flips the displayed check-in
     * and queues the action for the web app in a background run. Never writes ops here.
     */
    fun toggleHabit(context: Context, habitId: String, allowUpgradeFromTiny: Boolean = false) {
        val prefs = Prefs(context)
        val model = HabitModel.parse(prefs.widget) ?: return
        val habit = model.habit(habitId) ?: return
        if (!model.canCheck || model.locked) return
        val now = System.currentTimeMillis()
        val today = model.logicalToday()
        val pending = HabitPending.parse(prefs.habitPending)
        val effective = HabitPending.apply(habit, today, pending, now)
        val date = effective.actionDate(today)
        val op = HabitPending.nextOp(effective, allowUpgradeFromTiny)
        val amount = if (habit.isAmount && op == HabitPending.OP_CHECK) {
            // Wait for the next published target before another increment. After rollover the first step is the target.
            if (effective.amount != habit.amount && effective.amount != 0.0) return
            if (effective.amount == 0.0) habit.step ?: return else habit.nextAmount ?: return
        } else null
        prefs.habitPending = HabitPending.toJson(HabitPending.record(pending, habitId, date, op, habit.isAmount, now, amount))
        val wire = HabitPending.wireEntry(habitId, date, op)
        val entry = if (amount != null) "$wire~$amount" else wire
        HiddenRun.enqueueHabit(context, entry)
        redraw(context)
    }

    /**
     * Tiny-habit check-in button on a single-Habit widget: logs the tiny version for the displayed day
     * (or unchecks an existing tiny check) and queues it for the web app.
     */
    fun toggleHabitTiny(context: Context, habitId: String) {
        val prefs = Prefs(context)
        val model = HabitModel.parse(prefs.widget) ?: return
        val habit = model.habit(habitId) ?: return
        if (!model.canCheck || model.locked || habit.isAmount) return
        val now = System.currentTimeMillis()
        val today = model.logicalToday()
        val pending = HabitPending.parse(prefs.habitPending)
        val effective = HabitPending.apply(habit, today, pending, now)
        val date = effective.actionDate(today)
        val op = HabitPending.nextTinyOp(effective)
        prefs.habitPending = HabitPending.toJson(HabitPending.record(pending, habitId, date, op, false, now))
        HiddenRun.enqueueHabit(context, HabitPending.wireEntry(habitId, date, op))
        redraw(context)
    }

    /**
     * The completion circle (android-widget-list D2): hide the row now, and let the web app
     * complete the task in a background run, as its own op. Never written here. [date] is the
     * day of an Upcoming row, null for a Today row (android-upcoming-calendar-widgets D3).
     */
    fun complete(context: Context, taskId: String, date: String? = null) {
        val prefs = Prefs(context)
        val model = WidgetModel.parse(prefs.widget) ?: return
        val row = model.row(taskId, date)
        // A projected date is read-only (upcoming-widget-options D2).
        if (!model.canComplete || row == null || row.projected) return
        prefs.widgetPending = WidgetPending.toJson(WidgetPending.add(WidgetPending.parse(prefs.widgetPending), WidgetPending.key(taskId, date), System.currentTimeMillis()))
        // `<id>@<due>` where the web app reads it, so a repeating task is advanced once (D6).
        prefs.queueWidgetCompletion(model.completion(row))
        redraw(context)
        HiddenRun.enqueueWidgetRun(context)
    }

    /**
     * The address one background run completes every queued task at (shared fixture
     * bridge/actions.json `completePaths`), and empties the queue so each is sent once;
     * null when nothing is queued (an earlier run of the chain took them).
     */
    fun takeCompletePath(context: Context): String? = Prefs(context).takeWidgetQueue().takeIf { it.isNotEmpty() }?.let { completePath(it) }

    fun completePath(taskIds: List<String>): String =
        "/?" + taskIds.joinToString("&") { entry ->
            // A queued Tomorrow (android-next-task-widget D3) is `tomorrow:<id>`, as on the iPhone.
            val tomorrow = entry.startsWith(TOMORROW_PREFIX)
            (if (tomorrow) "tomorrow=" else "complete=") + java.net.URLEncoder.encode(if (tomorrow) entry.removePrefix(TOMORROW_PREFIX) else entry, "UTF-8")
        }

    const val TOMORROW_PREFIX = "tomorrow:"

    /**
     * The Next task widget's Tomorrow (android-next-task-widget D3): hide the row now, as a tick does,
     * and queue the move for the web app beside the ticks, which moves the task as the app's own
     * Tomorrow does. Nothing when the web app cannot move it or does not list it in Today.
     */
    fun tomorrow(context: Context, taskId: String) {
        val prefs = Prefs(context)
        val model = WidgetModel.parse(prefs.widget) ?: return
        if (!model.canTomorrow || model.rows.none { it.id == taskId }) return
        prefs.widgetPending = WidgetPending.toJson(WidgetPending.add(WidgetPending.parse(prefs.widgetPending), taskId, System.currentTimeMillis()))
        prefs.queueWidgetCompletion(TOMORROW_PREFIX + taskId)
        redraw(context)
        HiddenRun.enqueueWidgetRun(context)
    }

    /** The completions hidden now. */
    fun pending(context: Context): Set<String> =
        WidgetPending.active(WidgetPending.parse(Prefs(context).widgetPending), System.currentTimeMillis())

    /** Quick add from a widget's +, opened on the widget's own list so its date or project is set (#3644). */
    fun addPath(list: String): String = ADD_LIST_PATH + java.net.URLEncoder.encode(list, "UTF-8")

    /** The route of the list a widget's + names (`/?add=&list=today` is `/today`), for the native sheet; null for any other address. */
    fun addRoute(path: String): String? {
        if (!path.startsWith(ADD_LIST_PATH)) return null
        // Any app can send this address: an escape that does not decode is refused, never thrown.
        val list = try { java.net.URLDecoder.decode(path.removePrefix(ADD_LIST_PATH), "UTF-8") } catch (e: IllegalArgumentException) { return null }
        return when {
            list == "today" || list == "upcoming" || list == "inbox" -> "/$list"
            list.startsWith("project:") && list.length > "project:".length -> WidgetAction.projectPath(list.removePrefix("project:"))
            else -> null
        }
    }

    private const val ADD_LIST_PATH = ReminderSchedule.QUICK_ADD_PATH + "&list="

    fun open(context: Context, path: String, code: Int): PendingIntent =
        PendingIntent.getActivity(context, code, openIntent(context, path), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    fun openIntent(context: Context, path: String): Intent =
        Intent(context, if (QuickAddPanelActivity.accepts(path)) QuickAddPanelActivity::class.java else MainActivity::class.java)
            .setAction(Intent.ACTION_VIEW).setData(Uri.parse("opentodo-open:" + Uri.encode(path)))
}

class TodayWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) prefs.setWidgetTheme(id, WidgetTheme.SYSTEM)
    }

    companion object {
        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = Prefs(context)
            val model = WidgetModel.parse(prefs.widget)
            val completed = CompletedModel.parse(prefs.widget)
            val pending = WidgetStore.pending(context)
            val message = when {
                model == null -> context.getString(R.string.widget_open_app)
                model.locked -> context.getString(R.string.widget_locked, model.count, model.overdue)
                else -> context.getString(R.string.widget_empty)
            }
            for (id in ids) {
                val v = RemoteViews(context.packageName, R.layout.widget_today)
                WidgetTheme.applyListContainer(v, prefs.widgetLook(id), R.id.widget_title, ring = true)
                v.setOnClickPendingIntent(R.id.header, WidgetStore.open(context, "/today", 100))
                v.setOnClickPendingIntent(R.id.add, WidgetStore.open(context, WidgetStore.addPath("today"), 200))
                v.setOnClickPendingIntent(R.id.more, WidgetMenuActivity.pending(context, id, context.getString(R.string.widget_today), "/today"))
                val open = model?.visibleCount(pending)
                val updated = model?.let { context.getString(R.string.widget_updated, DateFormat.getTimeFormat(context).format(it.updatedAt)) } ?: ""
                // widget-ring-dial D1: the ring needs today's done count; an older web app sends none.
                val done = if (model != null && completed != null) WidgetRing.done(completed.today, model, pending) else null
                if (open != null && done != null) {
                    v.setViewVisibility(R.id.ring_box, View.VISIBLE)
                    v.setImageViewBitmap(R.id.ring_track, WidgetRing.bitmap(context, 1f))
                    v.setImageViewBitmap(R.id.ring, WidgetRing.bitmap(context, WidgetRing.fraction(done, open)))
                    v.setTextViewText(R.id.ring_count, open.toString())
                    v.setTextViewText(R.id.count, "")
                    v.setTextViewText(R.id.updated, context.getString(R.string.widget_ring_done, done, done + open) + " · " + updated)
                    v.setContentDescription(R.id.ring_box, context.getString(R.string.widget_ring_done, done, done + open))
                } else {
                    v.setViewVisibility(R.id.ring_box, View.GONE)
                    v.setTextViewText(R.id.count, open?.toString() ?: "")
                    v.setTextViewText(R.id.updated, updated)
                }
                v.setTextViewText(R.id.message, message)
                // One adapter per widget: the data URI keeps the service intents apart.
                val service = Intent(context, TodayListService::class.java)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                    .setData(Uri.parse("opentodo-widget:$id"))
                @Suppress("DEPRECATION")
                v.setRemoteAdapter(R.id.list, service)
                v.setEmptyView(R.id.list, R.id.message)
                v.setPendingIntentTemplate(R.id.list, WidgetAction.template(context))
                manager.updateAppWidget(id, v)
            }
            @Suppress("DEPRECATION")
            manager.notifyAppWidgetViewDataChanged(ids, R.id.list)
        }

        /** The phone's own month-and-day pattern ("MMM d" in English, "d. MMM" in German). */
        fun monthDay(locale: Locale = Locale.getDefault()): String = DateFormat.getBestDateTimePattern(locale, "MMMd")

        /** "Oct 20" from the web app's `YYYY-MM-DD`, in [pattern]; the text itself when it is not a date. */
        fun shortDate(date: String, pattern: String, locale: Locale = Locale.getDefault()): String {
            val parse = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("UTC"); isLenient = false }
            val at = try { parse.parse(date) } catch (e: Exception) { null } ?: return date
            return SimpleDateFormat(pattern, locale).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(at)
        }

        /** Days from [today] to [deadline] (deadlines D2), negative once it has passed; null when it is not a date. */
        fun deadlineDays(deadline: String, today: LocalDate): Int? =
            try { ChronoUnit.DAYS.between(today, LocalDate.parse(deadline)).toInt() } catch (e: Exception) { null }

        /** Whether a deadline shows as late, as the app's row tones it: on or after its day, or the task planned after it. */
        fun deadlineLate(days: Int, deadline: String, due: String?): Boolean = days <= 0 || (due != null && due > deadline)

        /**
         * The countdown as the app's row writes it (lib/dates describeDeadline): [ahead] ("3d") before
         * the day, [today] on it, [over] ("2d over") after it; [ahead] and [over] take the number of days.
         */
        fun countdown(days: Int, today: String, ahead: String, over: String, locale: Locale = Locale.getDefault()): String = when {
            days > 0 -> String.format(locale, ahead, days)
            days == 0 -> today
            else -> String.format(locale, over, -days)
        }

        /** A row's accessible name (widget-rows-like-app D5): its parts in words, in the order drawn, the empty ones left out. */
        fun rowLabel(parts: List<String?>): String = parts.filterNot { it.isNullOrEmpty() }.joinToString(", ")

        /** The circle of a row's priority (widget-rows-like-app D3): coloured for P1 to P3, P1 and P2 filled, neutral for P4. */
        fun circle(priority: Int): Int = when (priority) {
            1 -> R.drawable.widget_circle_p1
            2 -> R.drawable.widget_circle_p2
            3 -> R.drawable.widget_circle_p3
            else -> R.drawable.widget_circle
        }

        /** The phone's own weekday, month and day pattern ("EEE, MMM d" in English). */
        fun weekdayMonthDay(locale: Locale = Locale.getDefault()): String = DateFormat.getBestDateTimePattern(locale, "EEEMMMd")

        /**
         * An Upcoming day heading (android-upcoming-calendar-widgets D3): [todayText] for [today]
         * itself (Start with Today, upcoming-widget-options D1), [tomorrow] for the day after,
         * else the date in [pattern]; the text itself when it is not a date.
         */
        fun dayHeading(date: String, today: LocalDate, tomorrow: String, pattern: String, locale: Locale = Locale.getDefault(), todayText: String? = null): String {
            val day = try { LocalDate.parse(date) } catch (e: Exception) { return date }
            return when {
                todayText != null && day == today -> todayText
                day == today.plusDays(1) -> tomorrow
                else -> shortDate(date, pattern, locale)
            }
        }
    }
}

/**
 * The Upcoming widget (android-upcoming-calendar-widgets D3): the Today widget's list with a
 * heading per day, the header opening Upcoming. Rows, circles and taps are the Today widget's.
 */
class UpcomingWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) prefs.setWidgetTheme(id, WidgetTheme.SYSTEM)
    }

    companion object {
        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = Prefs(context)
            val model = WidgetModel.parse(prefs.widget)
            val pending = WidgetStore.pending(context)
            val message = when {
                model == null -> context.getString(R.string.widget_open_app)
                model.locked -> context.getString(R.string.widget_upcoming_locked, model.upcoming?.count ?: 0)
                model.upcoming == null -> context.getString(R.string.widget_open_app)
                else -> context.getString(R.string.widget_upcoming_empty)
            }
            for (id in ids) {
                val v = RemoteViews(context.packageName, R.layout.widget_upcoming)
                WidgetTheme.applyListContainer(v, prefs.widgetLook(id), R.id.widget_title)
                v.setOnClickPendingIntent(R.id.header, WidgetStore.open(context, "/upcoming", 110))
                v.setOnClickPendingIntent(R.id.add, WidgetStore.open(context, WidgetStore.addPath("upcoming"), 200))
                v.setOnClickPendingIntent(R.id.more, WidgetMenuActivity.pending(context, id, context.getString(R.string.widget_upcoming), "/upcoming"))
                v.setTextViewText(R.id.count, model?.upcoming?.let { model.upcomingCount(pending).toString() } ?: "")
                v.setTextViewText(R.id.updated, model?.let { context.getString(R.string.widget_updated, DateFormat.getTimeFormat(context).format(it.updatedAt)) } ?: "")
                v.setTextViewText(R.id.message, message)
                val service = Intent(context, UpcomingListService::class.java)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                    .setData(Uri.parse("opentodo-widget-upcoming:$id"))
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

/** Fills the Upcoming widget's list from the stored publication; reads private storage only. */
class UpcomingListService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
        UpcomingListFactory(applicationContext, intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID))
}

/** The Upcoming list's lines from [WidgetModel.upcomingItems]. */
internal class UpcomingListFactory(
    private val context: Context,
    private val widgetId: Int = AppWidgetManager.INVALID_APPWIDGET_ID,
) : RemoteViewsService.RemoteViewsFactory {
    private var items: List<WidgetModel.Item> = emptyList()
    private var canComplete = false
    private var pattern = "EEE, MMM d"
    private var today: LocalDate = LocalDate.now()
    private var style = WidgetRows.Style(LocalDate.now(), false)

    override fun onCreate() {}
    override fun onDestroy() {}

    override fun onDataSetChanged() {
        val prefs = Prefs(context)
        val model = WidgetModel.parse(prefs.widget)
        items = model?.upcomingItems(WidgetStore.pending(context)) ?: emptyList()
        canComplete = model?.canComplete == true
        pattern = TodayWidget.weekdayMonthDay()
        today = model?.logicalToday() ?: LocalDate.now()
        style = WidgetRows.Style.of(model, prefs.widgetLook(widgetId))
    }

    override fun getCount(): Int = items.size
    override fun getViewTypeCount(): Int = 2
    override fun hasStableIds(): Boolean = true
    override fun getLoadingView(): RemoteViews? = null

    override fun getItemId(position: Int): Long = WidgetRows.itemId(items.getOrNull(position))

    override fun getViewAt(position: Int): RemoteViews = when (val item = items.getOrNull(position)) {
        // A projected date has no circle: it is read-only, and a tap opens its series (upcoming-widget-options D2).
        is WidgetModel.Item.Task -> WidgetRows.row(context, item.row, canComplete && !item.row.projected, null, item.row.date, style, "/upcoming")
        is WidgetModel.Item.Day -> WidgetRows.heading(context, TodayWidget.dayHeading(item.date, today, context.getString(R.string.widget_tomorrow), pattern, todayText = context.getString(R.string.widget_today)), null, style.theme)
        is WidgetModel.Item.More -> WidgetRows.heading(context, context.getString(R.string.widget_more, item.count), WidgetAction.fillOpenUpcoming(), style.theme)
        is WidgetModel.Item.Heading, null -> WidgetRows.heading(context, "", null, style.theme)
    }
}

/**
 * The Inbox widget (inbox-widget D1): the app's Inbox as a list like Today's, without headings,
 * the header opening the Inbox. Rows, circles and taps are the Today widget's.
 */
class InboxWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) prefs.setWidgetTheme(id, WidgetTheme.SYSTEM)
    }

    companion object {
        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = Prefs(context)
            val model = WidgetModel.parse(prefs.widget)
            val pending = WidgetStore.pending(context)
            val message = when {
                model == null -> context.getString(R.string.widget_open_app)
                model.locked -> context.getString(R.string.widget_inbox_locked, model.inbox?.count ?: 0)
                model.inbox == null -> context.getString(R.string.widget_open_app)
                else -> context.getString(R.string.widget_inbox_empty)
            }
            for (id in ids) {
                val v = RemoteViews(context.packageName, R.layout.widget_inbox)
                WidgetTheme.applyListContainer(v, prefs.widgetLook(id), R.id.widget_title)
                v.setOnClickPendingIntent(R.id.header, WidgetStore.open(context, "/inbox", 160))
                v.setOnClickPendingIntent(R.id.add, WidgetStore.open(context, WidgetStore.addPath("inbox"), 200))
                v.setOnClickPendingIntent(R.id.more, WidgetMenuActivity.pending(context, id, context.getString(R.string.widget_inbox), "/inbox"))
                v.setTextViewText(R.id.count, model?.inbox?.let { model.inboxCount(pending).toString() } ?: "")
                v.setTextViewText(R.id.updated, model?.let { context.getString(R.string.widget_updated, DateFormat.getTimeFormat(context).format(it.updatedAt)) } ?: "")
                v.setTextViewText(R.id.message, message)
                val service = Intent(context, InboxListService::class.java)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                    .setData(Uri.parse("opentodo-widget-inbox:$id"))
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

/** Fills the Inbox widget's list from the stored publication; reads private storage only. */
class InboxListService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
        InboxListFactory(applicationContext, intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID))
}

/** The Inbox list's lines from [WidgetModel.inboxItems]. */
internal class InboxListFactory(
    private val context: Context,
    private val widgetId: Int = AppWidgetManager.INVALID_APPWIDGET_ID,
) : RemoteViewsService.RemoteViewsFactory {
    private var items: List<WidgetModel.Item> = emptyList()
    private var canComplete = false

    override fun onCreate() {}
    override fun onDestroy() {}

    private var style = WidgetRows.Style(LocalDate.now(), false)

    override fun onDataSetChanged() {
        val prefs = Prefs(context)
        val model = WidgetModel.parse(prefs.widget)
        items = model?.inboxItems(WidgetStore.pending(context)) ?: emptyList()
        canComplete = model?.canComplete == true
        style = WidgetRows.Style.of(model, prefs.widgetLook(widgetId))
    }

    override fun getCount(): Int = items.size
    override fun getViewTypeCount(): Int = 2
    override fun hasStableIds(): Boolean = true
    override fun getLoadingView(): RemoteViews? = null

    override fun getItemId(position: Int): Long = WidgetRows.itemId(items.getOrNull(position))

    override fun getViewAt(position: Int): RemoteViews = when (val item = items.getOrNull(position)) {
        is WidgetModel.Item.Task -> WidgetRows.row(context, item.row, canComplete, null, null, style, "/inbox")
        is WidgetModel.Item.More -> WidgetRows.heading(context, context.getString(R.string.widget_more, item.count), WidgetAction.fillOpenInbox(), style.theme)
        is WidgetModel.Item.Heading, is WidgetModel.Item.Day, null -> WidgetRows.heading(context, "", null, style.theme)
    }
}

/**
 * The Project widget (android-project-widget): one project's tasks as a list like the Inbox's, the
 * project chosen per widget (D2). The project's name at the top opens the picker (D3) over the home
 * screen; rows, circles and taps are the Today widget's, "+ N more" opens the project in the app.
 */
class ProjectWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) {
            prefs.setWidgetProject(id, null)
            prefs.setWidgetTheme(id, WidgetTheme.SYSTEM)
        }
    }

    companion object {
        // A launcher can reconnect to an existing factory without notifying it about
        // changes made while the widget was off screen. A draw invalidates that copy.
        @Volatile internal var lastDraw = Any()
            private set

        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            lastDraw = Any()
            val prefs = Prefs(context)
            val model = WidgetModel.parse(prefs.widget)
            val pending = WidgetStore.pending(context)
            for (id in ids) {
                val project = model?.project(prefs.widgetProject(id), prefs.widgetWorkspaces(id))
                val count = project?.let { model.projectCount(it, pending) }
                val message = when {
                    model == null || model.projects == null -> context.getString(R.string.widget_open_app)
                    model.locked -> project?.let { context.getString(R.string.widget_project_locked, it.count) }
                        ?: context.getString(R.string.widget_project_unlock)
                    project == null -> context.getString(R.string.widget_project_choose)
                    // The launcher attaches the list adapter after drawing its empty view.
                    count != null && count > 0 -> ""
                    project.id == WidgetModel.TODAY -> context.getString(R.string.widget_empty)
                    project.id == WidgetModel.INBOX -> context.getString(R.string.widget_inbox_empty)
                    else -> context.getString(R.string.widget_project_empty)
                }
                val v = RemoteViews(context.packageName, R.layout.widget_project)
                WidgetTheme.applyListContainer(v, prefs.widgetLook(id), R.id.pick)
                val title = when (project?.id) {
                    WidgetModel.TODAY, WidgetModel.INBOX -> {
                        val label = context.getString(if (project.id == WidgetModel.TODAY) R.string.widget_today else R.string.widget_inbox)
                        listOfNotNull(label, project.name).joinToString(" · ")
                    }
                    else -> project?.name ?: context.getString(R.string.widget_project)
                }
                v.setTextViewText(R.id.pick, title)
                v.setContentDescription(R.id.pick, context.getString(R.string.widget_project_pick_label, title))
                v.setOnClickPendingIntent(R.id.pick, ProjectPickActivity.pending(context, id))
                v.setOnClickPendingIntent(R.id.add, WidgetStore.open(context, project?.takeUnless { it.id.startsWith(WidgetModel.VIEW_PREFIX) }?.let { WidgetStore.addPath("project:" + it.id) } ?: ReminderSchedule.QUICK_ADD_PATH, 200))
                val projectPath = project?.let { WidgetAction.projectPath(it.id) } ?: "/today"
                v.setOnClickPendingIntent(R.id.more, WidgetMenuActivity.pending(context, id, title, projectPath))
                v.setTextViewText(R.id.count, count?.toString() ?: "")
                v.setTextViewText(R.id.updated, model?.let { context.getString(R.string.widget_updated, DateFormat.getTimeFormat(context).format(it.updatedAt)) } ?: "")
                v.setTextViewText(R.id.message, message)
                val service = Intent(context, ProjectListService::class.java)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                    .setData(Uri.parse("opentodo-widget-project:$id"))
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

/** Fills a Project widget's list from the stored publication and that widget's project; reads private storage only. */
class ProjectListService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
        ProjectListFactory(applicationContext, intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID))
}

/** A Project widget's lines from [WidgetModel.projectItems]. */
internal class ProjectListFactory(private val context: Context, private val widgetId: Int) : RemoteViewsService.RemoteViewsFactory {
    private var lastDraw: Any? = null
    private var items: List<WidgetModel.Item> = emptyList()
    private var projectId: String? = null
    private var canComplete = false
    private var monthDay = "MMM d"
    private var style = WidgetRows.Style(LocalDate.now(), false)

    override fun onCreate() {}
    override fun onDestroy() {}

    override fun onDataSetChanged() {
        lastDraw = ProjectWidget.lastDraw
        val prefs = Prefs(context)
        val model = WidgetModel.parse(prefs.widget)
        val project = model?.project(prefs.widgetProject(widgetId), prefs.widgetWorkspaces(widgetId))
        projectId = project?.id
        items = project?.let { model.projectItems(it, WidgetStore.pending(context)) } ?: emptyList()
        canComplete = model?.canComplete == true
        monthDay = TodayWidget.monthDay()
        style = WidgetRows.Style.of(model, prefs.widgetLook(widgetId))
    }

    override fun getCount(): Int {
        if (lastDraw !== ProjectWidget.lastDraw) onDataSetChanged()
        return items.size
    }
    override fun getViewTypeCount(): Int = 2
    override fun hasStableIds(): Boolean = true
    override fun getLoadingView(): RemoteViews? = null

    override fun getItemId(position: Int): Long = WidgetRows.itemId(items.getOrNull(position))

    override fun getViewAt(position: Int): RemoteViews = when (val item = items.getOrNull(position)) {
        is WidgetModel.Item.Task -> {
            // Today shows only overdue dates. Keep the due date on the row for an occurrence tick.
            val date = item.row.due?.takeIf { projectId != WidgetModel.TODAY || item.row.overdue }
            WidgetRows.row(context, item.row, canComplete, date?.let { TodayWidget.shortDate(it, monthDay) }, null, style, projectId?.let { WidgetAction.projectPath(it) } ?: "/today")
        }
        is WidgetModel.Item.More -> WidgetRows.heading(context, context.getString(R.string.widget_more, item.count), projectId?.let { WidgetAction.fillOpenProject(it) }, style.theme)
        is WidgetModel.Item.Heading, is WidgetModel.Item.Day, null -> WidgetRows.heading(context, "", null, style.theme)
    }
}

/** A list line of the Today, Upcoming, Inbox and Project widgets: a heading, or a task with its circle (android-widget-list D1, D4). */
internal object WidgetRows {
    fun itemId(item: WidgetModel.Item?): Long = when (item) {
        is WidgetModel.Item.Task -> (item.row.id + "@" + item.row.date).hashCode().toLong() shl 2
        is WidgetModel.Item.Heading -> item.group.ordinal.toLong() * 4 + 1
        is WidgetModel.Item.Day -> (item.date.hashCode().toLong() shl 2) + 2
        is WidgetModel.Item.More -> 3L
        null -> -1L
    }

    fun heading(context: Context, text: String, fill: Intent?, theme: WidgetLook = WidgetLook.DEFAULT): RemoteViews =
        RemoteViews(context.packageName, R.layout.widget_today_heading).apply {
            setTextViewText(R.id.heading, text)
            WidgetTheme.applyHeading(this, theme)
            if (fill != null) setOnClickFillInIntent(R.id.heading, fill)
        }

    /** What every row of one list is drawn with: the app's logical today, whether deadlines read as dates, and widget theme. */
    data class Style(
        val today: LocalDate,
        val deadlineDates: Boolean,
        val monthDay: String = "MMM d",
        val longDate: String = "EEE, MMM d",
        val theme: WidgetLook = WidgetLook.DEFAULT,
    ) {
        companion object {
            fun of(model: WidgetModel?, theme: WidgetLook = WidgetLook.DEFAULT): Style =
                Style(model?.logicalToday() ?: LocalDate.now(), model?.deadlineDates == true, TodayWidget.monthDay(), TodayWidget.weekdayMonthDay(), theme)
        }
    }

    /**
     * A task row, as the app's compact row (widget-rows-like-app D1): the priority circle, the title,
     * then a muted line of the overdue [shownDate] (Today only), the time, the deadline (in the overdue
     * colour once late), the subtasks done of all and the project. A tap opens the task over [list],
     * the widget's own, where Back returns (task-back-returns D2); the circle completes it, [day] telling which Upcoming day it was ticked under. The row's accessible name
     * says every part in words (D5).
     */
    fun row(context: Context, row: WidgetModel.Row, canComplete: Boolean, shownDate: String?, day: String?, style: Style, list: String): RemoteViews = RemoteViews(context.packageName, R.layout.widget_today_row).apply {
        val title = row.title ?: context.getString(R.string.widget_untitled)
        setTextViewText(R.id.title, title)
        val days = row.deadline?.let { TodayWidget.deadlineDays(it, style.today) }
        val countdown = days?.let { TodayWidget.countdown(it, context.getString(R.string.widget_today), context.getString(R.string.widget_deadline_days), context.getString(R.string.widget_deadline_over)) }
        val late = days != null && TodayWidget.deadlineLate(days, row.deadline!!, row.due)
        val deadline = countdown?.let { if (style.deadlineDates) TodayWidget.shortDate(row.deadline!!, style.monthDay) else it }
        val subtasks = row.subtasks?.let { "${it.done}/${it.total}" }
        val shown = listOf(
            // The date slot is red. Ordinary dates share the muted time slot.
            R.id.date to shownDate?.takeIf { row.overdue },
            R.id.time to if (shownDate == null || row.overdue) row.time else listOfNotNull(shownDate, row.time).joinToString(" · "),
            R.id.deadline to deadline?.takeIf { !late },
            R.id.deadline_late to deadline?.takeIf { late },
            R.id.subtasks to subtasks,
            R.id.project to row.project,
        )
        for ((id, text) in shown) {
            setTextViewText(id, text ?: "")
            setViewVisibility(id, if (text == null) View.GONE else View.VISIBLE)
        }
        setViewVisibility(R.id.details, if (shown.all { it.second == null }) View.GONE else View.VISIBLE)
        setContentDescription(R.id.body, TodayWidget.rowLabel(listOf(
            title,
            row.priority.takeIf { it in 1..3 }?.let { context.getString(R.string.widget_priority, it) },
            // Said in words, not by the red date alone (D5).
            if (row.overdue) context.getString(R.string.widget_overdue) else null,
            shownDate,
            row.time,
            countdown?.let { context.getString(R.string.widget_deadline_label, TodayWidget.shortDate(row.deadline!!, style.longDate), it) },
            row.subtasks?.let { context.getString(R.string.widget_subtasks_label, it.done, it.total) },
            row.project,
        )))
        setOnClickFillInIntent(R.id.body, WidgetAction.fillOpen(row.id, list))
        setImageViewResource(R.id.check, TodayWidget.circle(row.priority))
        WidgetTheme.applyTaskRow(this, row.priority, style.theme)
        if (canComplete) {
            setViewVisibility(R.id.check, View.VISIBLE)
            setContentDescription(R.id.check, context.getString(R.string.widget_complete, title))
            setOnClickFillInIntent(R.id.check, WidgetAction.fillComplete(row.id, day))
        } else {
            // Without completing, the circle's room stays as a margin so titles keep their place.
            setViewVisibility(R.id.check, View.INVISIBLE)
        }
    }
}

/** Fills the Today widget's list from the stored publication (android-widget-list D1); reads private storage only. */
class TodayListService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
        TodayListFactory(applicationContext, intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID))
}

/** The list's lines from [WidgetModel.items]; its own class so the emulator test can draw it without a launcher. */
internal class TodayListFactory(
    private val context: Context,
    private val widgetId: Int = AppWidgetManager.INVALID_APPWIDGET_ID,
) : RemoteViewsService.RemoteViewsFactory {
    private var items: List<WidgetModel.Item> = emptyList()
    private var canComplete = false
    private var monthDay = "MMM d"
    private var style = WidgetRows.Style(LocalDate.now(), false)

    override fun onCreate() {}
    override fun onDestroy() {}

    override fun onDataSetChanged() {
        val prefs = Prefs(context)
        val model = WidgetModel.parse(prefs.widget)
        items = model?.items(WidgetStore.pending(context)) ?: emptyList()
        canComplete = model?.canComplete == true
        monthDay = TodayWidget.monthDay()
        style = WidgetRows.Style.of(model, prefs.widgetLook(widgetId))
    }

    override fun getCount(): Int = items.size
    override fun getViewTypeCount(): Int = 2
    override fun hasStableIds(): Boolean = true
    override fun getLoadingView(): RemoteViews? = null

    override fun getItemId(position: Int): Long = WidgetRows.itemId(items.getOrNull(position))

    override fun getViewAt(position: Int): RemoteViews = when (val item = items.getOrNull(position)) {
        is WidgetModel.Item.Task -> WidgetRows.row(context, item.row, canComplete, item.row.date?.let { TodayWidget.shortDate(it, monthDay) }, null, style, "/today")
        is WidgetModel.Item.Heading -> WidgetRows.heading(context, context.getString(if (item.group == WidgetModel.Group.EARLIER) R.string.widget_earlier else R.string.widget_today), null, style.theme)
        is WidgetModel.Item.More -> WidgetRows.heading(context, context.getString(R.string.widget_more, item.count), WidgetAction.fillOpenToday(), style.theme)
        is WidgetModel.Item.Day, null -> WidgetRows.heading(context, "", null, style.theme)
    }
}

/** What a row tap asks for (android-widget-list D2). Pure for tests. */
sealed interface WidgetAction {
    data class Open(val path: String) : WidgetAction
    /** [date]: the Upcoming day the row was ticked under, null in Today (android-upcoming-calendar-widgets D3). */
    data class Complete(val taskId: String, val date: String? = null) : WidgetAction
    /** The Next task widget's Tomorrow (android-next-task-widget D3). */
    data class Tomorrow(val taskId: String) : WidgetAction

    companion object {
        const val EXTRA_KIND = "kind"
        const val EXTRA_ID = "id"
        const val EXTRA_DATE = "date"
        const val EXTRA_LIST = "list"
        const val KIND_OPEN = "open"
        const val KIND_OPEN_UPCOMING = "upcoming"
        const val KIND_OPEN_INBOX = "inbox"
        const val KIND_OPEN_PROJECT = "project"
        const val KIND_COMPLETE = "complete"
        const val KIND_TOMORROW = "tomorrow"
        private val DATE = Regex("""\d{4}-\d\d-\d\d""")

        /** `open` opens the task over [list], or Today without one; `upcoming` and `inbox` open those lists, `project` the project [id]; `complete` needs a task; anything else is nothing. */
        fun route(kind: String?, id: String?, date: String? = null, list: String? = null): WidgetAction? = when (kind) {
            KIND_OPEN -> Open(if (id.isNullOrEmpty()) "/today" else ReminderSchedule.taskPath(id, WidgetMenu.safePath(list)))
            KIND_OPEN_UPCOMING -> Open("/upcoming")
            KIND_OPEN_INBOX -> Open("/inbox")
            KIND_OPEN_PROJECT -> if (id.isNullOrEmpty()) null else Open(projectPath(id))
            KIND_COMPLETE -> if (id.isNullOrEmpty()) null else Complete(id, date?.takeIf { DATE.matches(it) })
            KIND_TOMORROW -> if (id.isNullOrEmpty()) null else Tomorrow(id)
            else -> null
        }

        /**
         * The list's template: an activity intent, so a tap may start the app (a broadcast that
         * starts an activity is a background start, which Android 10 and later block). Mutable
         * so each row's fill-in adds its extras; the component is explicit and fixed.
         */
        fun template(context: Context): PendingIntent {
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
            return PendingIntent.getActivity(context, 400, Intent(context, WidgetActionActivity::class.java), flags)
        }

        fun fillOpen(taskId: String, list: String): Intent = Intent().putExtra(EXTRA_KIND, KIND_OPEN).putExtra(EXTRA_ID, taskId).putExtra(EXTRA_LIST, list)
        fun fillOpenToday(): Intent = Intent().putExtra(EXTRA_KIND, KIND_OPEN)
        fun fillOpenUpcoming(): Intent = Intent().putExtra(EXTRA_KIND, KIND_OPEN_UPCOMING)
        fun fillOpenInbox(): Intent = Intent().putExtra(EXTRA_KIND, KIND_OPEN_INBOX)
        fun fillOpenProject(projectId: String): Intent = Intent().putExtra(EXTRA_KIND, KIND_OPEN_PROJECT).putExtra(EXTRA_ID, projectId)

        /** The app's address of a project (android-project-widget D4), or of a saved view chosen in its place (widget-saved-view). */
        fun projectPath(projectId: String): String = when {
            projectId == WidgetModel.TODAY -> "/today"
            projectId == WidgetModel.INBOX -> "/inbox"
            projectId.startsWith(WidgetModel.VIEW_PREFIX) -> "/views/" + java.net.URLEncoder.encode(projectId.removePrefix(WidgetModel.VIEW_PREFIX), "UTF-8")
            else -> "/project/" + java.net.URLEncoder.encode(projectId, "UTF-8")
        }
        fun fillComplete(taskId: String, date: String? = null): Intent =
            Intent().putExtra(EXTRA_KIND, KIND_COMPLETE).putExtra(EXTRA_ID, taskId).apply { if (date != null) putExtra(EXTRA_DATE, date) }
    }
}

/**
 * The Today, Upcoming, Inbox and Project widgets' row taps, with no window of its own (Theme.NoDisplay): `open` forwards to the
 * app at the task, `complete` hides the row and queues the completion for the web app, and the
 * activity finishes before it would draw. Not exported; only the widget's template reaches it.
 */
class WidgetActionActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        when (val action = WidgetAction.route(intent?.getStringExtra(WidgetAction.EXTRA_KIND), intent?.getStringExtra(WidgetAction.EXTRA_ID), intent?.getStringExtra(WidgetAction.EXTRA_DATE), intent?.getStringExtra(WidgetAction.EXTRA_LIST))) {
            is WidgetAction.Open -> startActivity(WidgetStore.openIntent(this, action.path))
            is WidgetAction.Complete -> WidgetStore.complete(this, action.taskId, action.date)
            is WidgetAction.Tomorrow -> WidgetStore.tomorrow(this, action.taskId)
            null -> {}
        }
        finish()
    }
}

/**
 * Android widgets hold no text field: the button opens quick add (`/?add=`), optionally prefilled
 * with a per-widget preset (workspace, project, labels, priority, due date, text; android-quick-add-presets).
 */
class QuickAddWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, appWidgetId: Int, newOptions: Bundle) {
        draw(context, manager, intArrayOf(appWidgetId))
    }

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) prefs.setWidgetQuickAdd(id, null)
        for (id in ids) prefs.setWidgetTheme(id, WidgetTheme.SYSTEM)
    }

    companion object {
        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = Prefs(context)
            val model = WidgetModel.parse(prefs.widget)
            val defaultTitle = context.getString(R.string.widget_quick_add_label)
            val todayText = context.getString(R.string.widget_today)
            val tomorrowText = context.getString(R.string.widget_tomorrow)
            for (id in ids) {
                val preset = QuickAddPreset.parse(prefs.widgetQuickAdd(id))
                val options = manager.getAppWidgetOptions(id)
                val minW = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 110)
                val compact = minW in 1 until 100
                val v = RemoteViews(context.packageName, if (compact) R.layout.widget_quick_add_compact else R.layout.widget_quick_add)
                val title = preset?.displayTitle(model, defaultTitle) ?: defaultTitle
                val path = preset?.path() ?: ReminderSchedule.QUICK_ADD_PATH
                v.setTextViewText(R.id.quick_add_title, title)
                WidgetTheme.applyQuickAdd(v, R.id.quick_add, R.id.quick_add_icon, R.id.quick_add_title, if (compact) null else R.id.quick_add_summary, prefs.widgetLook(id))
                v.setContentDescription(R.id.quick_add, title)
                if (!compact) {
                    val summary = preset?.displaySummary(model, todayText, tomorrowText)
                    v.setTextViewText(R.id.quick_add_summary, summary ?: "")
                    v.setViewVisibility(R.id.quick_add_summary, if (summary == null) View.GONE else View.VISIBLE)
                }
                v.setOnClickPendingIntent(R.id.quick_add, WidgetStore.open(context, path, 2000 + id))
                manager.updateAppWidget(id, v)
            }
        }
    }
}
