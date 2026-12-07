# Proposal

## Why

GitHub issue [#2386](https://github.com/OpenTodoApp/OpenTodo/issues/2386). Delivery channels already split notifications by event (Reminders, Assigned to me, Mentions, Ready to start, Completed or reopened, Task page replies, Routine notices). Push to a device doesn't. A device gets reminders, and may opt in to assignment and status pushes, and that's all. Mentions, tasks that became ready to start, guest replies on task pages and a routine's **Notify me** never reach a device, and a device can't turn reminders off while keeping the rest. Nothing in a push says what kind it is in terms a phone could map to its own notification settings: an Android notification channel or an iOS notification category.

## What Changes

- **Seven push categories per device**, named as the delivery channels name their events: `reminder`, `assigned`, `mentioned`, `unblocked`, `status`, `page`, `routine`. Each device keeps its own choice with its push subscription. A new device gets reminders only, which is what every device gets today, so nothing changes for anyone who doesn't open the settings. A device that already opted in to assignment or status pushes keeps them.
- **Every push names its category** in the payload's existing `type`, which already reads `reminder`, `assigned` or `status`. The four new kinds of push use the other category names, so a shell can map `type` to an Android channel or an iOS category without a second field.
- **Four new pushes**, each sent only to the devices that opted in, after the change committed, never for the person's own change and not during an away period that pauses reminders (as assignment pushes are):
  - `mentioned`: someone mentioned the person in a comment or a task's notes.
  - `unblocked`: someone completed the last open blocker of a task assigned to the person.
  - `page`: a guest replied on, completed or reopened one of the person's task pages.
  - `routine`: a routine's **Notify me** step.
- **Payloads stay as content-free as today.** They carry ids, the actor's name (never an email address) and a completion flag. The task's title, and for a routine notice the routine's name and the notice's text, come only with the device's **Include task titles**, and never for an end-to-end encrypted account. A comment, a guest's name or reply and a task's description are never pushed. The iPhone relay's payloads (ios-push-relay) do not change: they stay fixed, and only reminders use the relay.
- **Settings → Notifications** lists one switch per category under the device's push switch, in the channels' order. Reminders lead and are on by default; the existing **Assigned to me** and **Completed or reopened** become two rows of that list.
- **The browser's service worker** shows the new pushes titled with the category (and who acted), with the task's title or the routine's text as the body. A click opens the task, or the routine's run.
- **API.** `POST /api/v1/push/subscriptions` takes the extra categories in `notify`. A category that the request leaves out keeps its stored value, so an app that knows only `assigned` and `status` leaves reminders on.

Not **BREAKING**: no op field changes, no new environment variable, no new route. The subscription's `notify` object gains five optional keys, and the push payloads gain new `type` values that older clients ignore.

## Out of scope (follow-ups)

- **Android notification channels per category** (the issue's point 2). The Android shell shows only `reminder` and `test` pushes from UnifiedPush and ignores the rest. Showing the other types, one channel per category (channel id = category), and the category switches in its settings need Kotlin work and translated channel names. This change fixes the contract the shell will read.
- **iOS notification categories.** The iPhone app only receives the relay's reminder wake-ups. Other categories through the relay need a relay protocol change and are a decision for the relay's owner.
- **Choosing a delivery channel per category** (the issue's point 5).
- Urgent reminders stay a property of a reminder (`reminders` "Urgent reminders"); nothing changes there.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `reminders`: push categories per device, the new pushes, and the reminder push going only to devices with reminders on.

## Impact

- **Server:** `internal/push` (`Notify` grows to seven categories, the new sinks, the reminder scheduler skips a device with reminders off), five additive columns on `push_subscriptions` (`internal/store/columns.go`), the routine notice also reaches push (`internal/tenant/services`). `docs/openapi.json` and the v1 surface gain the new keys.
- **Web:** `web/src/lib/push.ts`, `web/src/lib/types.ts`, `web/src/app/NotificationsSettings.tsx`, `web/src/lib/settingsCopy.ts`, `web/src/push-sw.js`. No new message to translate: the rows and the notification titles reuse the channels' event names.
- **Docs:** `docs/push-notifications.md`, `docs/assignment-notifications.md`, `docs/api.md`.
- No dependency.
