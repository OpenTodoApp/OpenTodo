package app.opentodo

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

/**
 * android-push-kinds: the pushes about what someone else did (an assignment, a status change,
 * a mention, a task that became ready, a task page reply, a routine's notice, changes to a
 * shared project). The server sends a kind only to a device that chose it in Settings, so
 * this side shows every kind it reads, worded as the web app's service worker words it
 * (`web/src/push-sw.js`). A sealed or content-free push carries no title, and the phone has
 * no copy of the tasks here, so it shows the kind and who acted.
 */
object ActivityPush {
    val KINDS = setOf("assigned", "status", "mentioned", "unblocked", "page", "routine", "changes")

    data class Item(
        val type: String,
        val actorName: String = "",
        val completed: Boolean = false,
        val taskId: String? = null,
        val projectId: String? = null,
        val ruleId: String? = null,
        val runId: String? = null,
        val title: String = "",
        val text: String = "",
        val titles: List<String> = emptyList(),
        val count: Int = 0,
    )

    private fun id(o: JSONObject, key: String): String? =
        if (o.has(key) && !o.isNull(key)) o.optString(key).takeIf { it.isNotEmpty() && it.length <= 100 } else null

    private fun text(o: JSONObject, key: String): String =
        if (o.has(key) && !o.isNull(key)) o.optString(key).take(200) else ""

    /** The item of a push of one of [KINDS]; null when it names nothing to open. */
    fun parse(o: JSONObject): Item? {
        val type = o.optString("type")
        if (type !in KINDS) return null
        val item = Item(
            type = type,
            actorName = text(o, "actorName").take(100),
            completed = o.optBoolean("completed", false),
            taskId = id(o, "taskId"),
            projectId = id(o, "projectId"),
            ruleId = id(o, "ruleId"),
            runId = id(o, "runId"),
            title = text(o, "title"),
            text = text(o, "text"),
            titles = o.optJSONArray("titles")?.let { a -> (0 until minOf(a.length(), 5)).map { a.optString(it).take(200) } } ?: emptyList(),
            count = o.optInt("count", 0).coerceIn(0, 100_000),
        )
        return when (type) {
            "changes" -> item.takeIf { it.projectId != null }
            "routine" -> item.takeIf { it.taskId != null || it.runId != null }
            else -> item.takeIf { it.taskId != null }
        }
    }

    /** The words of the notifications, from the app's strings; [name] functions get who acted. */
    interface Strings {
        fun assigned(name: String): String
        fun completed(name: String): String
        fun reopened(name: String): String
        fun changesBy(name: String): String
        val mentioned: String
        val unblocked: String
        val page: String
        val routine: String
        val changes: String
        val someone: String
    }

    /** [subject] names what the notification is about, so the next one about it replaces it. */
    data class Shown(val title: String, val body: String, val subject: String, val path: String)

    private fun readable(s: String) = if (s.isNotEmpty() && !s.startsWith("enc:")) s else ""

    private fun taskPath(taskId: String) = ReminderSchedule.taskPath(taskId)

    private fun enc(s: String) = java.net.URLEncoder.encode(s, "UTF-8")

    fun shown(i: Item, s: Strings): Shown? {
        val name = i.actorName.ifEmpty { s.someone }
        return when (i.type) {
            "assigned", "status" -> {
                val taskId = i.taskId ?: return null
                val title = when {
                    i.type == "assigned" -> s.assigned(name)
                    i.completed -> s.completed(name)
                    else -> s.reopened(name)
                }
                Shown(title, readable(i.title), "task:$taskId", taskPath(taskId))
            }
            "changes" -> {
                val projectId = i.projectId ?: return null
                val titles = i.titles.map(::readable).filter { it.isNotEmpty() }
                val count = if (i.count > 0) i.count else titles.size
                val more = if (count > titles.size && titles.isNotEmpty()) " +${count - titles.size}" else ""
                val body = if (titles.isNotEmpty()) "$name: ${titles.joinToString(", ")}$more" else s.changesBy(name)
                Shown(readable(i.title).ifEmpty { s.changes }, body, "project:$projectId", "/project/" + enc(projectId))
            }
            "mentioned", "unblocked", "page", "routine" -> {
                val label = when (i.type) {
                    "mentioned" -> s.mentioned
                    "unblocked" -> s.unblocked
                    "page" -> s.page
                    else -> s.routine
                }
                val title = if (i.actorName.isNotEmpty()) "$label · ${i.actorName}" else label
                val body = if (i.type == "routine") listOf(readable(i.title), readable(i.text)).filter { it.isNotEmpty() }.joinToString(": ") else readable(i.title)
                val taskId = i.taskId
                when {
                    taskId != null -> Shown(title, body, "task:$taskId", taskPath(taskId))
                    i.runId != null -> Shown(title, body, "routine:${i.runId}", "/routines/" + enc(i.ruleId ?: "") + "?run=" + enc(i.runId))
                    else -> null
                }
            }
            else -> null
        }
    }
}

/** Shows an [ActivityPush.Item] on its own channel, which the person can silence apart from reminders. */
object ActivityNotifier {
    const val CHANNEL = "activity"

    private fun strings(context: Context) = object : ActivityPush.Strings {
        override fun assigned(name: String) = context.getString(R.string.activity_assigned, name)
        override fun completed(name: String) = context.getString(R.string.activity_completed, name)
        override fun reopened(name: String) = context.getString(R.string.activity_reopened, name)
        override fun changesBy(name: String) = context.getString(R.string.activity_changes_by, name)
        override val mentioned get() = context.getString(R.string.activity_mentioned)
        override val unblocked get() = context.getString(R.string.activity_unblocked)
        override val page get() = context.getString(R.string.activity_page)
        override val routine get() = context.getString(R.string.activity_routine)
        override val changes get() = context.getString(R.string.activity_changes)
        override val someone get() = context.getString(R.string.activity_someone)
    }

    /** True when it was shown; with the app in front the bell already shows it (as on the web). */
    fun show(context: Context, item: ActivityPush.Item): Boolean {
        if (Focus.foreground || !Scheduler.notificationsAllowed(context)) return false
        val shown = ActivityPush.shown(item, strings(context)) ?: return false
        context.getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL, context.getString(R.string.activity_channel), NotificationManager.IMPORTANCE_DEFAULT),
        )
        val id = shown.subject.hashCode()
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(shown.title)
            .apply { if (shown.body.isNotEmpty()) setContentText(shown.body).setStyle(NotificationCompat.BigTextStyle().bigText(shown.body)) }
            .setCategory(NotificationCompat.CATEGORY_SOCIAL)
            .setAutoCancel(true)
            .setContentIntent(Notifier.open(context, shown.path, id))
            .build()
        return try { NotificationManagerCompat.from(context).notify(shown.subject, 0, n); true } catch (e: SecurityException) { false }
    }
}
