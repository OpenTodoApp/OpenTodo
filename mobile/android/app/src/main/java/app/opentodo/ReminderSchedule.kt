package app.opentodo

import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellReminderWithdrawal
import org.json.JSONArray
import app.opentodo.contract.ShellReminder as ContractReminder

/**
 * One reminder the web app handed over (bridge v1 `scheduleReminders`). [due] is the notification's
 * body, the task's due as of the firing day ("Today 14:00"), handed over with the title (push-due-date D4).
 * [urgent] rings it as an alarm (android-urgent-alarms D1); only a JSON `true` sets it. [silent] shows
 * it on the quiet channel (reminder-sound D3: the account's Reminder sound is off); only a JSON `true` sets it.
 * [onTime] arms it as an alarm clock but shows it as an ordinary reminder (android-reminders-alarm-clock, #3661).
 */
data class ShellReminder(
    val id: String, val taskId: String, val fireAt: Long, val title: String?, val due: String? = null, val urgent: Boolean = false,
    val silent: Boolean = false, val onTime: Boolean = false,
)

/** Parsing and filtering of the handed-over schedule; pure so the rules are unit-tested. */
object ReminderSchedule {
    const val HORIZON_MS = 8L * 24 * 60 * 60 * 1000
    const val MAX = 500
    private const val GRACE_MS = 60_000L

    /**
     * The reminders to arm: valid entries, firing from a minute ago (a late hand-over still
     * fires) to the horizon, one per id, at most [MAX], earliest first. Bad JSON is an empty list.
     * With [now] null there is no time window: the stored schedule as it was armed.
     */
    fun parse(json: String, now: Long?): List<ShellReminder> {
        val arr = try { JSONArray(json) } catch (e: Exception) { return emptyList() }
        val seen = HashSet<String>()
        val out = ArrayList<ShellReminder>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val r = try { ContractReminder.fromJson(o) } catch (e: ContractException) { continue }
            if (r.id.isEmpty() || r.id.length > 100 || r.taskId.isEmpty() || r.taskId.length > 100 || r.fireAt < 0) continue
            if (now != null && (r.fireAt < now - GRACE_MS || r.fireAt > now + HORIZON_MS)) continue
            if (!seen.add(r.id)) continue
            out.add(ShellReminder(r.id, r.taskId, r.fireAt, r.title?.take(200)?.ifEmpty { null }, r.due?.take(100)?.ifEmpty { null }, r.urgent == true, r.silent == true, r.onTime == true))
        }
        return out.sortedBy { it.fireAt }.take(MAX)
    }

    /** android-reminders-on-time: how long before the next reminder the schedule is refreshed. */
    const val CHECK_LEAD_MS = 10L * 60 * 1000

    /**
     * When to refresh before the next reminder (android-reminders-on-time): [CHECK_LEAD_MS] before
     * the earliest one that fires more than a minute after that, or null when there is none (a
     * refresh that soon would only arm the same reminder again).
     */
    fun checkAt(list: List<ShellReminder>, now: Long): Long? =
        list.asSequence().map { it.fireAt - CHECK_LEAD_MS }.filter { it > now + GRACE_MS }.minOrNull()

    /** android-withdraw-without-push D6: how often the web app syncs while a reminder shows, and for how long after it fired. */
    const val SHOWN_CHECK_MS = 15L * 60 * 1000
    const val SHOWN_CHECK_FOR_MS = 12L * 60 * 60 * 1000

    /** When to sync next for the showing reminders that fired at [shown], or null when none is recent. */
    fun shownCheckAt(shown: List<Long>, now: Long): Long? = (now + SHOWN_CHECK_MS).takeIf { shown.any { at -> now - at < SHOWN_CHECK_FOR_MS } }

    fun toJson(list: List<ShellReminder>): String {
        val arr = JSONArray()
        for (r in list) arr.put(org.json.JSONObject().apply {
            put("id", r.id); put("taskId", r.taskId); put("fireAt", r.fireAt)
            if (r.title != null) put("title", r.title)
            if (r.due != null) put("due", r.due)
            if (r.urgent) put("urgent", true)
            if (r.silent) put("silent", true)
            if (r.onTime) put("onTime", true)
        })
        return arr.toString()
    }

    /**
     * android-withdraw-without-push D2: which of the [shown] reminder notifications (a reminder's id
     * and its firing time) the web app's withdrawals make out of date: a listed reminder's that fired
     * at or before its `before`. The next occurrence of a repeating task fires later and stays. A
     * withdrawal that does not parse is skipped.
     */
    fun withdrawn(json: String, shown: List<Pair<String, Long>>): Set<String> {
        val arr = try { JSONArray(json) } catch (e: Exception) { return emptySet() }
        val before = HashMap<String, Long>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val w = try { ShellReminderWithdrawal.fromJson(o) } catch (e: ContractException) { continue }
            before[w.id] = maxOf(before[w.id] ?: w.before, w.before)
        }
        return shown.filter { (id, firedAt) -> before[id]?.let { firedAt <= it } == true }.map { it.first }.toSet()
    }

    private const val SHOWN_MAX = 200
    private const val SHOWN_KEEP_MS = 24L * 60 * 60 * 1000
    private const val SHOWN_SAME_MS = 60_000L

    fun sameFiring(at: Long, fireAt: Long): Boolean = kotlin.math.abs(at - fireAt) < SHOWN_SAME_MS

    /**
     * shell-push D4: whether the reminder [id] was already shown for this fire time, by its
     * alarm or by a push ([shown] is `{id: fireAt}`). The two paths may name the time a little
     * differently, and a snoozed reminder fires again later: the same minute is the same firing.
     */
    fun wasShown(shown: String, id: String, fireAt: Long): Boolean {
        val o = try { org.json.JSONObject(shown) } catch (e: Exception) { return false }
        if (!o.has(id)) return false
        val at = o.optLong(id, -1)
        return at >= 0 && sameFiring(at, fireAt)
    }

    /** [shown] with [id] shown for [fireAt]; firings older than a day are dropped, and all but the latest [SHOWN_MAX]. */
    fun markShown(shown: String, id: String, fireAt: Long, now: Long): String {
        val o = try { org.json.JSONObject(shown) } catch (e: Exception) { org.json.JSONObject() }
        val kept = ArrayList<Pair<String, Long>>()
        for (key in o.keys()) {
            val at = o.optLong(key, -1)
            if (key != id && at >= now - SHOWN_KEEP_MS) kept.add(key to at)
        }
        kept.add(id to fireAt)
        val out = org.json.JSONObject()
        for ((key, at) in kept.sortedBy { it.second }.takeLast(SHOWN_MAX)) out.put(key, at)
        return out.toString()
    }

    /**
     * A time reminder's notification buttons, in order (reminder-done-action): Done first, then
     * Snooze 10 min and Dismiss, like the web push notification.
     */
    val REMINDER_ACTIONS = listOf("done", "snooze", "dismiss")

    /** A location reminder's buttons (location-reminders D2): nothing to snooze. */
    val LOCATION_ACTIONS = listOf("done", "dismiss")

    /** The actions the web app's address accepts (`shellActions.ts`); anything else is ignored. */
    fun isAction(action: String?): Boolean = action == "done" || action == "snooze" || action == "dismiss"

    /**
     * The address a notification action opens in the background (handled by the web app like the
     * service worker's notification actions). [at] is the firing the notification showed (a location
     * reminder: the crossing), so a repeated run's Done does not complete a later occurrence (#2183).
     */
    fun actionPath(id: String, action: String, at: Long = 0): String =
        "/?reminder=" + java.net.URLEncoder.encode(id, "UTF-8") + "&action=" + action + (if (at > 0) "&at=$at" else "")

    /** The task's page over the page at [list], where its Back returns. */
    fun taskPath(taskId: String, list: String = "/"): String = "$list?task=" + java.net.URLEncoder.encode(taskId, "UTF-8")

    /** The address the quick-add widget opens (the web app's `?add=`; shared fixture bridge/actions.json). */
    const val QUICK_ADD_PATH = "/?add="
}

