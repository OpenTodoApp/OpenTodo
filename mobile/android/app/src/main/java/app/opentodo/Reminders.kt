package app.opentodo

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/** Arms one alarm per handed-over reminder (exact when allowed, inexact otherwise). */
object Scheduler {
    /** AlarmManager's minimum: an alarm set less than this ahead goes off this long from now instead. */
    private const val ALARM_MIN_MS = 5_000L
    private val main by lazy { Handler(Looper.getMainLooper()) }

    private fun alarmIntent(context: Context, id: String): PendingIntent {
        val intent = Intent(context, AlarmReceiver::class.java).setData(Uri.parse("opentodo-reminder:" + Uri.encode(id)))
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    fun canExact(context: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.S || context.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

    fun notificationsAllowed(context: Context): Boolean =
        (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
            NotificationManagerCompat.from(context).areNotificationsEnabled()

    /** Replaces the stored schedule and the armed alarms with [json]. */
    fun replace(context: Context, json: String) {
        val prefs = Prefs(context)
        val now = System.currentTimeMillis()
        cancelAll(context, prefs)
        val list = ReminderSchedule.parse(json, now)
        prefs.reminders = ReminderSchedule.toJson(list)
        // android-urgent-alarms D4: the channel exists before the first alarm, also for one marked urgent on another device.
        if (list.any { it.urgent }) Notifier.ensureUrgentChannel(context)
        arm(context, list)
        armCheck(context, ReminderSchedule.checkAt(list, now))
    }

    /** Re-arms the stored schedule (after a reboot or a change of the exact-alarm permission). */
    fun rearm(context: Context) {
        val prefs = Prefs(context)
        val now = System.currentTimeMillis()
        val list = ReminderSchedule.parse(prefs.reminders, now)
        arm(context, list)
        armCheck(context, ReminderSchedule.checkAt(list, now))
    }

    fun clear(context: Context) {
        val prefs = Prefs(context)
        cancelAll(context, prefs)
        armCheck(context, null)
        prefs.reminders = "[]"
    }

    /** The wake-up that refreshes the schedule before the next reminder (android-reminders-on-time); one at a time. */
    private fun checkIntent(context: Context): PendingIntent {
        val intent = Intent(context, AlarmReceiver::class.java).setData(Uri.parse(AlarmReceiver.CHECK))
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    /**
     * Arms the check at [at], replacing the one before, or cancels it for null. Inexact and allowed
     * while idle: a few minutes late is fine, and it needs no exact-alarm permission.
     */
    private fun armCheck(context: Context, at: Long?) {
        val am = context.getSystemService(AlarmManager::class.java)
        val pi = checkIntent(context)
        if (at == null) am.cancel(pi) else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }

    /**
     * android-withdraw-without-push D6: arms the next sync while a reminder shows, or takes it away
     * when no recent one does; true when it is armed. [fired] is one just posted, which Android may
     * not list yet. With UnifiedPush the server's withdrawal closes it, so nothing is armed.
     */
    fun checkShown(context: Context, fired: Long? = null): Boolean {
        val am = context.getSystemService(AlarmManager::class.java)
        val intent = Intent(context, AlarmReceiver::class.java).setData(Uri.parse(AlarmReceiver.CHECK_SHOWN))
        val pi = PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val at = if (Push.state(context).registered) null else ReminderSchedule.shownCheckAt(Notifier.firings(context) + listOfNotNull(fired), System.currentTimeMillis())
        when {
            at == null -> am.cancel(pi)
            canExact(context) -> am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
            else -> am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        }
        return at != null
    }

    private fun cancelAll(context: Context, prefs: Prefs) {
        val am = context.getSystemService(AlarmManager::class.java)
        for (r in ReminderSchedule.parse(prefs.reminders, null)) am.cancel(alarmIntent(context, r.id))
    }

    /**
     * [exact] is the permission's state; the instrumented tests pass false to take the inexact
     * fallback. An urgent reminder is an alarm clock when exact (android-urgent-alarms D3): on
     * time in Doze and shown as the phone's next alarm, whose tap opens the task. In its last
     * seconds the alarm would come late, when the next hand-over may no longer list the reminder
     * (android-reminder-last-seconds D1): the app rings it itself, the alarm if the app is gone by then.
     */
    internal fun arm(context: Context, list: List<ShellReminder>, exact: Boolean = canExact(context)) {
        val am = context.getSystemService(AlarmManager::class.java)
        for (r in list) {
            val pi = alarmIntent(context, r.id)
            if (UrgentAlarms.armAsAlarmClock(r, exact)) {
                val show = Notifier.open(context, ReminderSchedule.taskPath(r.taskId), Notifier.notificationId(r.id))
                am.setAlarmClock(AlarmManager.AlarmClockInfo(r.fireAt, show), pi)
            } else if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, r.fireAt, pi)
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, r.fireAt, pi)
            val wait = r.fireAt - System.currentTimeMillis()
            if (wait < ALARM_MIN_MS) main.postDelayed({ ringNow(context.applicationContext, r.id, r.fireAt) }, maxOf(0, wait))
        }
    }

    /** Rings a reminder in place of its alarm, unless it left the schedule, moved or rang already. */
    private fun ringNow(context: Context, id: String, fireAt: Long) {
        val r = find(context, id)?.takeIf { it.fireAt == fireAt } ?: return
        if (ReminderSchedule.wasShown(Prefs(context).remindersShown, id, fireAt)) return
        context.getSystemService(AlarmManager::class.java).cancel(alarmIntent(context, id))
        AlarmReceiver.ring(context, r)
    }

    /** One reminder leaves the schedule and its alarm goes (shell-push D4: a push showed it). */
    fun cancel(context: Context, id: String) {
        val prefs = Prefs(context)
        context.getSystemService(AlarmManager::class.java).cancel(alarmIntent(context, id))
        val list = ReminderSchedule.parse(prefs.reminders, null)
        if (list.any { it.id == id }) prefs.reminders = ReminderSchedule.toJson(list.filter { it.id != id })
    }

    fun find(context: Context, id: String): ShellReminder? =
        ReminderSchedule.parse(Prefs(context).reminders, null).firstOrNull { it.id == id }

    /** Re-arms one reminder locally at [fireAt] for custom snooze durations (android-notification-actions D2). */
    fun rescheduleLocal(context: Context, id: String, fireAt: Long) {
        val prefs = Prefs(context)
        val list = ReminderSchedule.parse(prefs.reminders, null)
        val existing = list.firstOrNull { it.id == id } ?: return
        val updated = existing.copy(fireAt = fireAt)
        val next = list.map { if (it.id == id) updated else it }
        prefs.reminders = ReminderSchedule.toJson(next)
        arm(context, listOf(updated))
    }
}

/** Shows the notifications: the reminder itself and the settings test. */
object Notifier {
    const val CHANNEL = "reminders"
    /** android-urgent-alarms D1: a channel of its own, because Android fixes a channel's sound when it is created. */
    const val URGENT_CHANNEL = "urgent"
    /** reminder-sound D3: the reminders without a sound, a channel of their own for the same reason. */
    const val QUIET_CHANNEL = "reminders_quiet"

    private fun channel(context: Context) = ensureChannel(context)

    /** The reminders channel, which the Focus session-end notification shares (focus-live-activity D3). */
    internal fun ensureChannel(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, context.getString(R.string.channel_reminders), NotificationManager.IMPORTANCE_HIGH))
    }

