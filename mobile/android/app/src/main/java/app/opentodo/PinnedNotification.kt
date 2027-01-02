package app.opentodo

import android.app.KeyguardManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.util.UUID

/** An opt-in notification over the widget publication. No service or background polling. */
internal object PinnedNotification {
    const val CHANNEL = "pinned-view"
    const val ID = 7310

    fun allowed(context: Context): Boolean = Scheduler.notificationsAllowed(context) &&
        context.getSystemService(NotificationManager::class.java).getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE

    fun selected(context: Context): String? = Prefs(context).pinnedList?.substringAfter(':')

    fun clear(context: Context) {
        Prefs(context).pinnedList = null
        cancel(context)
    }

    private fun cancel(context: Context) = NotificationManagerCompat.from(context).cancel(CHANNEL, ID)

    /** Recheck after the system permission dialog. A removed list must not select a different one. */
    fun pin(context: Context, key: String): Boolean {
        val prefs = Prefs(context)
        val model = WidgetModel.parse(prefs.widget) ?: return false
        if (!allowed(context) || key !in PinnedList.choices(model)) return false
        prefs.pinnedList = "${UUID.randomUUID()}:$key"
        restore(context)
        return true
    }

    fun restore(context: Context) {
        val prefs = Prefs(context)
        val selection = prefs.pinnedList ?: return
        val key = selection.substringAfter(':')
        val model = WidgetModel.parse(prefs.widget)
        val list = model?.let { PinnedList.resolve(key, it, WidgetStore.pending(context)) }
        if (list == null || !allowed(context)) {
            // Keep the choice across a lock, but a delayed tap must not become valid again on unlock.
            prefs.pinnedList = "${UUID.randomUUID()}:$key"
            return cancel(context)
        }
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, context.getString(R.string.pinned_list), NotificationManager.IMPORTANCE_LOW).apply {
            setShowBadge(false)
            setSound(null, null)
            enableVibration(false)
        })

        val title = title(context, list.key, list.name)
        val preview = list.rows.firstOrNull()?.let { it.title ?: context.getString(R.string.widget_untitled) }
            ?: context.getString(if (list.count > 0) R.string.widget_more else R.string.pinned_empty, list.count)
        val open = WidgetStore.open(context, list.path, ID + 1)
        val add = WidgetStore.open(context, list.addPath, ID + 2)
        val configure = PendingIntent.getActivity(context, ID, PinnedNotificationActivity.intent(context), PendingIntent.FLAG_IMMUTABLE)
        fun header(layout: Int) = RemoteViews(context.packageName, layout).apply {
            setTextViewText(R.id.pinned_title, title)
            setTextViewText(R.id.pinned_count, list.count.toString())
            setOnClickPendingIntent(R.id.pinned_add, add)
        }
        val compact = header(R.layout.notification_pinned_compact).apply {
            setTextViewText(R.id.pinned_preview, preview)
        }
        val expanded = header(R.layout.notification_pinned_expanded).apply {
            setOnClickPendingIntent(R.id.pinned_header, open)
            setOnClickPendingIntent(R.id.pinned_configure, configure)
            removeAllViews(R.id.pinned_rows)
            val pattern = TodayWidget.monthDay()
            for (row in list.rows) addView(R.id.pinned_rows, task(context, selection, model, list, row, pattern))
            setViewVisibility(R.id.pinned_message, if (list.rows.isEmpty()) View.VISIBLE else View.GONE)
            setTextViewText(R.id.pinned_message, if (list.rows.isEmpty()) preview else "")
            val more = list.count - list.rows.count { !it.projected }
            val showMore = more > 0 && list.rows.isNotEmpty()
            setViewVisibility(R.id.pinned_more, if (showMore) View.VISIBLE else View.GONE)
            setTextViewText(R.id.pinned_more, if (showMore) context.getString(R.string.widget_more, more) else "")
            setOnClickPendingIntent(R.id.pinned_more, open)
        }
        val notification = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(preview)
            .setStyle(NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(compact)
            .setCustomBigContentView(expanded)
            .setContentIntent(open)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(Focus.publicVersion(context, CHANNEL, context.getString(R.string.pinned_list)))
            .setOngoing(true)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .build()
        try {
            NotificationManagerCompat.from(context).notify(CHANNEL, ID, notification)
        } catch (_: SecurityException) { /* Permission changed while building the notification. */ }
    }

    fun title(context: Context, key: String, name: String?): String = name ?: context.getString(when (key) {
        PinnedList.TODAY -> R.string.widget_today
        PinnedList.UPCOMING -> R.string.widget_upcoming
        PinnedList.INBOX -> R.string.widget_inbox
        else -> R.string.pinned_list
    })

    private fun task(
        context: Context, selection: String, model: WidgetModel, list: PinnedList, row: WidgetModel.Row, pattern: String,
    ) = RemoteViews(context.packageName, R.layout.notification_pinned_row).apply {
        val title = row.title ?: context.getString(R.string.widget_untitled)
        val date = list.date(row)
        val day = date ?: row.date?.takeIf { row.overdue }
        val meta = listOfNotNull(day?.let { TodayWidget.shortDate(it, pattern) }, row.time).joinToString(" · ").ifEmpty { row.project.orEmpty() }
        setTextViewText(R.id.row_title, title)
        setTextViewText(R.id.row_meta, meta)
        setViewVisibility(R.id.row_meta, if (meta.isEmpty()) View.GONE else View.VISIBLE)
        setOnClickPendingIntent(R.id.row_body, WidgetStore.open(context, ReminderSchedule.taskPath(row.id, list.path), ID + 3))
        val due = model.row(row.id, date)?.due
        if (list.accepts(model, row.id, date, due)) {
            setImageViewResource(R.id.row_check, TodayWidget.circle(row.priority))
            setContentDescription(R.id.row_check, context.getString(R.string.widget_complete, title))
            setOnClickPendingIntent(R.id.row_check, tick(context, selection, row.id, date, due))
        } else {
            setViewVisibility(R.id.row_check, View.INVISIBLE)
        }
    }

    /** Put the generation and occurrence in the identity itself. Posting a new row cannot retarget an old tap. */
    fun tick(context: Context, selection: String, id: String, date: String?, due: String?): PendingIntent {
        val data = Uri.Builder().scheme("opentodo-pinned").authority("tick")
            .appendPath(selection.substringBefore(':')).appendPath(id)
            .appendQueryParameter("date", date.orEmpty()).appendQueryParameter("due", due.orEmpty()).build()
        val intent = Intent(context, PinnedNotificationReceiver::class.java).setData(data)
        return PendingIntent.getBroadcast(context, ID, intent, PendingIntent.FLAG_IMMUTABLE)
    }
}

class PinnedNotificationReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val data = intent.data ?: return
        val prefs = Prefs(context)
        val selection = prefs.pinnedList ?: return
        if (data.pathSegments.size != 2 || data.pathSegments[0] != selection.substringBefore(':')) return
        if (context.getSystemService(KeyguardManager::class.java).isDeviceLocked || !PinnedNotification.allowed(context)) return
        val model = WidgetModel.parse(prefs.widget) ?: return
        val list = PinnedList.resolve(selection.substringAfter(':'), model, WidgetStore.pending(context)) ?: return
        val id = data.pathSegments[1]
        val date = data.getQueryParameter("date")?.ifEmpty { null }
        val due = data.getQueryParameter("due")?.ifEmpty { null }
        if (list.accepts(model, id, date, due)) WidgetStore.complete(context, id, date)
    }
}
