# Design

## Context

- `internal/push` sends reminders from the scheduler (`Payload`, type `reminder`) and, as a `notify` sink, assignment and status pushes (`TaskPayload`) to subscriptions whose `notify_assigned` / `notify_status` are on (assignee-notifications D2, D3).
- `internal/channels` names the seven event types (`channels.Events`) and receives mentions, unblocked tasks, task page events and routine notices through the optional sink interfaces of `internal/notify`.
- The Android shell receives Web Push through UnifiedPush and shows only `reminder` and `test` messages, in the `reminders` channel.
- iPhone push goes through the relay, whose APNs payloads are fixed: `refresh` and `due`, the latter with `"category":"opentodo.reminder"`.

## Decisions

### D1. The categories are the delivery channels' events

`push.Categories` equals `channels.Events` (a test pins it), so Settings, the server and Android all speak of the same seven kinds, and a person who set up channels recognises them. Every push payload but the test carries `category`; for the non-reminder kinds `type` is the same name, so the web worker and the Android shell read one field.

### D2. Choices per device, stored with the subscription

The choices stay where Assigned to me and Completed or reopened already live: columns of `push_subscriptions` (`notify_reminder` default 1, `notify_mentioned`, `notify_unblocked`, `notify_page`, `notify_routine` default 0), added as late columns. Per device, not a synced preference, because each device already decides whether it gets push at all and what titles it shows; a laptop can take mentions while the phone keeps only reminders. Device state like `include_content`: never an op, never exported, removed with the subscription.

Every existing row reads Reminders on and the new kinds off, so a device that never opens the page behaves as before.

`notify` in the request keeps `assigned` and `status` as plain booleans (as posted, absent meaning off, unchanged since assignee-notifications, and the v1 surface stays additive); the new categories are optional booleans, absent keeping the stored value. So an older web app, which posts only `assigned` and `status`, and the Android shell before this change, which posts no `notify`, never turn Reminders off.

### D3. Reminders skip a device that turned them off

The scheduler skips the subscription and still records the firing as delivered once the others were attempted (a reminder with no device left to try is not retried). Delivery channels and the bell are unaffected.

### D4. New pushes reuse the assignment path

`push.Service` implements `MentionSink`, `UnblockedSink`, `PageSink` and `RoutineSink`; the sync sinks reach it for the first three, and the routine engine's `Routine` sink becomes `Multi{inbox, channels, push}`. All go through `notifyTask`: bounded senders, the away check, best effort, no retry. Content: a task's title (a routine's name) and a routine notice's text travel only under Include task titles and only when readable (not empty, not ciphertext, not the encrypted placeholder). A mention's excerpt never travels; a task page guest's name travels unless the task is encrypted, as on channels. A routine notice has no task: its push carries `ruleId`, and its Topic is the rule's.

### D5. Web notifications

The worker shows each kind in its own words ("Ben mentioned you", "A task is ready to start", "Kim replied on a task page", a routine's name or "Routine notice") in the stored language; texts are pinned to the catalogs as before. The tag is `<category>:<task or rule>`: a later push of the same kind about the same task replaces the earlier one, another kind does not (assignment pushes move from `task:<id>`). With the app in front the bell shows them instead.

### D6. Android: a channel per category

`PushCategories.channelId` maps `reminder` to the existing `reminders` channel, so the sound and importance a user already set stay, and every other category to `category-<name>` (importance default). All channels are created when the UnifiedPush registration completes, so they can be set in Android's settings before the first push. The Android settings list the categories but Reminders: its alarms show reminders whatever push carries, and the reminders channel already exists. The shell stores the choice on the phone (`shell:pushNotify`) and posts it with every registration.

### D7. iOS later

The relay protocol has two wake kinds and fixed payloads; the `due` payload already carries `aps.category` `opentodo.reminder`. Adding other kinds needs new relay kinds and a native registration of `UNNotificationCategory` values per category (`opentodo.<category>`), which needs a Mac; the payload and naming here are ready for it. Until then the iPhone app's Settings show no category switches, as before.

## Interface budget

Settings → Notifications gains up to five rows (seven category switches in place of the two assignment rows), only while push is on for the device; each is a label and a switch, no helper text. No list, sidebar, shortcut or scroll region changes.

## Data model

Five additive columns on `push_subscriptions`. No op, no field of the op schema, no export change. No dependency; no effect on image size or memory.

## Risks

- A device with Reminders off still gets in-app reminders while the app is open (intended: the switch is about push).
- More pushes per event: the same bounded senders apply; a busy server drops the excess, as for assignments.
