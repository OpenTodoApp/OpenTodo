## Context

Reminder pushes are tagged `reminder:<id>` and carry `data.taskId`; the worker can find and close them with `registration.getNotifications()`. The sync engine already hands every completion to the notify sinks, but only to the assignee (`StatusChanged`).

## Decisions

- **D1. A `Completed` notify event for every completion.** Emitted next to `StatusChanged`, with the same rules for what counts as a completion (not a skipped occurrence, not a task created completed, an occurrence record is one). The push service is its only sink. Rejected: a server observer reading raw changes in `internal/push` (it would repeat those rules).
- **D2. Close by task, not by reminder.** The payload carries ids only: the task id and, for an occurrence record, its series id. The worker closes every notification with a `reminderId` whose `taskId` is one of them. Assignment, status and other category notifications stay: they report something that happened.
- **D3. Who is told.** Every user with a reminder on the task that is not deleted, not a location reminder, and was delivered in the last seven days; for an occurrence record, every such user with a live reminder on the series, because the completing batch re-arms series reminders (`delivered_at` back to null). Their subscriptions that take reminders and are not disabled get the push, the completing device included: it usually has the app in front, where a push that shows nothing costs nothing, and closing a notification it still shows is right. Rejected: skipping the completing device (its own notification would stay).
- **D4. Safari is skipped.** Safari revokes a subscription after pushes that show no notification, so `*.push.apple.com` endpoints never get a withdrawal. Chrome and Firefox allow some silent pushes for a site the person uses; the seven-day window keeps them rare.
- **D5. Topic.** With exactly one reminder the push uses that reminder's topic, so a reminder push waiting for an offline device is replaced at the push service.

## Risks

- Chrome may show "This site has been updated in the background" when a site's silent-push budget runs out. Withdrawals are one per completed task with a recently pushed reminder.
- A device whose service worker predates this change shows the generic "You have a reminder" once for a withdrawal, then updates its worker.
