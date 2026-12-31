## Context

`ios-push-relay` wakes a closed iPhone for reminders: `refresh` (background) and `due` (an alert the notification extension fills in from the user's server). Browsers and the Android app get assignment, mention, ready-to-start, task page, status and routine pushes per device (`assignee-notifications`, `push-categories`, `android-push-kinds`) and shared projects' changes (`shared-list-alerts`).

## Decisions

### D1. A generic `notice` kind with its own limits

The maintainer chose it (Factory OT-1788, by delegation, 31 Dec 2026) over reusing `due` (which would share 4 an hour with reminders) and over one kind per event (which tells the relay more than it needs). The relay builds `{"aps":{"alert":{"title-loc-key":"PUSH_NOTICE_TITLE","loc-key":"PUSH_NOTICE_BODY"},"mutable-content":1,"sound":"default","category":"opentodo.notice"},"v":1}`, priority 10, expiring in an hour. Per device: 12 an hour, 60 a day, in counters of their own; the address and instance limits are shared as before. The protocol version stays 1: a wake is the same request with another kind.

### D2. Kinds per registration

`apple_device_notices` (side table, 0095) keeps the registration's `notify` JSON (`DefaultNotify`: reminders only) and the notice wake's queue: `pending_notice_at`, `notice_after`, `notice_held`, `notice_sent`. A renewal keeps the kinds and the counters. `PUT /api/v1/push/apple/{id}/notify` takes the same patch as a Web Push subscription (session, own registration only, no relay contact). With every kind off, waiting notices are deleted.

### D3. What is kept and fetched

The push service's notify sink, after the browser sends, hands the same payload (a `TaskPayload` or a `ListPayload`, its texts made readable or empty) to `Apple.Notice`, unless the user is away. For each live registration that chose the kind and whose handle the relay has not refused, one row goes into `apple_notices` (payload, time); a device keeps 20 at most and a day at most. The first one queues a wake 3 s later, so the events of one moment share it.

`GET /api/v1/push/apple/notices` (public, the device's due token, 60 an hour per device, 403 while the owner's switch is off) answers the newest 5 and how many `more`, and deletes everything it read. Titles and texts are left out unless the device includes titles and the account is not end-to-end encrypted. A notice about a task the user can no longer read, or a project they left, is dropped.

### D4. Sending

`SendWakes` sends a device's due wake first, then its notice wake, then its refresh. The notice wake is taken off the queue before it goes, so a notice kept meanwhile queues the next. It stays under the caps without asking the relay; a `429` holds notices for its Retry-After; a failure is tried again 30 s later for up to an hour; a `400` from a relay that does not know the kind holds notices 6 hours without counting as a failure of the device, so reminders are not affected.

### D5. The extension

`DueNotices` (shared by the app and the extension) fetches the notices with the due token, never follows a redirect, and shows the newest as the service worker does ("Kim assigned you a task", "Mentions · Kim", the project's name for its changes), with "And N more" for the rest, and `userInfo.task` so a tap opens the task. Nothing fetched: the generic text.

## Data model

Two side tables, additive. No op, no synced field. Nothing is exported: notices are a day's delivery state.

## Size and memory

No dependency. Per registration a few rows of at most a day.

## Risks

- A notice wake reveals to the relay that something other than a reminder happened for a device at a time. Accepted (D1), and stated in `docs/push-relay.md`.
- The notices route is public by design, like the due route; it answers only to a due token and is rate limited per device and per failed address.
