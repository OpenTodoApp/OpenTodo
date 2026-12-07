# Design

## D1. The categories are the channels' events, and `type` names them
A device's push categories are the delivery channels' events (`notification-channels` "Channel events"): `reminder`, `assigned`, `mentioned`, `unblocked`, `status`, `page`, `routine`. One vocabulary means one list in Settings, one set of translated labels, and a shell that maps a channel event and a push the same way.

Every push payload already has a `type`: `reminder`, `assigned`, `status` and `test`. The new pushes use the remaining category names as their `type`, so `type` is the category (a test push has none of the seven). A separate `category` field would say the same thing twice, so there is none. A shell that adds notification channels names them after `type`, and an unknown `type` from a newer server is ignored, as the Android shell already does.

## D2. Stored per subscription, merged per key
`push_subscriptions` gains `notify_reminder` (default 1), `notify_mentioned`, `notify_unblocked`, `notify_page` and `notify_routine` (default 0), next to `notify_assigned` and `notify_status` (assignee-notifications D2). These are additive columns: existing rows keep reminders on and the rest off, which is today's behaviour. They are device state like `include_content`: outside the op log and the export, removed with the subscription, never synced.

`POST /api/v1/push/subscriptions` keeps its `notify` object. `assigned` and `status` stay as they were (set as posted). The five new keys are optional: one left out keeps its stored value. That matters because an older web app re-registers with `{assigned, status}` only. Treated as a full replacement, that would turn reminders off on every device that updates the server before the app. A request without `notify` keeps all seven, as before. The v1 surface only grows: `notify.assigned` and `notify.status` keep their type, and the new keys are added as optional.

The web app stores the choice in its `meta` table as before and fills in a missing key from the defaults, so a device that stored `{assigned, status}` reads reminders as on.

## D3. The new pushes
`push.Service` is already a sync sink for assignments and status changes. It now also implements `MentionSink`, `UnblockedSink` and `PageSink`, and it is added to the routine engine's `Routine` sink next to the inbox and the channels. All of them share the assignment push's path: they are sent in the background after the change committed, only to subscriptions that opted in and aren't disabled, not during an away period that pauses reminders, best effort with no retry, and the shared pool of senders drops an event when it is full. The events already exclude the person's own changes.

A task page's guest can post several replies in a row. A page's pushes to its publisher pause for five minutes after one is sent, as a task's status pushes do. Mentions, unblocked tasks and routine notices are already bounded where they are produced (one per comment, per blocker completion, per step run).

The service worker shows them while no window of the app is visible (the bell shows them otherwise). The title is the category's label, which is already translated for the channels' event switches (`Mentions`, `Ready to start`, `Task page replies`, `Routine notices`), followed by ` · ` and the actor's name when there is one. The body is the task's title from the payload or the local store, or for a routine notice `name: text`. The tag is the task (`task:<id>`), or for a routine notice without a task, the run (`routine:<run>`). A click opens `/?task=<id>`, or the run (`/routines/<rule>?run=<run>`), the way the bell opens it. Sentences such as "Ben mentioned you" would need eleven new translations in the worker and the catalog. The category's label says the same with words we already have.

## D4. What a payload may carry
Unchanged for reminders. For the others: `type`, `taskId`, `actorName` (never an address), `completed` for status and task-page completions, and for a routine notice `ruleId` and `runId`. With **Include task titles** the payload also carries `title` (the task's title, or the routine's name) and, for a routine notice, `text`, each at most 200 characters. They are left out when either value is ciphertext or the placeholder, and for every push of an account with end-to-end encryption: the server checks the account's key record before sending, as the reminder scheduler does (push-due-date D3). A comment's text, a guest's name and reply, and a task's description are never pushed.

## D5. Reminders off on a device
The reminder scheduler skips a subscription with `reminder` off, the way it skips a disabled one. A firing is recorded as delivered once, whether or not any device took it (`reminders` "Push delivery"), so turning reminders off on every device doesn't make the server retry, and channels still receive it (`notification-channels` "Reminders through channels").

## D6. Shells (follow-up)
The Android app parses a decrypted UnifiedPush message by `type` and shows `reminder` and `test` (shell-push). It keeps ignoring the new types until a follow-up adds them with one notification channel per category, named with the category's label in the phone's language, plus the category switches in its own settings. The bridge needs no change for that: the shell receives the same payloads. The iPhone app receives only the relay's wake-ups, whose payloads are fixed (ios-push-relay D5), so iOS categories wait for a relay change.

## Data model and size
No op, field or route change. Five additive columns on a device-state table. The push payload's `type` gains four values, and pushes gain optional `ruleId`, `runId` and `text`. No dependency, about a kilobyte in the service worker, no effect on image size. Memory: one more entry per page in the existing cooldown table, bounded at 10,000 entries.

## Interface budget
Settings → Notifications gains five switch rows in a settings card (the first two of seven exist today), shown only while push is on for the device. No list screen, sidebar destination or shortcut changes.
