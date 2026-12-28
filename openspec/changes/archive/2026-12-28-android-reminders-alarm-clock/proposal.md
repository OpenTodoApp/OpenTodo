## Why

On some Android phones (ColorOS on an OPPO Find X8s, Android 16) ordinary reminders never fire in the background even with every permission and exemption granted, while urgent ones, armed as alarm clocks, fire on time (GitHub issue #3661, with `dumpsys alarm` logs). Marking every reminder urgent by hand is error-prone and makes each one ring as an alarm.

## What Changes

- **Ring on time**, a device setting in the Android app's Settings → Notifications, off by default: every reminder is armed as an alarm clock and still shown as an ordinary reminder.
- Bridge contract: `ShellReminder.onTime` (optional, `const true`), additive. Older shells ignore it.

## Impact

- `mobile/contract/schema/reminders.json` and the generated contract; `ReminderSchedule.kt` (`onTime`, `armAsAlarmClock`); `web/src/lib/shellPublish.ts`, `ShellNotifications.tsx`, settings copy, 2 strings in every catalog; `docs/android-app.md`. No op, route or server change.