/** The rules of urgent reminders on Android (android-urgent-alarms); pure so they are unit-tested. */
object UrgentAlarms {
    const val EXACT = "exact"
    const val FULL_SCREEN = "full-screen"

    /** Android 12 (API 31) asks for exact alarms, Android 14 (API 34) for full-screen notifications. */
    private const val EXACT_SDK = 31
    private const val FULL_SCREEN_SDK = 34

    /**
     * D4: the settings page to open when the user turns Urgent on, or null: exact alarms first,
     * then full-screen notifications, each only when missing on this Android version and not
     * asked on this device before.
     */
    fun nextAsk(sdk: Int, exact: Boolean, fullScreen: Boolean, askedExact: Boolean, askedFullScreen: Boolean): String? = when {
        sdk >= EXACT_SDK && !exact && !askedExact -> EXACT
        sdk >= FULL_SCREEN_SDK && !fullScreen && !askedFullScreen -> FULL_SCREEN
        else -> null
    }

    /**
     * D3: an urgent reminder is an alarm clock when exact alarms are allowed; so is one handed over
     * with Ring on time (android-reminders-alarm-clock), which some phones fire when they hold back
     * an exact alarm (#3661). Everything else is armed as before.
     */
    fun armAsAlarmClock(r: ShellReminder, exact: Boolean): Boolean = (r.urgent || r.onTime) && exact

    /**
     * D2: [acted] with this firing answered, or null when it was answered already (a double tap,
     * or Done from the notification shade or a watch while the alarm screen is open), so a
     * repeating task is not advanced twice. A firing is the reminder at its time (the same
     * minute, as for [ReminderSchedule.wasShown]); without a time ([fireAt] 0, a location
     * reminder) every answer counts.
     */
    fun firstAnswer(acted: String, id: String, fireAt: Long, now: Long): String? = when {
        fireAt <= 0 -> acted
        ReminderSchedule.wasShown(acted, id, fireAt) -> null
        else -> ReminderSchedule.markShown(acted, id, fireAt, now)
    }

    /** The alarm screen over a locked phone names the task only when the user lets notifications show private content there. */
    fun showTitle(locked: Boolean, privateOnLockScreen: Boolean): Boolean = !locked || privateOnLockScreen
}
