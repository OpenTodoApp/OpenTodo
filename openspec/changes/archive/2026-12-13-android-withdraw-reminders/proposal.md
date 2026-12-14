## Why

`withdraw-reminder-pushes` pushes `{type:"withdraw", taskId, seriesId?}` when a task is completed, and the web app's service worker closes that task's reminder notifications. The Android app receives the same push through UnifiedPush but ignores it, so its notification stays and its Done can complete the task again (#2543).

## What Changes

- The Android shell decodes a `withdraw` message and closes the reminder notifications it shows for that task or its series (time and location reminders, an urgent alarm and its alarm screen included). It shows nothing.
- When one was closed, the shell refreshes in the background, as after a reminder push, so its schedule and widgets drop the completed task.
- Each reminder notification carries its reminder and task ids in its extras, so the shell can find it.

Out of scope: the iPhone app (APNs), and the issue's grouping or hiding of notifications.

Roadmap: none; a small addition to `native-shells`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `native-shells`: the Android shell closes a completed task's reminder notifications on a withdrawal push.

## Impact

- Android: `UnifiedPush.kt` (the message), `PushReceiver.kt` (handling it), `Reminders.kt` (ids in the extras, `Notifier.withdraw`). No server, web or op change; no new permission or dependency.
- A notification shown before this version carries no ids and stays until dismissed.
