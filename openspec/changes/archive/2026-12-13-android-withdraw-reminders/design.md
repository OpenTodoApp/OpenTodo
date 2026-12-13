## Context

A reminder notification's Android id is the hash of its reminder id; it is posted without a tag. The withdrawal names the task (and the series of a completed occurrence), not the reminder, so the shell must find notifications by task.

## Decisions

- **D1. Ids in the notification's extras.** Every reminder notification (time, urgent, location) carries `app.opentodo.reminderId` and `app.opentodo.taskId`; a withdrawal walks `NotificationManager.activeNotifications` (API 23, below the app's minimum) and cancels those whose task is named. Rejected: a stored map from task to notification (it goes stale when the user dismisses one), and posting with a tag (every existing `cancel(id)` would miss it).
- **D2. Location reminders close too.** The server only withdraws for time reminders, but once the push arrives any reminder notification of the completed task is out of date, and its Done would complete the task again.
- **D3. Refresh only when something closed.** A background run then syncs the completion, so a later alarm of that task in the phone's schedule and the widgets follow. A withdrawal that closes nothing (the completing phone itself, usually) costs no run.

## Risks

- A notification shown by an older version has no ids and stays until dismissed: only for the first days after an update.
