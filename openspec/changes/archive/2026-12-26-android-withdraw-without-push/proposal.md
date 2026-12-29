## Why

A completed task's reminder notification stays on an Android phone unless the phone has a UnifiedPush app: the only withdrawal the Android app knows is the push (`android-withdraw-reminders`). UnifiedPush is off by default, so on most phones the notification stays even when the task is ticked in the app itself, and its Done can complete the task again.

## What Changes

- The Android app lists `withdraw-reminders`, the capability the iPhone app has (`ios-withdraw-reminders`), and closes the notifications of the reminders the web app hands over: those of tasks completed in the last 7 days that fired before the completion.
- It works in the visible app and in the background refresh, so a task completed on another device closes its notification once the phone has synced. With UnifiedPush the push still closes it at once.

Out of scope: a location reminder's notification, which the web app does not hand over (the push closes it), and a reminder snoozed or dismissed on another device.

Roadmap: none; a small addition to `native-shells`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `native-shells`: a completed task's reminder notifications close on Android without UnifiedPush.

## Impact

- Android: `Bridge.kt` (the capability and the method), `ReminderSchedule.kt` (the rule), `Reminders.kt` (closing them).
- No web, contract, server, op or schema change, no permission, no dependency. The web app already hands the list to a shell that asks for it, so the new app works with a server that has `ios-withdraw-reminders`.
