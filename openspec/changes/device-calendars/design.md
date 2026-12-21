# Design

## Context

- **Calendar feeds.** `internal/calfeed` keeps `calendar_subscriptions` and their occurrences in SQLite. A worker fetches each URL subscription on a schedule and replaces its occurrences for a window of 30 days back to 365 ahead, at most 5,000 per subscription. `GET /api/v1/calendar-feeds/events` serves occurrences of URL subscriptions and connected calendars (`calendar-sync`) alike. The web app caches them per device (`web/src/lib/feed.ts`) and draws them in every calendar view, in capacity and in the assistant's free time.
- **Server data, not ops.** Subscriptions and occurrences are server data: never operations, never synced, never exported. They are a copy of something outside OpenTodo, refreshed by replacing it. This change keeps that model. An upload from a phone is one more way to refresh that copy, not a write of the user's own data. Rule 2 of `AGENTS.md` ("all data writes go through ops") is about the user's data, so it does not apply here.
- **The iPhone app.** The iOS shell hosts the web app (`ios-shell`). It talks to the page through the versioned bridge (`mobile/contract`). It runs the web app in a hidden web view during `BGAppRefreshTask` runs for about 30 seconds (`BackgroundRefresh.swift`), and the page ends the run with `backgroundDone`. The rule of `mobile/README.md` applies: the shell reads what only the system offers, and every decision and every server call belongs to the engine (the web app).
- **EventKit.** `EKEventStore.events(matching:)` over a predicate of at most four years returns occurrences with recurrences, exceptions and time zones already expanded. `EKEventStoreChanged` is posted while the app runs when any calendar changes. Reading needs full access: `requestFullAccessToEvents()` on iOS 17+ with `NSCalendarsFullAccessUsageDescription`, and `requestAccess(to: .event)` on 16.4–16.x with `NSCalendarsUsageDescription`. Write-only access cannot read.

## Goals / Non-Goals

**Goals:** a calendar the phone can read shows on every OpenTodo device; the person chooses which calendars and how much of them leaves the phone; staleness is visible, never silent; nothing in the server, the op log or the drawing code learns a second way to think about events.