    /** Reminders while the account's Reminder sound is off: no sound, no vibration, still a heads-up. */
    internal fun ensureQuietChannel(context: Context) {
        val channel = NotificationChannel(QUIET_CHANNEL, context.getString(R.string.channel_quiet), NotificationManager.IMPORTANCE_HIGH).apply {
            setSound(null, null)
            enableVibration(false)
        }
        context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    /** Opens the app at [path] (MainActivity reads `opentodo-open:`). */
    internal fun open(context: Context, path: String, code: Int): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).setAction(Intent.ACTION_VIEW).setData(Uri.parse("opentodo-open:" + Uri.encode(path)))
        return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun alarmSound(): Uri? =
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

    /**
     * The Urgent reminders channel. Also created when the user turns Urgent on (D4), so its
     * Do Not Disturb override can be set in Android's settings before the first alarm.
     */
    internal fun ensureUrgentChannel(context: Context) {
        val channel = NotificationChannel(URGENT_CHANNEL, context.getString(R.string.channel_urgent), NotificationManager.IMPORTANCE_HIGH).apply {
            // Built here, not in the object's initializer, which runs wherever Notifier is first used.
            val alarmAudio = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
            setSound(alarmSound(), alarmAudio)
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 800, 800)
        }
        context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    /** D2: the full-screen alarm; the reminder travels in the extras (a push may have taken it out of the schedule). */
    private fun alarmScreen(context: Context, reminderId: String, title: String?, fireAt: Long): PendingIntent {
        val intent = Intent(context, AlarmActivity::class.java)
            .setData(Uri.parse("opentodo-alarm:" + Uri.encode(reminderId)))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION)
            .putExtra(AlarmActivity.EXTRA_ID, reminderId)
            .putExtra(AlarmActivity.EXTRA_TITLE, title)
            .putExtra(AlarmActivity.EXTRA_AT, fireAt)
        return PendingIntent.getActivity(context, notificationId(reminderId), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    /** [fireAt] names the firing the button answers (android-urgent-alarms D2: once); for a location reminder, the crossing. */
    private fun action(context: Context, id: String, action: String, fireAt: Long): PendingIntent {
        if (action == ReminderNotificationAction.SNOOZE_UNTIL.wire) {
            val path = "/?reminder=" + Uri.encode(id) + "&action=pick-snooze&at=" + fireAt
            return open(context, path, notificationId(id))
        }
        val intent = Intent(context, NotificationActionReceiver::class.java)
            .setData(Uri.parse("opentodo-action:" + Uri.encode(id) + "?" + action))
            .putExtra("id", id).putExtra("action", action).putExtra("fireAt", fireAt)
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun label(action: String): Int =
        ReminderNotificationAction.fromWire(action)?.let { NotificationActions.labelRes(it) } ?: R.string.action_dismiss

    private fun NotificationCompat.Builder.actions(context: Context, id: String, actions: List<String>, fireAt: Long = 0): NotificationCompat.Builder {
        for (a in actions) addAction(0, context.getString(label(a)), action(context, id, a, fireAt))
        return this
    }

    fun notificationId(id: String): Int = id.hashCode()

    /** A reminder of the phone's schedule, when its alarm fires. */
    fun reminder(context: Context, r: ShellReminder): Boolean = show(context, r.id, r.taskId, r.title, r.fireAt, r.due, r.urgent, r.silent)

    /**
     * The one notification of a reminder, for its alarm and for a push alike (shell-push D4):
     * the id comes from the reminder's id, so whichever arrives second replaces the first, and
     * without another sound. A firing already shown is not shown again (a notification the
     * user dismissed stays away). [due] is the body ("Today 14:00", push-due-date), else "Reminder".
     * False when notifications are not allowed. An [urgent] reminder rings as an alarm
     * (android-urgent-alarms D1); a push reads the flag from the schedule. A [silent] one goes
     * on the quiet channel (reminder-sound D3), its flag read from the schedule the same way.
     */
    fun show(
        context: Context, reminderId: String, taskId: String, title: String?, fireAt: Long, due: String? = null,
        urgent: Boolean = Scheduler.find(context, reminderId)?.urgent == true,
        silent: Boolean = Scheduler.find(context, reminderId)?.silent == true,
    ): Boolean {
        if (!Scheduler.notificationsAllowed(context)) return false
        val prefs = Prefs(context)
        if (ReminderSchedule.wasShown(prefs.remindersShown, reminderId, fireAt)) return true
        val n = if (urgent) alarmNotification(context, reminderId, taskId, title, fireAt, due) else reminderNotification(context, reminderId, taskId, title, fireAt, due, silent)
        return try {
            NotificationManagerCompat.from(context).notify(notificationId(reminderId), n)
            prefs.remindersShown = ReminderSchedule.markShown(prefs.remindersShown, reminderId, fireAt, System.currentTimeMillis())
            true
        } catch (e: SecurityException) {
            false
        }
    }

    private fun reminderNotification(context: Context, reminderId: String, taskId: String, title: String?, fireAt: Long, due: String?, silent: Boolean = false): Notification {
        if (silent) ensureQuietChannel(context) else channel(context)
        return NotificationCompat.Builder(context, if (silent) QUIET_CHANNEL else CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title ?: context.getString(R.string.reminder_generic))
            .setContentText(due ?: context.getString(R.string.reminder_text))
            .setWhen(fireAt).setShowWhen(true)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(open(context, ReminderSchedule.taskPath(taskId), notificationId(reminderId)))
            .actions(context, reminderId, NotificationActions.configured(context).map { it.wire }, fireAt)
            .addExtras(names(reminderId, taskId))
            .build()
    }

    /**
     * D1, D2: the alarm sound on the alarm stream, repeated until the notification goes
     * (FLAG_INSISTENT), and the full-screen alarm where Android allows it; without that
     * permission Android shows it as a heads-up notification (D5). Swiping it away or opening
     * the notification shade silences it. A tap opens the alarm screen and keeps the
     * notification (no auto-cancel), so the screen stays until it is answered. On a lock screen
     * that hides private content it reads "Reminder".
     */
    private fun alarmNotification(context: Context, reminderId: String, taskId: String, title: String?, fireAt: Long, due: String?): Notification {
        ensureUrgentChannel(context)
        val screen = alarmScreen(context, reminderId, title, fireAt)
        @Suppress("DEPRECATION") // the stream is read only before channels; the channel's alarm audio applies from Android 8.
        val n = NotificationCompat.Builder(context, URGENT_CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title ?: context.getString(R.string.reminder_generic))
            .setContentText(due ?: context.getString(R.string.reminder_text))
            .setWhen(fireAt).setShowWhen(true)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setSound(alarmSound(), AudioManager.STREAM_ALARM)
            .setFullScreenIntent(screen, true)
            .setContentIntent(screen)
            .setPublicVersion(NotificationCompat.Builder(context, URGENT_CHANNEL).setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(context.getString(R.string.reminder_generic)).setWhen(fireAt).setShowWhen(true).build())
            .actions(context, reminderId, NotificationActions.configured(context).map { it.wire }, fireAt)
            .addExtras(names(reminderId, taskId))
            .build()
        n.flags = n.flags or Notification.FLAG_INSISTENT
        return n
    }

    /** A location reminder crossed in its direction (location-reminders): Done and Dismiss, a tap opens the task. */
    fun location(context: Context, r: ShellGeofence): Boolean {
        if (!Scheduler.notificationsAllowed(context)) return false
        channel(context)
        val crossed = System.currentTimeMillis()
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(r.title ?: context.getString(R.string.reminder_generic))
            .setContentText(context.getString(if (r.on == "arrive") R.string.location_arrived else R.string.location_left))
            .setWhen(crossed).setShowWhen(true)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(open(context, ReminderSchedule.taskPath(r.taskId), notificationId(r.id)))
            .actions(context, r.id, ReminderSchedule.LOCATION_ACTIONS, crossed)
            .addExtras(names(r.id, r.taskId).apply { putBoolean(EXTRA_LOCATION, true) })
            .build()
        return try { NotificationManagerCompat.from(context).notify(notificationId(r.id), n); true } catch (e: SecurityException) { false }
    }

    private const val EXTRA_REMINDER = "app.opentodo.reminderId"
    private const val EXTRA_TASK = "app.opentodo.taskId"
    private const val EXTRA_LOCATION = "app.opentodo.location"

    /** A picker may outlive the notification, or another firing may replace it. */
    fun isActive(context: Context, id: String, fireAt: Long): Boolean {
        val nm = context.getSystemService(NotificationManager::class.java)
        val shown = try { nm.activeNotifications } catch (e: RuntimeException) { return false }
        return shown.any {
            it.id == notificationId(id) && it.notification.`when` == fireAt &&
                it.notification.extras?.getString(EXTRA_REMINDER) == id
        }
    }

    /** The reminder and the task a notification is about, so a withdrawal can find it. */
    private fun names(reminderId: String, taskId: String) = Bundle().apply {
        putString(EXTRA_REMINDER, reminderId)
        putString(EXTRA_TASK, taskId)
    }

    /**
     * withdraw-reminder-pushes: the reminder notifications shown for one of [taskIds] (the
     * completed task, and the series of a completed occurrence) close, the alarm of an urgent
     * one goes with it, and an alarm screen showing one closes. Other notifications stay.
     * True when one was showing.
     */
    fun withdraw(context: Context, taskIds: Set<String>): Boolean = close(context) { shown ->
        shown.filter { it.taskId in taskIds }
    }

    /**
     * android-withdraw-without-push: the same for the completed tasks' reminders the web app hands
     * over with the schedule ([ReminderSchedule.withdrawn]), so a phone without UnifiedPush closes
     * them too. Compared by the reminder's firing time, which a late alarm does not move.
     */
    fun withdraw(context: Context, json: String) {
        close(context) { shown ->
            val gone = ReminderSchedule.withdrawn(json, shown.map { it.reminderId to it.sbn.notification.`when` })
            shown.filter { it.reminderId in gone }
        }
    }

    private class Shown(val sbn: StatusBarNotification, val reminderId: String, val taskId: String)

    /** When the time reminders showing now fired. The web app withdraws no location reminder, so those do not count. */
    fun firings(context: Context): List<Long> =
        shown(context).filterNot { it.sbn.notification.extras.getBoolean(EXTRA_LOCATION) }.map { it.sbn.notification.`when` }

    private fun shown(context: Context): List<Shown> {
        val active = try { context.getSystemService(NotificationManager::class.java).activeNotifications } catch (e: RuntimeException) { return emptyList() }
        return active.mapNotNull { sbn ->
            val extras = sbn.notification.extras ?: return@mapNotNull null
            Shown(sbn, extras.getString(EXTRA_REMINDER) ?: return@mapNotNull null, extras.getString(EXTRA_TASK) ?: return@mapNotNull null)
        }
    }

    /** Closes the reminder notifications [pick] chooses from those showing, with their alarms; true when there was one. */
    private fun close(context: Context, pick: (List<Shown>) -> List<Shown>): Boolean {
        val nm = context.getSystemService(NotificationManager::class.java)
        val gone = pick(shown(context))
        for (s in gone) {
            nm.cancel(s.sbn.tag, s.sbn.id)
            AlarmActivity.answered(s.reminderId)
        }
        return gone.isNotEmpty()
    }

    fun test(context: Context): Boolean {
        if (!Scheduler.notificationsAllowed(context)) return false
        channel(context)
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(context.getString(R.string.test_title))
            .setContentText(context.getString(R.string.test_text))
            .setAutoCancel(true)
            .setContentIntent(open(context, "/settings/notifications/push", 1))
            .build()
        return try { NotificationManagerCompat.from(context).notify(1, n); true } catch (e: SecurityException) { false }
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // android-reminders-on-time: before the next reminder, and after each one, the web app syncs
        // and hands over the schedule again, so a reminder moved or completed elsewhere follows.
        if (intent.data?.toString() == CHECK) return HiddenRun.enqueueRefresh(context)
        // android-withdraw-without-push D6: a reminder still shows, and its task may be completed elsewhere by now.
        if (intent.data?.toString() == CHECK_SHOWN) {
            if (Scheduler.checkShown(context)) HiddenRun.enqueueRefresh(context)
            return
        }
        val id = intent.data?.schemeSpecificPart ?: return
        ring(context, Scheduler.find(context, id) ?: return)
    }

    companion object {
        /** A reminder's time has come: its notification, then the refresh. */
        fun ring(context: Context, r: ShellReminder) {
            if (Notifier.reminder(context, r)) Scheduler.checkShown(context, r.fireAt)
            HiddenRun.enqueueRefresh(context)
        }

        /** The check's address; a reminder's is `opentodo-reminder:<id>`, so the two never meet. */
        const val CHECK = "opentodo-check:next"
        const val CHECK_SHOWN = "opentodo-check:shown"
    }
}

/**
 * Done, Snooze 10 min and Dismiss: the web app applies them in a hidden web view, as ordinary
 * ops (Done through the app's completion, so a repeating task moves to its next occurrence).
 */
class NotificationActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra("id") ?: return
        ReminderActions.run(context, id, intent.getStringExtra("action") ?: return, intent.getLongExtra("fireAt", 0))
    }
}

