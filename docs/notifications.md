---
title: Notifications
summary: The bell for assignments, mentions and tasks ready to start, reminder pop-ups inside the app, and push notifications on each device when the app is closed.
audience: user
section: Guides
specs: [task-assignment]
screens: []
order: 84
card: notifications
---
# Notifications

<picture><source srcset="images/notifications-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/notifications-light.webp" alt="The notifications list open under the bell: Sam Rivera mentioned you on a task, and Sam Rivera assigned you a task."></picture>

OpenTodo tells you about four things: a task someone assigned to you, a comment that mentions you, a task of yours that is ready to start, and reminders you set. Nothing from outside your server.

## The bell

The bell at the bottom of the sidebar, there from your first notification, shows a dot while something new is unread; a screen reader hears how many:

- **assigned you**: someone assigned you a task in a shared project,
- **mentioned you**: someone wrote `@your name` in a comment,
- **failed**: one of your [routines](routines.md) failed; once a day per routine, with a count, and it opens the run,
- **is ready to start**: someone completed the last task that a task assigned to you was [waiting for](tasks-and-projects.md#wait-for-another-task), for example "Sam completed Confirm dates: Book flights is ready to start". It's in the bell only, not sent as a push notification.

Select an entry to open the task. Opening it, or **Mark all as read**, marks it read. You don't get notified about your own actions.

To hear about assignments with OpenTodo closed, see [Assignment notifications](assignment-notifications.md).

## Reminders inside the app

While OpenTodo is open, a reminder appears when it's due, as a line at the foot of the page on a computer or in the corner on a touch screen, with **Snooze** (10 minutes, 1 hour, tomorrow 09:00, **Until…**) and **Dismiss**. It needs no permission or connection. Press <kbd>Esc</kbd> to dismiss it.

If the OpenTodo tab is in the background and your browser allows notifications for it, you get a system notification instead.

To hide them on one device, turn off **Reminders in the app** in **Settings → Notifications → Reminders** there; push still arrives.

How to add reminders is covered in [Recurring tasks and reminders](recurring-and-reminders.md#add-a-reminder).

## Get reminders when the app is closed

Push notifications deliver reminders even when OpenTodo isn't open, and each device decides for itself: open **Settings → Notifications → Push notifications** on the device, turn on **Enable notifications on this device**, allow notifications when the browser asks, then select **Send test notification**. Repeat it on each device. The full steps are in [Push notifications](push-notifications.md).

### Check that it works

Below the options, **Delivery check** lists everything push needs on this device, with a fix next to each problem, and the test notification reports whether this device received it. Every step and result is explained in [Check that push works](push-delivery-check.md).

### On iPhone and iPad

Push needs iOS or iPadOS 16.4 or later and only works in the installed app, opened from the home screen. See [On iPhone and iPad](push-notifications.md#on-iphone-and-ipad).

### Privacy

A push message contains only an id and a time, encrypted so the push service can't read it; the title travels with it only when you turn on **Include task titles**. See [Privacy](push-notifications.md#privacy).

### Language

A notification's text (**Today 14:00**, **Snooze 10 min**, **Dismiss**, the test message) follows your [interface language](language.md) and formats, read on the device from your synced preferences. A device that has not synced them yet writes English.

## A weekly digest by email

Besides reminders, you can get one email a week with last week's numbers and what needs attention. Turn it on in **Settings → Notifications → Weekly digest**; see [Statistics and the weekly digest](statistics.md#weekly-digest-by-email). It counts days from your [day start](dates-and-times.md#when-a-day-ends), like the Statistics screen.

## When notifications don't arrive

Notifications blocked for the site, push switched off on the server, a browser without push, a test that is accepted but not received, a phone holding notifications back, or a development build: each has a fix in [When notifications don't arrive](push-notifications.md#when-notifications-dont-arrive). More fixes in [Troubleshooting](troubleshooting.md).
