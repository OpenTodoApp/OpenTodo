## Context

The Android app registers with a UnifiedPush distributor and the web app subscribes that endpoint on the server like a browser (`shell-push`). The server already filters every push by the subscription's per-device kinds (`push-categories`) and its titles option. The shell decrypts a message and acts on `reminder`, `test` and `withdraw`; everything else is dropped.

## Decisions

### D1. The kinds are the browser's, chosen in the web app
The web app keeps the device's kinds in its meta (`shell:pushNotify`), default reminders only, and posts them as `notify` with the subscription, as `lib/push.ts` does in a browser. Changing a switch re-posts the subscription (the server upserts per device). The rows reuse the browser's labels (`CHANNEL_EVENTS` without reminders, which stay on). They show only while push delivery is on: without it the phone gets nothing by push anyway.

### D2. The shell renders, it does not decide
Kotlin parses the payload into a message (type, actor's name, completed, task, project, routine run, title, text, titles, count) and builds the notification text from its own strings, as the service worker does: "Ben assigned you a task", "Ben completed a task", "Mentions · Ben", "Ready to start · Ben", "Task page replies", "Routine notices", and for a shared project its name as the title with "Ben: Milk, Bread +1" or "Ben changed this project". No task rule lives in the shell: which pushes arrive is the server's and the device's choice. Ids and texts are length-checked; an unknown type is still dropped.

### D3. One channel, one notification per subject
A channel "Activity from others" (default importance), separate from reminders so a person can silence it alone in Android's settings. The notification id comes from the subject (`task:<id>`, `project:<id>`, `routine:<run>`), so a newer push about the same task or project replaces the older one, as the browser's tag does. A tap opens `/?task=<id>`, `/project/<id>` or `/routines/<rule>?run=<run>` through the app's existing `opentodo-open:` intent. Without titles (device option off, or an encrypted account) the body is empty, or the generic project line.

## Risks

- PR 3616 touches the same settings card and strings files: the rows are added after the push row and the strings after the test strings, away from its hunks.
- No new permission: notifications are already allowed for reminders; with them refused nothing is shown.
