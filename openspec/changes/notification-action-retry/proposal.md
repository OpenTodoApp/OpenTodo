# Proposal

## Why

#2183: Done on an Android reminder notification could take the notification away and leave the task open on every device. The notification goes at once and the hidden web view applies Done, but the run's result was never used. `HiddenRunWorker` ended as a success when the web app was not heard within its limit (the page did not load, the web app hung), and the web app counted an action as applied even when it threw or found nothing to complete, so the run said it was done. A Done that did not apply was lost without a trace. #2199 (`notification-done-after-sync`) fixed what Done completes; this change makes sure it is not lost.

## What Changes

- **The web app counts a notification action as applied only when it was.** One that throws, or a Done that finds neither the reminder nor its task on the device, is counted as failed. Done on a task already completed, deleted or moved on elsewhere has nothing left to do and counts as applied.
- **The background run says when its action did not apply.** `backgroundDone(json)` carries `"failed": true` when the run's notification action failed or did not finish within the web app's limit; the run then ends at once instead of waiting for the limit. Absent otherwise, as before.
- **The Android app runs a notification action again when it was not stored**: when the web app says `failed`, or is not heard within the run's limit. WorkManager runs it again with its backoff, five runs at most. The notification still goes at once, so an urgent alarm is silenced on the tap (android-urgent-alarms D2).

Not **BREAKING**. No op field, route, environment variable or new bridge method: `failed` is an optional field of an existing answer, which an older shell ignores; an older web app never sends it, and its runs are repeated only when they are not heard.

## Out of scope

- The occurrence a notification showed for an absolute or location reminder of a repeating task (follow-up of `notification-done-after-sync`).
- The iOS app, whose background run has no repeat; the widget's completion and the quick-add reply, which have their own recovery (the row reappears, the reply comes back as a notification).
- Showing the notification again after the last run: the reminder is still due in the app, which shows it in-app when opened.

ROADMAP item advanced: "Shells that feel native".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: "A background run ends when the app is done" says when a run's notification action did not apply and the Android app runs it again (MODIFIED).

## Impact

- **Web:** `web/src/lib/shellActions.ts` (`applyReminderAction` returns whether it applied, `reminderActionsFailed`), `web/src/lib/shellBackground.ts`, `web/src/lib/shell.ts` (`ShellRunResult.failed`). A few hundred bytes, no new string.
- **Android:** `HiddenRun.kt` (`retriesAction`, `runFailed`, `Result.retry()`).
- **Bridge fixtures:** `quick-add-notification.json` gains the `failed` answer.
- **Server, iOS, data model:** none.
