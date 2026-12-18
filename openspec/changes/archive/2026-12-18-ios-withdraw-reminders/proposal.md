## Why

A completed task's reminder notifications are withdrawn on the web app and on Android (`withdraw-reminder-pushes`, `android-withdraw-reminders`), but on the iPhone the notification stays, and its Done can complete the task again (#2543). iPhone reminders are local notifications from the web app's hand-over; the only way the server reaches a closed iPhone app is the push relay, which carries no content and has no message that names a task.

## What Changes

- A new bridge method `withdrawReminders(json)`, capability `withdraw-reminders`: the web app hands the shell the reminders of tasks completed in the last 7 days, each with the time of the completion (`[{id, before}]`). It is handed over with the schedule, on every change the web app sees: in the visible app and in each background refresh.
- The iPhone shell removes each delivered reminder notification that was shown at or before the completion of its task, and stops an urgent reminder's alarm that rings for it. A notification shown after the completion (the next occurrence of a repeating task) stays.
- The push relay and the server are unchanged.

Out of scope: a relay message that wakes the iPhone at the moment of a completion (the server does not send Apple wakes yet; once it does, a `refresh` wake runs the same background refresh, and this withdrawal follows), the Android app (it has the push), the issue's grouping of notifications.

Roadmap: none; a small addition to `native-shells`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `native-shells`: the iPhone shell removes a completed task's delivered reminder notifications when the web app hands over the withdrawals.

## Impact

- Contract: `ShellReminderWithdrawal`, `ShellReminderWithdrawals` and the `withdraw-reminders` capability (additive), generated into TypeScript, Kotlin and Swift.
- Web: `shellWithdrawals` and `withdrawReminders` (`web/src/lib/shellPublish.ts`, `web/src/lib/shell.ts`), a bridge fixture.
- iOS: `Bridge.swift`, `BridgeHost.swift`, `Reminders.swift`. No new permission, entitlement or push type.
- No server, relay, op or schema change.
