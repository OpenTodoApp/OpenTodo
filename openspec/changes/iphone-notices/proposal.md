## Why

The iPhone app shows reminders only. A person on iPhone never learns that a colleague assigned them a task, mentioned them or changed a shared project until they open the app, while a browser and the Android app (with UnifiedPush) offer those kinds per device. Users asked for it (GitHub issues #1377 and #4216); the maintainer called the gap unacceptable on 31 December 2026.

## What Changes

- The push relay gets a third wake kind, `notice`: a generic alert built by the relay from the kind alone, counted per device apart from `due` wakes (12 an hour, 60 a day), so notices never take a reminder's room. The relay learns only that a notice went to a device at a time, never which kind, for whom or about what.
- Each iPhone registration keeps the same kinds a Web Push subscription has (reminders on, the rest off). An event of a chosen kind, and a followed shared project's changes, are kept on the user's server for that iPhone (a day at most, 20 at most) and woken with one notice wake per moment.
- The notification extension fetches what happened from the user's own server with the device's due token (`GET /api/v1/push/apple/notices`) and shows the newest, as a browser does: "Kim assigned you a task" with the title only when the device includes titles and the account is not end-to-end encrypted. A tap opens the task.
- Settings → Notifications in the iPhone app lists the kinds under **Deliver on time**, as the Android app does under UnifiedPush (`PUT /api/v1/push/apple/{id}/notify`).
- No new environment variable, no op change. An older relay refuses the kind: the server holds notices for a while and reminders are untouched.

Out of scope: notices without the relay (the app is closed, only Apple can wake it); a notice's own actions (Done, Snooze); badges for notices; a per-project choice on the iPhone beyond what the account already has.

ROADMAP: advances "Native apps" (notification parity between platforms).

## Capabilities

### New Capabilities

### Modified Capabilities

- `native-shells`: notices other than reminders reach a closed iPhone app.
- `push-relay`: the `notice` kind and its limits.

## Impact

- `internal/pushrelay` (kind, payload, limits, PROTOCOL.md), `internal/push` (notice queue and wake, kinds per registration), `internal/httpapi` (two routes), migration `0095_apple_notices.sql`, the web app's Settings → Notifications on iPhone, the iOS notification extension and its strings.
- The project's relay at push.open-todo.app must be deployed from the release that has this change.
