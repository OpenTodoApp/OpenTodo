# Proposal

## Why

#2183: Done on an Android reminder notification could take the notification away and leave the task open on every device. The notification goes at once and the hidden web view applies Done, but the run's result was never used. `HiddenRunWorker` ended as a success when the web app was not heard within its limit (the page did not load, the web app hung), and the web app counted an action as applied even when it threw or found nothing to complete, so the run said it was done. A Done that did not apply was lost without a trace. #2199 (`notification-done-after-sync`) fixed what Done completes; this change makes sure it is not lost.

## What Changes

- **The web app counts a notification action as applied only when it was.** One that throws, or a Done that finds neither the reminder nor its task on the device, is counted as failed. Done on a task already completed, deleted or moved on elsewhere has nothing left to do and counts as applied.
- **The background run says when its action did not apply.** `backgroundDone(json)` carries `"failed": true` when the run's notification action failed or was not stored by the time the run reports; the run then ends at once instead of waiting for the limit, and a Done still waiting for the sync writes nothing afterwards. Absent otherwise, as before.
- **The Android app runs a notification action again when it was not stored**: when the web app says `failed`, or the run's page did not load. A page that loaded and said nothing (an older server's web app, which applies Done without reporting) is not repeated. WorkManager runs it again with an exponential backoff from one minute, five runs at most (about a quarter of an hour); after that it is given up. The notification still goes at once, so an urgent alarm is silenced on the tap (android-urgent-alarms D2).
- **A repeat never applies Done twice.** The Android app adds the firing the notification showed to the address (`&at=<ms>`; a location reminder's crossing). On a repeating task, Done writes nothing when an occurrence of the series was completed at or after that firing, by an earlier run or another device. This covers absolute and location reminders, which the guard of `notification-done-after-sync` does not.

Not **BREAKING**. No op field, route, environment variable or new bridge method: `failed` is an optional field of an existing answer and `at` an optional address parameter, which older shells and web apps ignore. An older web app never sends `failed`, and its runs are repeated only when the page did not load, when nothing was applied.

## Out of scope

- The iOS app, whose background run has no repeat; the widget's completion and the quick-add reply, which have their own recovery (the row reappears, the reply comes back as a notification).
- Showing the notification again after the last run: the reminder is still due in the app, which shows it in-app when opened.

ROADMAP item advanced: "Shells that feel native".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: "A background run ends when the app is done" says when a run's notification action did not apply and the Android app runs it again (MODIFIED).

## Impact

- **Web:** `web/src/lib/shellActions.ts` (`applyReminderAction` returns whether it applied and reads `at`, `reminderActionsFailed`, `stopShellActions`), `web/src/lib/shellBackground.ts`, `web/src/lib/shell.ts` (`ShellRunResult.failed`). A few hundred bytes, no new string.
- **Android:** `HiddenRun.kt` (`retriesAction`, `runFailed`, the page's load errors, `Result.retry()`, the backoff), `ReminderSchedule.actionPath` (`at`), `Reminders.kt` (the firing or crossing passed on).
- **Bridge fixtures:** `quick-add-notification.json` gains the `failed` answer, `actions.json` a Done with `at`.
- **Server, iOS, data model:** none.
