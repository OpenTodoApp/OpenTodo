# Design: tasks that follow a calendar event

## Context

The server caches the occurrences of every subscribed calendar (`calendar-feeds`) and every calendar a connection reads (`calendar-sync`) in `calendar_events`, keyed by `(subscription_id, uid, instance)`, and serves them with an `id` = hash(subscription, uid, instance). For a single, non-repeating event `instance` is the event's own start (`instanceKey`), so its `id` changes when it moves: the id cannot be the link. For an occurrence of a repeating series `instance` is its RECURRENCE-ID (its original start), which stays when only that occurrence moves.

The server already writes task ops on its own from calendar changes (`internal/calsync/cycle.go`, `ApplyStrict` under a reserved `calsync:` device), so a server-side follower has a precedent.

## Goals / Non-Goals

Goals: one event per task; the task keeps its distance from the event when the event moves; works offline (linking is ops; following happens when the server next reads the calendar); visible and undoable in history.

Non-Goals: device calendars, two-way moves (task → event), several events, following the end time.

## Decisions

### D1. The link id

`link = hex(sha256(subscription_id ‖ 0 ‖ uid ‖ 0 ‖ series))[:24]`, where `series` is the occurrence's `instance` when it belongs to a repeating series (a master with RRULE or RDATE, or an override) and empty otherwise. Moving a single event or one occurrence keeps the link; it is opaque, so a task in a shared project names no calendar or UID. `calendar_events` gains `repeats INTEGER NOT NULL DEFAULT 0` (migration `0086_calendar_event_repeats.sql`), filled by `Expand` (`Occurrence.Repeats`); the migration clears every subscription's `etag` and `last_modified` so the next fetch re-reads and fills it. `EventRow` serves `link`.

### D2. Task fields (op schema, additive)

- `event_link`: `kNullableString` (≤ MaxIDLen), not content.
- `event_at`: new kind `kEventAt`, null or the event's start as wall time in its own zone, `YYYY-MM-DD` (all-day) or `YYYY-MM-DDTHH:MM`. Not content.

Clients write `event_link`, `event_at`, `due` (and `start` when needed) in one batch when linking; unlinking writes both fields null. Convergence is ordinary per-field last-writer-wins; a hand edit of the date keeps the link and so changes the task's distance from the event, which is the intent.

### D3. Following

`calfeed.Store` gains `Changed func(ctx, subscriptionID)`, called after the transaction of `Success` with `Replaced` and of `ReplaceManagedEvent` with an occurrence. Services wire it, for both the feed worker's and calendar sync's stores, to `eventlink.Follower.Run`:

1. Read the subscription's cached occurrences as `link → start`.
2. For each user of `Audience(subscription)`, list their live tasks with `event_link` in those links (`ListWhere`, chunks of 500); skip a task already handled, done, deleted, with a recurrence, without `due`, or whose `event_at` is missing or equal to the event's start.
3. Shift: days = date(new) − date(old); minutes = wall(new) − wall(old) when both are timed and the due has a time, else whole days. `due.date`/`due.time` move by that amount (a zoned due keeps its zone), a dated `start` moves by the days; `event_at` becomes the new start. Ops have ids `event:<sub>:<task>:<field>:<new event_at>` (idempotent on a re-run), device `event:<subscription>` (reserved, `opsync.EventDevicePrefix`), applied with `ApplyStrict` as that user and announced with `NotifyApplied`. A refused write (read-only member) is skipped.

A task whose event is not among the occurrences is left alone (D-missing): a fetch that fails stores nothing, a smaller window or a deleted event never moves anything.

### D4. Web (variant A)

- Event popover (`useEventDetails` actions slot, every view): "Tasks" lists tasks whose `event_link` equals the event's `link` (open on click), then "Add task": creates a task titled from an inline field, in the workspace's Inbox, due on the event's date (no time), `event_link`, `event_at` set. Events without `link` (device calendars, an old server) show neither.
- Task panel: an "Event" line under the When facet (and in the page's Schedule group) when `event_link` is set: the event's summary and time from the device cache, or "Event not found"; a two-option segmented control "Same day" / "Day before" that writes `due.date` = event date or event date − 1 (and `event_at`), selected when the due matches; "Unlink".
- Rows: unchanged. The canvas showed the event's name on a row; it is left for a later change so rows (web and native) keep their budget.

The maintainer chose variant A on the canvas https://claude.ai/artifact/Sf5kAwdq3CZuuXQErWFJEL (alternatives: B, an Event tab in the date picker; C, dragging a task onto an event). Deviation from the canvas: no "Other…" segment, since any other date set as usual keeps the distance. Design patterns used: property rows, segmented control, popover actions. Interface budget: no new chrome rows, no new row property, no new shortcut.

### D5. Size

No dependency. Web: one small component lazy with the popover's actions; first-load budget unchanged within 0.5 KB.

## Risks

- A wrong link after a calendar rewrites UIDs (some servers do on import): the task stops following and says "Event not found"; nothing moves.
- Two members both see a shared calendar: the follower handles each task once per run, and op ids are deterministic, so a second run writes nothing new.