/**
 * A reminder's Done, Snooze 10 min or Dismiss, from its notification or its full-screen alarm
 * (android-urgent-alarms D2): the notification goes at once, which silences an alarm, an alarm
 * screen showing it closes, and the hidden web view applies the action, once per firing
 * ([fireAt]). A run that does not store it is run again (HiddenRunWorker, #2183).
 */
object ReminderActions {
    @Synchronized
    fun run(context: Context, id: String, action: String, fireAt: Long, picked: Long? = null) {
        val parsed = ReminderNotificationAction.fromWire(action) ?: return
        val now = System.currentTimeMillis()
        if (parsed == ReminderNotificationAction.SNOOZE_UNTIL) {
            if (picked == null || picked <= now || ReminderSchedule.sameFiring(fireAt, picked)) return
            if (parsed !in NotificationActions.available(context) || !Notifier.isActive(context, id, fireAt)) return
        }
        val prefs = Prefs(context)
        val acted = UrgentAlarms.firstAnswer(prefs.remindersActed, id, fireAt, now) ?: return
        prefs.remindersActed = acted
        NotificationManagerCompat.from(context).cancel(Notifier.notificationId(id))
        AlarmActivity.answered(id)
        val target = when (parsed) {
            ReminderNotificationAction.SNOOZE_UNTIL -> picked
            ReminderNotificationAction.SNOOZE_10M -> null // Existing relative snooze on every server.
            else -> NotificationActions.snoozeTargetMs(parsed, now)
        }
        if (target != null) Scheduler.rescheduleLocal(context, id, target)
        HiddenRun.enqueueOnce(context, NotificationActions.actionPath(id, parsed, fireAt, now, target = target))
    }
}

