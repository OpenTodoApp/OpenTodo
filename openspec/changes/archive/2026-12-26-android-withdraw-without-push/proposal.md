## Why

A completed task's reminder notification stays on an Android phone unless the phone has a UnifiedPush app: the only withdrawal the Android app knows is the push (`android-withdraw-reminders`). UnifiedPush is off by default, so on most phones the notification stays even when the task is ticked in the app itself, and its Done can complete the task again.

## What Changes

- The Android app lists `withdraw-reminders`, the capability the iPhone app has (`ios-withdraw-reminders`), and closes the notifications of the reminders the web app hands over: those of tasks completed in the last 7 days.
- A reminder that fires after its task was completed elsewhere, on a phone that had not synced yet, closes too. This is a change to what the web app hands over, so the iPhone app gains it.
- It works in the visible app and in the background refresh, so a task completed on another device closes its notification once the phone has synced. While a reminder shows, and without UnifiedPush, the phone syncs every 15 minutes for up to 12 hours. With UnifiedPush the push still closes it at once.

Out of scope: a location reminder's notification, which the web app does not hand over (the push closes it), and a reminder snoozed or dismissed on another device.

Roadmap: none; a small addition to `native-shells`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `native-shells`: a completed task's reminder notifications close on Android without UnifiedPush.

## Impact

- Android: `Bridge.kt` (the capability and the method), `ReminderSchedule.kt` (the rules), `Reminders.kt` (closing them, the check while one shows), `HiddenRun.kt` (the refresh is expedited).
- Web: `shellWithdrawals` in `lib/shellPublish.ts`, and the shared fixture. The contract keeps its shape; the description of `before` changes.
- No server, op or schema change, no permission, no dependency. The new app also works with an older server that has `ios-withdraw-reminders`, without the case completed before the reminder fires.
