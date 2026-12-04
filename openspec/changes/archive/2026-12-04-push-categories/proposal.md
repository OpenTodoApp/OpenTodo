# Proposal

## Why

Issue #2386. Delivery channels let each event type be switched on or off (Reminders, Assigned to me, Mentions, Ready to start, Completed or reopened, Task page replies, Routine notices), but push to a device has no such split. A browser device can only add Assigned to me and Completed or reopened, mentions, unblocked tasks, task page replies and routine notices never reach a device at all, and on Android every push shares one notification channel, so the phone's own settings cannot give a due reminder a different sound, importance or lock-screen rule from a routine notice.

## What Changes

- **Categories**: device push uses the delivery channels' event names as its categories: `reminder`, `assigned`, `mentioned`, `unblocked`, `status`, `page`, `routine`. Every push but the test carries its category (`category` in the payload).
- **New pushes**: the server also pushes mentions, ready-to-start, task page replies and completions, and a routine's Notify me step to the devices that turned that category on, with the rules assignment pushes already follow (after commit, never for one's own change, not while away, best effort, titles only under Include task titles, nothing encrypted, never a comment's text).
- **Per-device choices**: a push subscription stores one switch per category. Reminders are on and every other category off for a new device and for every existing one, so nothing changes for anyone who does not open the page. `POST /api/v1/push/subscriptions` takes the new categories in `notify`; one left out keeps its stored value, so an older client that posts only `assigned` and `status` leaves Reminders on. Reminders skip a device that turned them off.
- **Settings → Notifications**: one switch per category, in the delivery channels' order, while push is on for the device. The Android app offers the same list below "Deliver instantly through UnifiedPush", without Reminders, which its alarms show.
- **Web notifications** show each category in its own words, tagged by category and subject, so a mention does not replace an assignment notice about the same task.
- **Android**: one notification channel per category, created when push is registered; the payload's category picks the channel. Reminders keep the existing `reminders` channel, so a sound already chosen stays.
- **iOS**: the relay's fixed reminder payload already carries `aps.category` `opentodo.reminder`; no other category travels through the relay yet.

Out of scope:
- Native registration of categories in the iPhone app (needs a Mac; the relay's protocol carries only reminder wakes).
- Item 5 of the issue: routing a category to one chosen delivery channel.
- Urgent reminders (#2023) stay a setting of Reminders; nothing about them changes.
- No op, no synced field, no export change: the choices are device state, stored with the push subscription.

Advances the ROADMAP's notifications work; no ROADMAP item of its own. No new environment variable, nothing **BREAKING**.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reminders`: "Assignment and status pushes" becomes part of "Push categories"; a new requirement for the categories, their choices and payloads.
- `native-shells`: the Android app's channels per category and the category switches.
