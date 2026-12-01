---
title: App icon badge
summary: The number of today's open tasks on the installed app's icon or the iPhone app's, where it works, why iPhone and iPad need notifications, and how it updates while the app is closed.
audience: user
section: Guides
specs: [app-icon-badge]
screens: [app-icon-badge]
order: 87
---
# App icon badge

<picture><source srcset="images/mobile-today-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/mobile-today-light.webp" alt="OpenTodo installed on a phone, showing the Today list whose open tasks the icon badge counts."></picture>

Where the system supports it, the installed app's icon shows how many of today's tasks are still open. It is the same number as **Today** in the sidebar: overdue tasks, tasks due or started today and deadlines that have come, all of them, not only the places your [Today limit](today-limit.md) leaves.

Completing, adding, deleting or rescheduling a task changes the number at once, and so do changes that sync in from your other devices. When nothing is left for today, the badge goes away.

## Where it works

- The app added to the home screen on iPhone and iPad, with iOS or iPadOS 16.4 or later ([Install on your phone](install-phone.md#iphone-and-ipad)).
- Apps installed from Chrome or Edge on a computer or on Android ([Installing the app](install-app.md)).
- The [iPhone and iPad app](ios-app.md) from the App Store, with iOS 16.4 or later.

The [Android app](android-app.md) has no badge of its own: Android launchers draw a dot, or on some a number, for the app's notifications.

**Count** under **Settings → Notifications → App icon badge** chooses what the badge counts: **Today** (the default, as above), **Earlier** (only the tasks in Today's Earlier group: due on an earlier day, or with a deadline that has passed) or **Off**. It only appears on a device that can show badges and applies to this device only. Off, or signing out, removes the badge.

## On iPhone and iPad

iOS shows the badge only once notifications are allowed for the app. Turn on **Enable notifications on this device** in the same settings page and allow notifications when asked ([Push notifications](push-notifications.md)).

In the iPhone app, nothing asks for the badge itself: the app asks to allow notifications when your first reminder is there, or when you tap **Send a test notification**, and the badge appears from then on. The count, the **Count** choice and Off are the same as in the installed app. While an [encrypted account](e2ee.md) is locked the badge keeps its number, since it holds counts and dates only, never task names.

## While the app is closed

Nothing on a phone can run a web app on a schedule, so the badge keeps its last number until you open the app again, or until a reminder push arrives. While it runs, the app keeps the counts of the next seven days as this device sees them; when a push arrives, the badge takes the count for the current day. A task due today that is still open is counted as overdue tomorrow, so a morning reminder brings the right number.

Changes made on another device while the app was closed show the next time you open it. The iPhone app has no push; it updates the badge whenever iOS lets it refresh in the background (about hourly, when iOS decides) and when you open it. Nothing runs at the day start while the app is closed, so the new day's number shows when you open the app or at the next background refresh after the day turns. The push itself carries no count and nothing else new, so [end-to-end encryption](e2ee.md) and what a push contains are unchanged.
