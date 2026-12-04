---
title: Push categories
summary: Choose which kinds of push a device gets, from reminders to mentions and routine notices, and give each its own sound on Android.
audience: user
section: Guides
specs: [reminders, notification-channels, native-shells]
screens: []
order: 86
---
# Push categories

<picture><source srcset="images/settings-notifications-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/settings-notifications-light.webp" alt="Settings, Notifications section with the push options for this device."></picture>

Push to a device comes in the same kinds as a [delivery channel's](notification-channels.md) events, so you can keep the ones that matter and mute the rest.

## Choose them

1. On the device, turn on [push notifications](push-notifications.md) in **Settings → Notifications → Push notifications**.
2. Below **Include task titles**, turn on the kinds you want:
   - **Reminders**: your [reminders](reminders.md). On from the start.
   - **Assigned to me**: someone else assigns you a task, for example "Ben assigned you a task".
   - **Mentions**: someone mentions you in a comment or a task's notes.
   - **Ready to start**: a task assigned to you no longer waits for another one.
   - **Completed or reopened**: someone else completes or reopens a task assigned to you.
   - **Task page replies**: a guest replies on, or completes, one of your [task pages](task-pages.md).
   - **Routine notices**: a routine's **Notify me** step.

Each device decides for itself. Everything but **Reminders** is off until you turn it on, so nothing changes for a device until you do. Clicking a notification opens its task.

## When you get one

- Never for your own changes.
- Not while your [away period](away.md) pauses reminders.
- With OpenTodo open in front, you see it in the [bell](notifications.md#the-bell) instead.
- At most one about the same task's status every five minutes, however often it's ticked and unticked.
- Except for reminders, they are best effort: one that can't be delivered right away is not sent later.

The task's title, a routine's name and its notice are in the notification when **Include task titles** is on, or, for a title, when the device has the task. A comment's text never travels. With [end-to-end encryption](e2ee.md), none of them does.

## On your phone

In the [Android app](android-app.md), turn on **Deliver instantly through UnifiedPush**, then choose the kinds below it. Each kind is its own notification category in Android's settings (**Apps → OpenTodo → Notifications**), so a mention can sound different from a reminder, or skip the lock screen. Reminders keep the category and sound they had. The app shows reminders from its own alarms, so **Reminders** is not offered there.

The iPhone app doesn't receive these kinds yet. Add a delivery channel to get them in ntfy, Pushover, Gotify or through a webhook.
