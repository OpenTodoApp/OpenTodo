## Why

A reminder snoozed or dismissed on one device leaves its notification on the other devices that showed it, so the user clears the same reminder twice (GitHub issue #3427). Completing a task already withdraws its notifications (withdraw-reminder-pushes).

## What Changes

- When a reminder that was pushed is dismissed (`dismissed_at` set) or snoozed (`delivered_at` back to null, as a snooze re-arms it), the server pushes the same withdrawal a completion sends, with the task id only, to the reminder owner's subscriptions that take reminders. The service worker and the Android app already close the task's reminder notifications on it.
- Location reminders and reminders never pushed send nothing; Safari's push service still gets no withdrawal.

## Capabilities

### Modified Capabilities
- `reminders`: "Completed tasks withdraw their reminder notifications" also covers a snoozed or dismissed reminder.

## Impact

`internal/notify` (`ReminderSettled` event and sink), `internal/sync/status.go` (emits it for a committed reminder change), `internal/push/withdraw.go` (sends it). No op change, no client change.

Out of scope: iPhone notifications of a snoozed reminder (local notifications there). Advances no ROADMAP.md item.
