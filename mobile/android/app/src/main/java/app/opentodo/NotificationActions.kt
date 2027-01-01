package app.opentodo

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId

/**
 * Configurable action buttons shown on Android reminder notifications (android-notification-actions).
 * Stored device-local in [Prefs.notificationActions]; Android displays up to [MAX_ACTIONS] (3) buttons.
 */
enum class ReminderNotificationAction(
    val wire: String,
    val snoozeMinutes: Long? = null,
    val tomorrowMorning: Boolean = false,
) {
    DONE("done"),
    SNOOZE_10M("snooze_10m", snoozeMinutes = 10L),
    SNOOZE_30M("snooze_30m", snoozeMinutes = 30L),
    SNOOZE_1H("snooze_1h", snoozeMinutes = 60L),
    SNOOZE_3H("snooze_3h", snoozeMinutes = 180L),
    SNOOZE_TOMORROW("snooze_tomorrow", tomorrowMorning = true),
    SNOOZE_UNTIL("snooze_until"),
    DISMISS("dismiss"),
    ;

    companion object {
        fun fromWire(s: String?): ReminderNotificationAction? = when (s) {
            "snooze" -> SNOOZE_10M
            else -> entries.firstOrNull { it.wire == s }
        }
    }
}

object NotificationActions {
    const val MAX_ACTIONS = 3
    val DEFAULTS: List<ReminderNotificationAction> = listOf(
        ReminderNotificationAction.DONE,
        ReminderNotificationAction.SNOOZE_10M,
        ReminderNotificationAction.DISMISS,
    )

    fun parse(json: String?): List<ReminderNotificationAction> {
        if (json.isNullOrEmpty()) return DEFAULTS
        val arr = try { JSONArray(json) } catch (e: Exception) { return DEFAULTS }
        val out = ArrayList<ReminderNotificationAction>(MAX_ACTIONS)
        for (i in 0 until arr.length()) {
            val a = ReminderNotificationAction.fromWire(arr.optString(i)) ?: continue
            if (a !in out) out += a
            if (out.size == MAX_ACTIONS) break
        }
        return if (out.isEmpty()) DEFAULTS else out
    }

    fun toJson(actions: List<ReminderNotificationAction>): String =
        JSONArray(actions.distinct().take(MAX_ACTIONS).map { it.wire }).toString()

    fun available(context: Context): List<ReminderNotificationAction> {
        val absolute = runCatching { JSONObject(Prefs(context).widget ?: "{}").optBoolean("snoozeUntil") }.getOrDefault(false)
        return if (absolute) ReminderNotificationAction.entries else DEFAULTS
    }

    fun configured(context: Context): List<ReminderNotificationAction> {
        val supported = available(context)
        return parse(Prefs(context).notificationActions).filter { it in supported }.ifEmpty { DEFAULTS }
    }

    fun save(context: Context, actions: List<ReminderNotificationAction>) {
        val clean = actions.distinct().take(MAX_ACTIONS).ifEmpty { DEFAULTS }
        Prefs(context).notificationActions = if (clean == DEFAULTS) null else toJson(clean)
    }

    /** Replacing a button with another selected action swaps their positions. */
    fun replaceSlot(
        current: List<ReminderNotificationAction>,
        slot: Int,
        action: ReminderNotificationAction?,
    ): List<ReminderNotificationAction> {
        val next = current.toMutableList()
        if (action == null) {
            if (next.size > 1 && slot in next.indices) next.removeAt(slot)
        } else if (slot == next.size && slot < MAX_ACTIONS && action !in next) {
            next.add(action)
        } else if (slot in next.indices) {
            val other = next.indexOf(action)
            if (other >= 0) next[other] = next[slot]
            next[slot] = action
        }
        return next
    }

    /** Computes the target Unix ms for a snooze action, or null for non-snooze actions. */
    fun snoozeTargetMs(
        action: ReminderNotificationAction,
        now: Long = System.currentTimeMillis(),
        zone: ZoneId = ZoneId.systemDefault(),
    ): Long? = when {
        action.snoozeMinutes != null -> now + action.snoozeMinutes * 60_000L
        action.tomorrowMorning -> {
            val tomorrow = Instant.ofEpochMilli(now).atZone(zone).toLocalDate().plusDays(1)
            tomorrow.atTime(LocalTime.of(9, 0)).atZone(zone).toInstant().toEpochMilli()
        }
        else -> null
    }

    /** Builds the background-run web path for [action], including `&until=<ms>` for custom snoozes. */
    fun actionPath(
        id: String,
        action: ReminderNotificationAction,
        fireAt: Long = 0L,
        now: Long = System.currentTimeMillis(),
        zone: ZoneId = ZoneId.systemDefault(),
        target: Long? = snoozeTargetMs(action, now, zone),
    ): String = when {
        action == ReminderNotificationAction.DONE -> ReminderSchedule.actionPath(id, "done", fireAt)
        action == ReminderNotificationAction.DISMISS -> ReminderSchedule.actionPath(id, "dismiss", fireAt)
        action == ReminderNotificationAction.SNOOZE_10M -> ReminderSchedule.actionPath(id, "snooze", fireAt)
        else -> ReminderSchedule.actionPath(id, "snooze", fireAt) + "&until=${requireNotNull(target)}"
    }

    fun labelRes(action: ReminderNotificationAction): Int = when (action) {
        ReminderNotificationAction.DONE -> R.string.action_done
        ReminderNotificationAction.SNOOZE_10M -> R.string.action_snooze
        ReminderNotificationAction.SNOOZE_30M -> R.string.action_snooze_30m
        ReminderNotificationAction.SNOOZE_1H -> R.string.action_snooze_1h
        ReminderNotificationAction.SNOOZE_3H -> R.string.action_snooze_3h
        ReminderNotificationAction.SNOOZE_TOMORROW -> R.string.action_snooze_tomorrow
        ReminderNotificationAction.SNOOZE_UNTIL -> R.string.action_snooze_until
        ReminderNotificationAction.DISMISS -> R.string.action_dismiss
    }
}
