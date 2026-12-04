package app.opentodo

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/**
 * Push categories (push-categories D6): the delivery channels' event types, each its own
 * Android notification channel, so sound, importance and the lock screen can be set per
 * category in Android's settings. Reminders keep the channel they always had ("reminders"),
 * so the sound a user chose for it stays. No Android class here: the unit tests run it.
 */
object PushCategories {
    const val REMINDER = "reminder"
    const val ASSIGNED = "assigned"
    const val MENTIONED = "mentioned"
    const val UNBLOCKED = "unblocked"
    const val STATUS = "status"
    const val PAGE = "page"
    const val ROUTINE = "routine"

    /** The categories other than Reminders, in the delivery channels' order: a push's `type`. */
    val EVENTS = listOf(ASSIGNED, MENTIONED, UNBLOCKED, STATUS, PAGE, ROUTINE)

    /** The notification channel of [category]: the existing one for Reminders. */
    fun channelId(category: String): String = if (category == REMINDER) "reminders" else "category-$category"

    /** Which words a category's push shows. */
    enum class Text { ASSIGNED, MENTIONED, UNBLOCKED, COMPLETED, REOPENED, PAGE_REPLIED, ROUTINE }

    fun text(e: UnifiedPush.Message.Event): Text = when (e.category) {
        ASSIGNED -> Text.ASSIGNED
        MENTIONED -> Text.MENTIONED
        UNBLOCKED -> Text.UNBLOCKED
        STATUS -> if (e.completed == true) Text.COMPLETED else Text.REOPENED
        PAGE -> when (e.completed) { null -> Text.PAGE_REPLIED; true -> Text.COMPLETED; false -> Text.REOPENED }
        else -> Text.ROUTINE
    }

    /** One notification per category and subject: a later push of the same kind about the same task replaces it. */
    fun tag(e: UnifiedPush.Message.Event): String = e.category + ":" + (e.taskId ?: e.ruleId ?: "")

    /** What a tap opens: the task, else the app. */
    fun path(e: UnifiedPush.Message.Event): String = e.taskId?.let { ReminderSchedule.taskPath(it) } ?: "/"
}

/** Creates the categories' channels and shows a category's push in its own. */
object CategoryNotifier {
    private fun channelName(category: String): Int = when (category) {
        PushCategories.ASSIGNED -> R.string.channel_assigned
        PushCategories.MENTIONED -> R.string.channel_mentioned
        PushCategories.UNBLOCKED -> R.string.channel_unblocked
        PushCategories.STATUS -> R.string.channel_status
        PushCategories.PAGE -> R.string.channel_page
        else -> R.string.channel_routine
    }

    /** Every category's channel, so each can be set in Android's settings before its first push. */
    fun ensureChannels(context: Context) {
        Notifier.ensureChannel(context)
        val nm = context.getSystemService(NotificationManager::class.java)
        for (c in PushCategories.EVENTS) {
            nm.createNotificationChannel(NotificationChannel(PushCategories.channelId(c), context.getString(channelName(c)), NotificationManager.IMPORTANCE_DEFAULT))
        }
    }

    private fun words(context: Context, e: UnifiedPush.Message.Event): Pair<String, String?> {
        val who = e.actorName ?: context.getString(R.string.push_someone)
        return when (PushCategories.text(e)) {
            PushCategories.Text.ASSIGNED -> context.getString(R.string.push_assigned, who) to e.title
            PushCategories.Text.MENTIONED -> context.getString(R.string.push_mentioned, who) to e.title
            PushCategories.Text.UNBLOCKED -> context.getString(R.string.push_unblocked) to e.title
            PushCategories.Text.COMPLETED -> context.getString(R.string.push_completed, who) to e.title
            PushCategories.Text.REOPENED -> context.getString(R.string.push_reopened, who) to e.title
            PushCategories.Text.PAGE_REPLIED -> context.getString(R.string.push_page_replied, who) to e.title
            // A routine's name is the title when it may travel, its notice the text.
            PushCategories.Text.ROUTINE -> (e.title ?: context.getString(R.string.push_routine)) to e.text
        }
    }

    fun show(context: Context, e: UnifiedPush.Message.Event): Boolean {
        if (!Scheduler.notificationsAllowed(context)) return false
        ensureChannels(context)
        val (title, body) = words(context, e)
        val tag = PushCategories.tag(e)
        val n = NotificationCompat.Builder(context, PushCategories.channelId(e.category))
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .apply { if (body != null) setContentText(body) }
            .setAutoCancel(true)
            .setContentIntent(Notifier.open(context, PushCategories.path(e), tag.hashCode()))
            .build()
        return try { NotificationManagerCompat.from(context).notify(tag.hashCode(), n); true } catch (denied: SecurityException) { false }
    }
}
