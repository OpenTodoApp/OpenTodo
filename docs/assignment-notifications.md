---
title: Choose what each device gets
summary: Turn each kind of push notification on or off per device, from reminders to assignments, mentions and routine notices.
audience: user
section: Guides
specs: [reminders, notification-channels]
screens: []
order: 86
---
# Choose what each device gets

<picture><source srcset="images/settings-notifications-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/settings-notifications-light.webp" alt="Settings, Notifications section with the push options for this device."></picture>

Each device decides which notifications it gets by push, so the laptop can show everything and the phone only reminders.

## Turn them on

1. On the device, turn on [push notifications](push-notifications.md) in **Settings → Notifications → Push notifications**.
2. Below **Include task titles**, turn on the kinds you want:
   - **Reminders**: a reminder is due.
   - **Assigned to me**: someone else assigns you a task, for example "Ben assigned you a task".
   - **Mentions**: someone mentions you in a comment or in a task's notes.
   - **Ready to start**: someone completes the last task a task of yours waits for.
   - **Completed or reopened**: someone else completes or reopens a task assigned to you.
   - **Task page replies**: a guest replies on, completes or reopens one of your [task pages](task-pages.md).
   - **Routine notices**: a [routine](routines.md)'s **Notify me** step.

**Reminders** is on until you turn it off, the others are off until you turn them on. Turning **Reminders** off on a device doesn't stop them elsewhere: they still show inside the app and on your other devices. Clicking a notification opens the task, or a routine's run.

## Changes to a shared project

In a shared project's menu, turn on **Notify me of changes**. When someone else adds, edits, completes or deletes a task there, or comments on one, the [bell](notifications.md#the-bell) shows one entry for the project, such as "Anna changed 3 tasks in Groceries", until you read it. Every device with push notifications on gets it too, a couple of minutes after the first change, with everything gathered by then: there is no switch for it here. Moving tasks around doesn't count. It's off until you turn it on, and other members don't see it.

## When you get one

Everything but reminders:

- Never for your own changes.
- Not while your [away period](away.md) pauses reminders.
- With OpenTodo open in front, you see it in the [bell](notifications.md#the-bell) instead.
- At most one about the same task, or the same task page, every five minutes, however often it's ticked and unticked.
- They are best effort: one that can't be delivered right away is not sent later.

The task's title is in the notification when that device has the task, or when **Include task titles** is on, which also adds a routine notice's name and text. A comment and a guest's name or reply are never sent. With [end-to-end encryption](e2ee.md), no title or text travels with the push.

## On your phone

In the Android app, once **Deliver instantly through UnifiedPush** is on in Settings → Notifications, the same switches appear under it and these notifications show in their own Android category, **Activity from others**, which you can silence apart from reminders. In the iPhone app, once **Deliver on time** is on in Settings → Notifications, the same switches appear under it and these notifications come with the app closed, through [the push relay](push-relay.md), which never learns what happened. Add a [delivery channel](notification-channels.md) with the same kinds to get the others in ntfy, Pushover, Gotify or through a webhook.
