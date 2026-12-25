## Why

The Android app shows a push only when it is a reminder: a decrypted push of any other kind is dropped (`UnifiedPush.message`), and the app subscribes with the server's default choice, reminders only. So someone who shares tasks with their partner on Android never hears "Ben assigned you a task", a mention or a shared project's changes with the app closed, though the server already sends these to browsers. A user who moved from Todoist calls this their top priority. It is a bug in existing notifications, not a new feature.

## What Changes

- With delivery through UnifiedPush on, Settings → Notifications in the Android app offers the same per-device kinds a browser offers: Assigned to me, Mentions, Ready to start, Completed or reopened, Task page replies, Routine notices. Off until turned on, like a browser's; reminders stay on. The device's subscription carries them (`notify`), and changing one re-subscribes it.
- The Android app shows these pushes, and shared project changes (`shared-list-alerts`), as notifications on a channel of their own, "Activity from others", worded like the browser's: who acted, and the task's or project's title when the push carries it. A tap opens the task, the project or the routine's run.

## Out of scope

- The iPhone app (no push without the paused relay, #1377).
- Reading titles from the web app's local store in the background: a push without titles shows the generic text.
- Notification actions (reply, complete) on these notifications.

No new environment variable, no op field, no **BREAKING** change; the bridge contract is unchanged (the shell already hands over pushes it decrypts). It fixes "Push delivery setting in the Android app" and "Assignment and status pushes" of `reminders`; ROADMAP.md is unchanged.
