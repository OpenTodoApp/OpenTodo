package app.opentodo

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * The Next task widget (android-next-task-widget): one task of Today in large type, the first with
 * a time still to come, else the first of the list, with Done and Tomorrow at its foot. It reads
 * well without a touch and never scrolls, so it also suits small screens seen at a glance. Built
 * from the stored publication only, as every widget; Done and Tomorrow go through the hidden run.
 */
class NextTaskWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
        draw(context, manager, intArrayOf(id))

    override fun onReceive(context: Context, intent: Intent) {
        // The shown task's time passed: the next one takes its place (D2); redraw re-arms the alarm.
        if (intent.action == ACTION_NEXT) {
            WidgetStore.redraw(context)
            return
        }
        super.onReceive(context, intent)
    }

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) {
            prefs.setWidgetTheme(id, WidgetTheme.SYSTEM)
            prefs.setWidgetOpacity(id, 100)
        }
    }

    /** What the widget shows (D1, D4): pure, for tests. */
    sealed interface Face {
        data class Task(val row: WidgetModel.Row, val canComplete: Boolean, val canTomorrow: Boolean) : Face
        /** Nothing left today, and the next day with tasks ("Fri · 3"), when the Upcoming publication has one. */
        data class Empty(val nextDay: Pair<String, Int>?) : Face
        data class Message(val text: Int) : Face
    }

    companion object {
        const val ACTION_NEXT = "app.opentodo.WIDGET_NEXT"

        fun face(model: WidgetModel?, pending: Set<String>, now: LocalDateTime): Face = when {
            model == null -> Face.Message(R.string.widget_open_app)
            model.locked -> Face.Message(R.string.widget_locked)
            else -> model.next(pending, now.hour * 60 + now.minute)
                ?.let { Face.Task(it, model.canComplete, model.canComplete && model.canTomorrow) }
                ?: Face.Empty(model.nextDay(pending, model.logicalToday(now)))
        }

        /** `#RRGGBB` as an RGB int, null for anything else. */
        fun colour(hex: String?): Int? =
            hex?.takeIf { it.length == 7 && it.startsWith("#") }?.substring(1)?.toIntOrNull(16)

        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = Prefs(context)
            val model = WidgetModel.parse(prefs.widget)
            val pending = WidgetStore.pending(context)
            val now = LocalDateTime.now()
            val face = face(model, pending, now)
            val large = context.resources.configuration.fontScale >= 1.3f
            for (id in ids) {
                val options = manager.getAppWidgetOptions(id)
                val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)
                val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)
                val v = RemoteViews(context.packageName, R.layout.widget_next)
                draw(context, v, id, face, model, width, height, large)
                manager.updateAppWidget(id, v)
            }
        }

        /**
         * One widget's views (D1): the title is always the largest text; a narrow cell keeps the
         * Tomorrow button as an arrow, a short one or large text drops the project line first.
         */
        internal fun draw(context: Context, v: RemoteViews, id: Int, face: Face, model: WidgetModel?, width: Int, height: Int, large: Boolean) {
            // A 2×2 cell (under 250 dp) keeps Tomorrow as an arrow; under 200 dp high three title lines would run under the buttons.
            val narrow = width in 1 until 250
            val short = height in 1 until 150
            val lowish = height in 1 until 200
            val row = (face as? Face.Task)?.row
            WidgetTheme.applyNextTask(v, Prefs(context).widgetLook(id), colour(row?.projectColor))
            v.setOnClickPendingIntent(R.id.next_body, WidgetStore.open(context, row?.let { ReminderSchedule.taskPath(it.id, "/today") } ?: "/today", 5000 + id * 3))
            v.setFloat(R.id.next_title, "setTextSize", if (width >= 250) 24f else 20f)
            when (face) {
                is Face.Task -> {
                    val title = face.row.title ?: context.getString(R.string.widget_untitled)
                    val label = when {
                        face.row.overdue -> context.getString(R.string.widget_overdue)
                        face.row.time != null -> face.row.time
                        else -> context.getString(R.string.widget_next_label)
                    }
                    v.setTextViewText(R.id.next_label, label)
                    v.setTextViewText(R.id.next_title, title)
                    v.setInt(R.id.next_title, "setMaxLines", if (lowish || large) 2 else 3)
                    val project = face.row.project?.takeIf { !short && !large }
                    v.setTextViewText(R.id.next_detail, project ?: "")
                    v.setViewVisibility(R.id.next_details, if (project == null) View.GONE else View.VISIBLE)
                    v.setViewVisibility(R.id.next_dot, if (colour(face.row.projectColor) == null) View.GONE else View.VISIBLE)
                    v.setContentDescription(R.id.next_body, TodayWidget.rowLabel(listOf(label, title, face.row.project)))
                    v.setViewVisibility(R.id.next_buttons, if (face.canComplete) View.VISIBLE else View.GONE)
                    v.setTextViewText(R.id.next_done, "✓ " + context.getString(R.string.widget_next_done))
                    v.setContentDescription(R.id.next_done, context.getString(R.string.widget_complete, title))
                    v.setOnClickPendingIntent(R.id.next_done, action(context, WidgetAction.KIND_COMPLETE, face.row.id, 5001 + id * 3))
                    v.setViewVisibility(R.id.next_tomorrow, if (face.canTomorrow) View.VISIBLE else View.GONE)
                    v.setTextViewText(R.id.next_tomorrow, if (narrow) "→" else "→ " + context.getString(R.string.widget_tomorrow))
                    v.setContentDescription(R.id.next_tomorrow, context.getString(R.string.widget_next_tomorrow_label, title))
                    v.setOnClickPendingIntent(R.id.next_tomorrow, action(context, WidgetAction.KIND_TOMORROW, face.row.id, 5002 + id * 3))
                }
                is Face.Empty -> {
                    v.setTextViewText(R.id.next_label, context.getString(R.string.widget_today))
                    v.setTextViewText(R.id.next_title, context.getString(R.string.widget_next_empty))
                    val today = model?.logicalToday() ?: LocalDate.now()
                    val next = face.nextDay?.let { (date, count) ->
                        context.getString(R.string.widget_next_day, TodayWidget.dayHeading(date, today, context.getString(R.string.widget_tomorrow), TodayWidget.weekdayMonthDay()), count)
                    }
                    v.setTextViewText(R.id.next_detail, next ?: "")
                    v.setViewVisibility(R.id.next_details, if (next == null) View.GONE else View.VISIBLE)
                    v.setViewVisibility(R.id.next_dot, View.GONE)
                    v.setViewVisibility(R.id.next_buttons, View.GONE)
                    v.setContentDescription(R.id.next_body, TodayWidget.rowLabel(listOf(context.getString(R.string.widget_next_empty), next)))
                }
                is Face.Message -> {
                    v.setTextViewText(R.id.next_label, "")
                    v.setTextViewText(R.id.next_title, if (face.text == R.string.widget_locked) context.getString(face.text, model?.count ?: 0, model?.overdue ?: 0) else context.getString(face.text))
                    v.setFloat(R.id.next_title, "setTextSize", 16f)
                    v.setViewVisibility(R.id.next_details, View.GONE)
                    v.setViewVisibility(R.id.next_buttons, View.GONE)
                }
            }
        }

        /** Done or Tomorrow: the row-tap activity, which draws nothing (an activity, so no background start is blocked). */
        private fun action(context: Context, kind: String, taskId: String, code: Int): PendingIntent =
            PendingIntent.getActivity(
                context, code,
                Intent(context, WidgetActionActivity::class.java).putExtra(WidgetAction.EXTRA_KIND, kind).putExtra(WidgetAction.EXTRA_ID, taskId),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

        /** When the shown task's time has passed, as minutes after midnight; null when it has none still ahead. */
        fun changeAt(face: Face, nowMinutes: Int): Int? {
            val time = WidgetModel.minutes((face as? Face.Task)?.row?.takeIf { !it.overdue }?.time) ?: return null
            return if (time >= nowMinutes) time + 1 else null
        }

        /** One inexact wake-up just after the shown task's time (D2), so the next one takes its place. */
        fun scheduleNextChange(context: Context, now: LocalDateTime = LocalDateTime.now()) {
            val face = face(WidgetModel.parse(Prefs(context).widget), WidgetStore.pending(context), now)
            val at = changeAt(face, now.hour * 60 + now.minute) ?: return
            val millis = now.toLocalDate().atStartOfDay().plusMinutes(at.toLong()).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
            val pi = PendingIntent.getBroadcast(context, 160, Intent(context, NextTaskWidget::class.java).setAction(ACTION_NEXT), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            (context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager)?.set(AlarmManager.RTC, millis, pi)
        }
    }
}
