package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.ZonedDateTime

/** Unit tests for configurable reminder notification actions (android-notification-actions). */
class NotificationActionsTest {
    @Test fun parsesSerializesCapsAndDefaultsCleanly() {
        assertEquals(NotificationActions.DEFAULTS, NotificationActions.parse(null))
        assertEquals(NotificationActions.DEFAULTS, NotificationActions.parse("bad"))
        assertEquals(NotificationActions.DEFAULTS, NotificationActions.parse("[]"))

        val custom = listOf(
            ReminderNotificationAction.DONE,
            ReminderNotificationAction.SNOOZE_1H,
            ReminderNotificationAction.SNOOZE_TOMORROW,
            ReminderNotificationAction.DISMISS, // capped at 3
        )
        val round = NotificationActions.parse(NotificationActions.toJson(custom))
        assertEquals(
            listOf(ReminderNotificationAction.DONE, ReminderNotificationAction.SNOOZE_1H, ReminderNotificationAction.SNOOZE_TOMORROW),
            round,
        )
        // Legacy "snooze" wire maps to SNOOZE_10M
        assertEquals(ReminderNotificationAction.SNOOZE_10M, ReminderNotificationAction.fromWire("snooze"))
    }

    @Test fun replacesFixedAndPickerSlotsIndependently() {
        val fixed = ReminderNotificationAction.SNOOZE_30M
        val picker = ReminderNotificationAction.SNOOZE_UNTIL
        val first = NotificationActions.replaceSlot(NotificationActions.DEFAULTS, 1, fixed)
        val both = NotificationActions.replaceSlot(first, 2, picker)
        assertEquals(listOf(ReminderNotificationAction.DONE, fixed, picker), NotificationActions.parse(NotificationActions.toJson(both)))
        assertEquals(listOf(ReminderNotificationAction.DONE, picker, fixed), NotificationActions.replaceSlot(both, 1, picker))
        assertEquals(first.take(2), NotificationActions.replaceSlot(both, 2, null))
        assertEquals(both, NotificationActions.replaceSlot(both.take(2), 2, picker))
        assertEquals(both.take(1), NotificationActions.replaceSlot(both.take(1), 0, null))
    }

    @Test fun computesSnoozeTargetsAndActionPaths() {
        val zone = ZoneOffset.UTC
        val now = ZonedDateTime.of(2026, 4, 10, 15, 30, 0, 0, zone).toInstant().toEpochMilli()

        assertNull(NotificationActions.snoozeTargetMs(ReminderNotificationAction.DONE, now, zone))
        assertEquals(now + 10 * 60_000L, NotificationActions.snoozeTargetMs(ReminderNotificationAction.SNOOZE_10M, now, zone))
        assertEquals(now + 30 * 60_000L, NotificationActions.snoozeTargetMs(ReminderNotificationAction.SNOOZE_30M, now, zone))
        assertEquals(now + 60 * 60_000L, NotificationActions.snoozeTargetMs(ReminderNotificationAction.SNOOZE_1H, now, zone))
        assertEquals(now + 180 * 60_000L, NotificationActions.snoozeTargetMs(ReminderNotificationAction.SNOOZE_3H, now, zone))

        val tomorrowNine = ZonedDateTime.of(2026, 4, 11, 9, 0, 0, 0, zone).toInstant().toEpochMilli()
        assertEquals(tomorrowNine, NotificationActions.snoozeTargetMs(ReminderNotificationAction.SNOOZE_TOMORROW, now, zone))

        assertEquals("/?reminder=r1&action=done&at=100", NotificationActions.actionPath("r1", ReminderNotificationAction.DONE, 100L, now, zone))
        assertEquals("/?reminder=r1&action=snooze&at=100", NotificationActions.actionPath("r1", ReminderNotificationAction.SNOOZE_10M, 100L, now, zone))
        val path1h = NotificationActions.actionPath("r1", ReminderNotificationAction.SNOOZE_1H, 100L, now, zone)
        assertEquals("/?reminder=r1&action=snooze&at=100&until=${now + 60 * 60_000L}", path1h)
    }
}
