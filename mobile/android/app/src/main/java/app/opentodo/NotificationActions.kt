package app.opentodo

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters
import java.time.LocalDateTime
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

    fun suggestedTimes(today: LocalDate): List<LocalDateTime> = listOf(
        today.atTime(18, 0),
        today.plusDays(1).atTime(9, 0),
        today.with(TemporalAdjusters.next(DayOfWeek.SATURDAY)).atTime(9, 0),
        today.with(TemporalAdjusters.next(DayOfWeek.MONDAY)).atTime(9, 0),
    ).distinct().sorted()

    /** Reject skipped wall times. On a repeated hour choose the first instant still ahead. */
    fun pickedTarget(local: LocalDateTime, zone: ZoneId, now: Long, fireAt: Long): Long? =
        zone.rules.getValidOffsets(local).map { local.toInstant(it).toEpochMilli() }
            .firstOrNull { it > now && !ReminderSchedule.sameFiring(fireAt, it) }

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

    fun statusSummary(context: Context): String =
        configured(context).joinToString(" · ") { context.getString(labelRes(it)) }

    /**
     * Document-start script for `MainActivity`: injects a native-styled Settings card inside
     * Settings → Notifications so users can customize reminder notification buttons right in the app.
     */
    fun settingsScript(title: String, buttonLabel: String, status: String): String {
        val qTitle = JSONObject.quote(title)
        val qBtn = JSONObject.quote(buttonLabel)
        val qStatus = JSONObject.quote(status)
        return """
            (function () {
              if (window.__opentodoNotifActionsSettings) return;
              window.__opentodoNotifActionsSettings = true;
              var curStatus = $qStatus;
              window.__opentodoNotifActionsUpdate = function (s) {
                curStatus = String(s || '');
                document.querySelectorAll('[data-opentodo-notif-actions-status]').forEach(function (el) { el.textContent = curStatus; });
              };
              function shouldShow() {
                var p = location.pathname || '';
                if (p.indexOf('/settings/notifications') === 0) return true;
                return !!document.querySelector('[data-testid="location-reminders-settings"]');
              }
              function mount() {
                if (!shouldShow()) return;
                if (document.querySelector('[data-opentodo-notif-actions-settings]')) return;
                var anchor = document.querySelector('[data-testid="location-reminders-settings"]') ||
                  document.querySelector('[data-settings-card]');
                if (!anchor || !anchor.parentElement) return;
                var sec = document.createElement('section');
                sec.setAttribute('data-opentodo-notif-actions-settings', '1');
                sec.setAttribute('data-settings-card', '');
                sec.className = 'ui-settings-section';
                sec.style.marginTop = '1.5rem';
                var head = document.createElement('div');
                head.className = 'min-w-0';
                var h = document.createElement('h2');
                h.className = 'text-body font-semibold text-strong outline-none';
                h.textContent = $qTitle;
                head.appendChild(h);
                var body = document.createElement('div');
                body.className = 'mt-3 divide-y divide-soft border-y border-soft';
                var row = document.createElement('div');
                row.className = 'flex items-center justify-between gap-4 py-3';
                var left = document.createElement('div');
                left.className = 'min-w-0 flex-1';
                var lbl = document.createElement('div');
                lbl.className = 'text-body text-strong';
                lbl.textContent = $qTitle;
                var sub = document.createElement('div');
                sub.className = 'text-meta text-muted';
                sub.setAttribute('data-opentodo-notif-actions-status', '1');
                sub.textContent = curStatus;
                left.appendChild(lbl);
                left.appendChild(sub);
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'ui-btn ui-btn--secondary ui-btn--sm shrink-0';
                btn.textContent = $qBtn;
                btn.addEventListener('click', function () {
                  try { window.opentodoNative && window.opentodoNative.postMessage(JSON.stringify({ method: 'openNotificationActions', args: [] })); } catch (e) {}
                });
                row.appendChild(left);
                row.appendChild(btn);
                body.appendChild(row);
                sec.appendChild(head);
                sec.appendChild(body);
                anchor.parentElement.insertBefore(sec, anchor.nextSibling);
              }
              function start() {
                mount();
                new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true });
              }
              if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
              else start();
            })();
        """.trimIndent()
    }
}
