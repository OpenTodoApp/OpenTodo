---
title: Reminders reference
summary: How relative, deadline and absolute reminders fire, web push and its privacy, snooze, shared projects, archived projects and the Trash.
audience: user
section: Reference
specs: [reminders]
screens: []
order: 40
---
# Reminders reference

A task can carry any number of reminders (OpenSpec change `reminders`). Open a task, then use the **Reminders** section of the detail panel.

You can also type reminders in quick add: `Dentist tomorrow at 15:00 remind me 30 min before` (see [Repeat and remind](quick-add.md#repeat-and-remind)). Or tap the bell in quick add for the usual ones.

- **Relative** reminders fire a number of minutes before or after the task's due time ("30 minutes before"). A task with a date but no time counts as due at 09:00. A task whose time is fixed to a time zone fires relative to that exact instant, wherever your devices are. Otherwise the time follows you: when your phone or computer moves to another time zone, its reminders for 09:00 move to 09:00 there, once the app has run in the new zone (on Android it starts itself when the zone changes). A reminder you snoozed, and an absolute reminder, keep their moment. When the due date or time changes, on any device or through the API, the reminder moves with it; recurring tasks carry their relative reminders to the next occurrence. A subtask without a due date counts from the nearest task above it that has one, and moves when that date moves; the task panel names that task. With no due date on the task or above it, a relative reminder is kept but does not fire.
- **Deadline** reminders fire a number of minutes before or after 09:00 on the task's [deadline](tasks-and-projects.md#deadlines) ("1 day before the deadline"), in your device's time zone. They follow the deadline when it changes, on any device or through the API, and never move with the due date. A subtask without a deadline counts from the nearest deadline above it. Without a deadline on the task or above it, the reminder is kept but does not fire. A device on an older version leaves them untouched.
- **Absolute** reminders fire at a moment you pick and never move with the due date. They work on undated tasks and are shown in each device's local time.

## Default reminders

**Settings → Notifications → Reminders** holds two synced preferences, one for tasks with a time and one for tasks with a date only (counted from 09:00). When a write gives a task that had no due date a due date, the device (or, for agents and REST calls that ask for it, the server) adds one ordinary relative reminder with the matching default in the same batch, unless the task is completed, deleted or a habit, already has a live relative reminder, gets one in the same write, or already had its default reminder. The reminder's id is derived from your account and the task, so two devices scheduling the same task offline end with one reminder, and a default reminder you deleted is not added again. A task whose due switches between a date only and a time takes the other default while its default reminder is unchanged; if the old kind had no default and the task has no default reminder (a day, then a time, set in two steps), the switch adds the new kind's default as a new due would. Undo, redo, restoring a version and restoring from the Trash never add one; Undo removes the one it added. The importer adds it to dated tasks from other apps (past times dismissed), and `POST /api/v1/import/jobs/{id}/reminders` adds it to an earlier import's tasks that never had a reminder. See [Task reminders](default-reminders.md) and the [API](api.md#default-reminders).

## Shared projects

Reminders are personal. On a task in a shared project your reminders are yours alone: other members never see or receive them, and you can add them with any role, viewer included. When someone else moves the task, your relative reminders follow as soon as one of your devices syncs.

## Delivery

**In the app.** While the app is open, a reminder whose time has come appears at once (<kbd>Esc</kbd> dismisses it). On a computer, from 768 px wide with a mouse or trackpad, it is one line at the foot of the page with **Done** (<kbd>D</kbd>), **1 hour** (<kbd>H</kbd>), a menu with the other snoozes, and **Dismiss**. On a touch screen or in a narrow window it is a notification in the corner whose snooze choices are behind one **Snooze** button, and one reminder shows at a time, with the number of the others; the next one follows your answer. This needs no network and no permission, and is skipped for completed or deleted tasks. When the tab is in the background and the browser allows notifications, a system notification is shown instead.

**Web push.** In **Settings → Notifications** each device can enable push so reminders arrive while the app is closed. Enabling asks for the browser permission and registers the device with the server; disabling or signing out removes it. The server sends each reminder at its firing time, once per firing time, to every enabled device of the reminder's owner (reminders are personal), then records the delivery on the reminder (an op by device `server`) so all devices know it fired. A reminder that falls due on a completed task is not sent; the server records it as dismissed instead (also an op by device `server`), so it is not checked again. Reopening the task does not bring that firing back; set a new time or snooze it to be reminded again. System notifications offer **Done**, **Snooze 10 min** and **Dismiss** (a browser that shows only two buttons, like Chrome, shows **Done** and **Snooze 10 min**); these work offline and are uploaded on the next sync. Completing the task, or snoozing or dismissing the reminder, on one device closes its notification on your other devices. A notification is titled with the task, and its body says when the task is due in the words a task row uses, as of the day it fires: **Today 14:00**, **Tomorrow**, the weekday within a week, else the date (a habit's tiny version takes the body instead, and a task without a due date says **Reminder**). Its text and the due date are written in the account's [interface language](language.md) and date and time formats, which the service worker reads from the synced preferences row on the device (English when there is none). The mobile apps show the same body. If the app is focused when a push arrives, the reminder is shown in the app only.

**Privacy.** A push payload carries only the reminder id, the task id and the firing time, encrypted end to end (RFC 8291) so the push service cannot read it. The device shows the title and the due from its own copy of the task. Enable **Include task titles** if a device should be able to show them before it has synced the task: the payload then carries the title and the due; the description is never sent.

## Trash and archived projects

A reminder does not fire, in the app, by push, through a notification channel or as a notification the mobile app scheduled, while its task, or a task above it, is in the Trash, or while the task's project, or any project above it, is in the Trash or archived. It is not marked as delivered either, so restoring the task or the project, or unarchiving the project, brings it back: a reminder whose time is still ahead fires on time, and one whose time passed meanwhile is delivered once, late, on the next check (the same rule as for reminders that fell due while the server was down). Dismiss or snooze it if you no longer need it. Purging the task from the Trash removes its reminders.

## Done from a notification

**Done** on a reminder's notification completes the task exactly as ticking it in the app does: a repeating task records today's occurrence and moves to its next one, open subtasks complete, a timer running on it stops, and its reminders stop firing. In the [Android app](android-app.md) nothing opens; the app applies it in the background. In the browser the service worker can't run the app's completion itself (a repeating task's next date, and the encryption of an [end-to-end encrypted](e2ee.md) account, happen in the app), so it hands Done to an open tab of the app, which completes the task where it is; with no tab open, the app opens, completes the task and shows Today. Offline the task is completed on the device and the change goes out with the next sync. [Delivery channels](notification-channels.md) (ntfy, Pushover, Gotify, webhooks) have no Done button: it would need a credential inside the message. Their link opens the task.

## Snooze and dismiss

Snoozing sets a new firing time (in 10 minutes, in an hour, or tomorrow at 09:00) and the reminder fires again, also by push. Dismissing silences the current firing. Both are ordinary synced edits: when one device dismisses and another later snoozes the same reminder, the later edit wins on every device.

## Urgent reminders

For something you must not miss, open a reminder's menu and choose **Urgent**: the reminder shows an alarm clock instead of a bell. In the [iOS app](ios-app.md#urgent-reminders) on iOS 26 or later and in the [Android app](android-app.md#urgent-reminders) it rings as an alarm, over silent mode, until you answer it. Everywhere else (the browser, older iOS) it fires as an ordinary reminder. The flag syncs, so a reminder marked urgent on your computer rings on your phone. Choose **Urgent** again to turn it off. Location reminders have no urgent mode.

## End-to-end encryption

For an account with [end-to-end encryption](e2ee.md) the server never puts a title or a due in a push, even for devices that opted in to titles: it cannot read it, and ciphertext would be useless. A browser's notification and the in-app reminder toasts show both from the device's own decrypted copy. In the Android and iPhone apps a notification only says that there is a reminder, until you turn on **Settings → Notifications → Push notifications → Show decrypted task titles** on that phone; the names can then show on its lock screen, and the server still gets none of them.

## For operators

Nothing to configure. The VAPID key pair is generated on first use at `<data>/push_vapid.pem` and travels with backup archives. `OPENTODO_PUSH=off` turns push off entirely (routes answer 404, no outbound requests); in-app reminders keep working. Push requires the app to be served over https (`OPENTODO_BASE_URL`), as browsers only allow push subscriptions on secure origins. The push service gets your server's address as its contact, or the project's address when that is a private name such as `todo.internal` or `nas.lan`, which Apple refuses. See [self-hosting](self-hosting/docker.md#reminders-and-web-push) and [API](api.md#reminders-and-push).
