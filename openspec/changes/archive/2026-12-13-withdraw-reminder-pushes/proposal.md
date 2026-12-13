## Why

A reminder is pushed to every device of its owner. When the task is completed on one device, or by another member of a shared project, the notification stays on the others, and a tap on its Done can complete the task again (#2543).

## What Changes

- When a task is completed, the server pushes `{type:"withdraw", taskId, seriesId?}` to the devices that take reminders of every user who has a reminder on it that was pushed in the last seven days (for a completed occurrence of a repeating task: any reminder on its series).
- The web app's service worker closes its reminder notifications for that task (or its series) and shows nothing.
- A Safari push subscription (`*.push.apple.com`) is not sent a withdrawal: Safari revokes a subscription after pushes that show nothing.
- With one reminder, the withdrawal takes its push topic, so a reminder push still waiting at the push service for an offline device is replaced and never shown.

Out of scope: the native Android and iPhone apps (their pushes ignore the new type; Refs #2543 for them), withdrawing on reopening, deletion or dismissal, and grouping or hiding notifications.

Roadmap: none; a small addition to `reminders`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `reminders`: a completed task's reminder notifications are withdrawn from the user's web devices.

## Impact

- Server: `internal/notify` (a `Completed` event and `CompletedSink`), `internal/sync/status.go` (emits it for every completion), `internal/push/withdraw.go` (the sink). No new op field, no migration, no new environment variable.
- Web: `web/src/push-sw.js` (the `withdraw` branch).
- An outdated service worker that receives a withdrawal shows its generic "You have a reminder" once; the browser updates the worker after that push.