/**
 * Alarms do not survive a reboot or a change of the exact-alarm permission, and proximity
 * alerts and the quick-add notification not a reboot or an app update: arm them again.
 * A change of time zone starts a refresh of the web app.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_TIME_CHANGED -> WidgetStore.redraw(context)
            Intent.ACTION_BOOT_COMPLETED -> {
                WidgetStore.redraw(context)
                Scheduler.rearm(context)
                Focus.rearm(context)
                Geofences.rearm(context)
                QuickAddNotification.restore(context)
                HiddenRun.schedulePeriodic(context)
            }
            AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED -> {
                Scheduler.rearm(context)
                Focus.rearm(context)
                HiddenRun.schedulePeriodic(context)
            }
            Intent.ACTION_MY_PACKAGE_REPLACED -> {
                WidgetStore.redraw(context)
                // Older snapshots cannot tell a daily check from a weekly one. Ask the
                // engine once after upgrading without waiting for the hourly sync.
                val habits = HabitModel.parse(Prefs(context).widget)
                if (habits?.canCheck == true && habits.habits.isNotEmpty() && habits.habits.none { it.cycleEnd != null }) {
                    HiddenRun.enqueueRefresh(context)
                }
                Geofences.rearm(context)
                QuickAddNotification.restore(context)
            }
            // A new time zone: the web app moves floating reminders to the new wall time and
            // hands the schedule over again (reminders-follow-zone).
            Intent.ACTION_TIMEZONE_CHANGED -> {
                WidgetStore.redraw(context)
                HiddenRun.enqueueRefresh(context)
            }
        }
    }
}