**Non-Goals:** editing device events, Android and macOS readers, merging one calendar uploaded by several devices, and any update guarantee better than iOS gives a background app (see the proposal's Out of scope).

## Decisions

**D1. A device calendar is a calendar subscription with a different source.**
- A side table `calendar_device_sources` (subscription id, user, `device_id`, `device_name`, `device_calendar_id`, `busy_only`, `upload_hash`) marks a subscription as a device's, the way `calsync_calendars` marks a connected calendar. SQLite cannot add columns idempotently (see 0047), and existing rows need nothing. The API reports `source` (`url` or `device`) from it. `url` stays empty for a device row.
- `(user_id, device_id, device_calendar_id)` is unique, so adding the same calendar twice from one device returns the existing subscription.
- Device subscriptions count toward the limit of 10, appear in the same list and keep the same enable, rename, recolour and delete actions. The fetch worker selects `source = 'url'` only.
- Alternative: a new table and a new events route. Rejected: every reader (events route, cache, drawing, capacity, free time, live change signal) would need a second source. Reusing the subscription means they need none.

**D2. Occurrences are uploaded already expanded, by replacing a window.**
- `PUT /api/v1/calendar-feeds/subscriptions/{id}/occurrences` with `{deviceId, from, to, hash, truncated?, occurrences: [{uid, instance, summary?, location?, start, end, allDay, free}]}`. `start` and `end` are `{date, time?, tz?}` values as the events route serves them. It answers `200 {subscription, changed}`, so the device learns the stored hash without another request.
- The server replaces all of the subscription's occurrences with the uploaded ones in one transaction, as a fetch replaces a feed's: the window is the whole of a device calendar, so events that slid out of it do not pile up. Every occurrence must overlap the window. Then it sets `last_success_at`, `upload_hash` and `event_count`, and sends the live change signal the fetch worker already sends.
- `deviceId` in the body names the uploader. It guards against a second device of the same account overwriting the first one's copy, not against the account itself, which may change its own subscriptions anyway.
- The window is fixed by the client at 30 days before today to 90 days after. The server refuses a window wider than 130 days, more than 5,000 occurrences or a body over 2 MiB.
- EventKit has already expanded recurrences in the device's own calendar database, which is the authority for that calendar. So the server does not need to parse RRULEs again and cannot disagree with what the Calendar app shows.
- Ninety days covers Month and Quarter, the views people use for planning. Days beyond the window show nothing from device calendars, and the existing "unavailable for those days" wording covers that.
- Alternative: upload raw events with RRULEs. Rejected: EventKit does not give the original rule text for every source, and a second expansion could disagree with the phone.
- Alternative: send changes one at a time. Rejected: EventKit has no change log for third-party apps, and the whole window is a few hundred kB at most.

**D3. The upload is skipped when nothing changed.**
- The web app hashes the canonical JSON of the occurrences (sorted by start, then uid and instance) plus `busyOnly`, and compares it with the `uploadHash` the subscription reports.
- An equal hash sends nothing. A hash the server already holds answers 200 with `changed: false` and writes nothing, so a retry after a lost response is harmless.
- Most runs therefore cost one EventKit read and no request.

**D4. Busy only is decided on the device.**
- With `busyOnly`, the web app drops `summary` and `location` before hashing and uploading, and the server refuses an upload that carries them. The events route serves such occurrences without a summary, and the web app draws them as "Busy" (translated).
- The decision is in the engine, not in Swift: the shell always hands over what EventKit gives. This keeps task and event semantics out of native code and lets one test cover every platform.
- For an encrypted account, busy only starts on and the dialog says a calendar's titles would be stored unencrypted on the server, as URL subscriptions already are.

**D5. The bridge: one read method with an answer, one shell event.**
- `mobile/contract/schema/calendars.json`, `x-since: 3`, `VERSION` 2 → 3 (version 2, the quick-add reminder, shipped in 1.24.0):
  - **Capability `device-calendars`.** The web app offers the feature only when the shell lists it.
  - **Method `readDeviceCalendars {requestAccess: boolean, from, to, calendarIds[]}`.**
    - The shell asks iOS for access only when `requestAccess` is true and the status is not determined. The web app sets it only from the "Add calendars from this iPhone" action.
    - It answers the call itself (the iOS bridge replies to a message), with `{access: "full" | "denied" | "restricted" | "writeOnly" | "notDetermined", storeId, calendars: [{id, title, color, account}], occurrences: [{calendarId, uid, instance, title?, location?, start, end, allDay, free}]}`. A malformed request answers `notDetermined` with nothing else.
    - `storeId` is EventKit's `eventStoreIdentifier`, empty without full access.
    - Occurrences are returned only for the asked ids.
  - **Event `device-calendars-changed`.** The shell sends it, debounced by 5 seconds, when `EKEventStoreChanged` fires while the page is loaded.
- Arrays have `maxItems` (calendars 200, occurrences 10,000), as the contract requires.
- The shell maps EventKit to plain values:
  - `uid`: `calendarItemExternalIdentifier`, falling back to `eventIdentifier`.
  - `instance`: the occurrence's original start (`occurrenceDate`) as UTC ISO, so a moved occurrence keeps its identity.
  - `tz`: the event's `timeZone`, absent for floating events.
  - `free`: `availability == .free`.
- Alternative: the shell uploads directly. Rejected: the shell would need the session, the server's routes and the busy-only rule, and Android would build all of that again.

**D6. When the device reads and uploads.**
- The web app runs `syncDeviceCalendars()`:
  - on start and when the page becomes visible again, when the last run was over 5 minutes ago;
  - on `device-calendars-changed`;
  - in every background run, before it says `backgroundDone` (given at most 10 seconds).
- It reads the device's calendar list once to learn `storeId`, then all of this device's enabled device subscriptions in one `readDeviceCalendars` call, and uploads each one whose hash changed, one request per subscription.
- A failed upload is retried by the next trigger. Nothing is queued, because the next read replaces it anyway.
- The device knows which subscriptions are its own by `deviceId`, which is the calendar store's `storeId`, not the op log's device id: that one is new after every sign-out or "Change server", while the calendar store stays the same. The web app keeps the last `storeId` in its device meta, because without access the shell cannot name the store and D7 still has to find this device's subscriptions.

**D7. Access revoked and calendars gone.**
- When the read reports `access` other than `full`, the web app marks this device's subscriptions stopped with `stoppedReason: "device_access"` through `PATCH`. It also keeps their last events, so the day does not empty without a word.
- A ticked calendar id missing from the read stops that subscription with `"device_calendar_gone"`.
- Settings shows either reason on the row with the action delete. The dialog explains where to allow access in iPhone Settings; a button that opens them needs a bridge method and is left for later.
- A stopped subscription resumes on the next read that finds it.

**D8. Staleness.**
- The subscription's `lastSuccessAt` is the last upload. Settings shows "From <device name> · <relative time>" on each device row.
- In the calendar views, the existing "Calendars as of <time>" note also appears when an enabled device subscription with events in view has not uploaded for 12 hours. It names the oldest one's device and time.
- Twelve hours is longer than a normal night with the phone charging, so the note does not appear every morning. It is short enough that a phone left at home shows up the same day.

**D9. Where it appears.** Settings → Calendars. In the `settings-calm` layout this is the Subscriptions tab.
- Inside a shell with the capability, the panel gains one action, "Add calendars from this iPhone" ("this device" off iOS).
- It opens a dialog listing the device's calendars, grouped by account (iCloud, Google, Exchange…) with their colour. Each has a checkbox and a "Busy only" switch, and calendars already added are ticked.
- Saving creates, enables or disables the matching subscriptions and runs `syncDeviceCalendars()` at once.
- Off a shell, device rows show without the add action.
- The calendar views get no new control. Interface budget: no chrome added above a list, no task property, no sidebar destination, no scroll region (the dialog's list is its only one) and no shortcut.

## Data model impact

One new table, `calendar_device_sources`, in migration `0086`. Nothing else in the schema changes.

```sql
CREATE TABLE IF NOT EXISTS calendar_device_sources (
  subscription_id    TEXT PRIMARY KEY REFERENCES calendar_subscriptions(id) ON DELETE CASCADE,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id          TEXT NOT NULL,           -- the device's calendar store (EventKit eventStoreIdentifier)
  device_name        TEXT NOT NULL DEFAULT '',-- "iPhone", shown on the row
  device_calendar_id TEXT NOT NULL,           -- the calendar's id on that device
  busy_only          INTEGER NOT NULL DEFAULT 0,
  upload_hash        TEXT NOT NULL DEFAULT '',-- the hash of the last stored upload (D3)
  UNIQUE (user_id, device_id, device_calendar_id)
);
```

- A row here makes its `calendar_subscriptions` row a device calendar. The subscription keeps its own columns as they are: name, colour, enabled, `last_success_at`, `stopped_reason`, warnings, `event_count`. Its `url` is empty.
- Occurrences go into the existing `calendar_events` table, in the same columns a fetched feed fills: `uid`, `instance`, `summary`, `location`, start and end as date, time and zone, `all_day`, `free`, and the `start_ms`/`end_ms` the events route queries by. A busy-only calendar's rows have an empty `summary` and `location`.
- No new op type and no op schema field. The export is unchanged: subscriptions are not exported.
- Deleting a subscription deletes its side row and its occurrences (`ON DELETE CASCADE`), as today. Deleting the user deletes everything.
- Deleting a device in Settings → Devices, if that exists by then, does not delete its calendars. The person deletes them, which keeps two kinds of server data independent.

## What the server stores

For each calendar the person ticks, and nothing else:

- **Always:** the calendar's name and colour (editable), the device's name, the device's own ids for its calendar store and the calendar, whether it is busy only, when it last uploaded, and the hash of that upload.
- **Per occurrence, in the 30 days back to 90 days ahead:** start, end, time zone, all day and free/busy. Also the title and the place, unless the calendar is busy only.
- **Never:** attendees, notes, URLs, alarms, attachments, the organiser, recurrence rules, or any calendar the person did not tick. The shell does not hand these to the page (D5), so they cannot reach the server.

This is the same data, in the same tables, as a subscribed iCal feed of that calendar would store. On an encrypted account it is stored in plain text, as feeds already are, which is why busy only starts on there (D4).

## How a device calendar syncs

One device writes each device calendar; everyone else only reads it. There is no merge, so there is nothing to converge beyond "the last stored upload is the copy".

1. **Adding.** In the iPhone app's Settings dialog the person ticks a calendar. The web app creates the subscription with `POST /subscriptions {device: {id, name, calendarId}, busyOnly}` and uploads at once.
2. **Reading on the phone.** On each trigger (D6) the web app asks the shell for this device's ticked calendars over 30 days back to 90 ahead. EventKit answers with every occurrence already expanded (D2).
3. **Deciding.** The web app drops titles and places for busy only (D4), sorts, and hashes (D3). If the hash equals the subscription's `uploadHash`, it stops: no request.
4. **Uploading.** Otherwise it sends `PUT …/{id}/occurrences` with the whole window. The server checks that the subscription is a device calendar of this user and this device, then replaces all of its occurrences in one transaction, stores the hash and the time, and sends the live change signal.
5. **Showing everywhere.** Other devices see the change the way they see a refreshed feed: the live signal, or their next `GET /events`. Their device cache and drawing code do not know where the events came from.

**Offline and failures.**

- **Phone offline, or the server unreachable:** nothing is uploaded and nothing is queued. The next trigger reads the phone again and uploads the then-current window, which supersedes anything a queue would have held.
- **Other devices offline:** they show their cached events, as for any feed, with the existing "Calendars as of" note.
- **Phone off for a long time:** the server keeps serving the last upload. After 12 hours the calendar views say how old it is (D8).
- **A lost response:** the retry carries the same hash. The server answers `changed: false` and writes nothing.

**Two writers.**

- **The same calendar from two devices of one account** (an iPhone and an iPad) gives two subscriptions, one per device and each named after it. They never overwrite each other.
- **An upload from another device** to a subscription is refused with 409, because `deviceId` must match. This guards against a mix-up, not an attack: the account can change its own subscriptions anyway.
- **Sign-out on the phone** does not orphan its calendars: `device_id` is the calendar store's id, which outlives the app's session (D6).

## Size and memory

- No new Go, npm or Swift dependency. EventKit is a system framework, and the binary and image do not change measurably.
- An upload holds at most 5,000 occurrences (about 2 MiB) in memory while it is written, the same bound a fetch has.
- The web code (bridge reader, hash, dialog) is in the lazily loaded settings and shell chunks and adds nothing to the first load (`make bundle-budget`).

## Risks / Trade-offs

- **[iOS runs background refresh rarely or not at all]** (low power mode, app not used for days) → Uploads also happen on every open and foreground. Staleness is shown (D8). The proposal names the limit. `ios-push-relay`, where enabled, can wake the app sooner later, with no change here.
- **[Work data leaves the phone against an employer's policy]** → The person picks each calendar. Busy only sends no content. The dialog says where the data goes (the person's own server). Nothing is uploaded without a tick.
- **[One calendar uploaded from two devices shows twice]** → Accepted for now. Each row names its device, so the person sees why and removes one. Merging by `calendarItemExternalIdentifier` across devices is a follow-up if people ask for it.
- **[`calendarItemExternalIdentifier` changes or repeats for some sources]** (Exchange, subscribed calendars) → It is only the occurrence's identity inside one upload. The window replacement does not depend on identifiers staying the same between uploads.
- **[A big shared calendar exceeds 5,000 occurrences in 120 days]** → The web app keeps the earliest 5,000 and the subscription carries the warning `truncated`, as a fetched feed does.
- **[An older shell without the capability]** → The web app does not offer the action. Device subscriptions made elsewhere still show. A shell that lists the capability but sends an unknown `access` value reads it as not full (D7).

## Migration Plan

- The migration only creates a table, so existing subscriptions are unchanged and no backfill is needed. It is idempotent.
- Rollback: an older server ignores the new table. Its worker would try to fetch device rows with an empty URL and mark them failed, which is harmless and visible. The next upgrade clears it.
- The bridge goes up to version 3. Shells of an earlier version keep working without the feature.

## Open Questions

- Should the "Calendars as of" threshold be a per-account setting? Proposed: no, 12 hours fixed until someone asks.
- iOS 17's write-only access: if a person once granted write-only, iOS will not ask again. The dialog then explains how to allow full access in iPhone Settings. Is that wording enough, or should the app also offer the button "Open iPhone Settings" in the dialog itself? Proposed: offer it. Not in this change: it needs a bridge method that opens the app's page in iPhone Settings.
