# Proposal

## Why

A start date defers a task for whole days, but some tasks only matter from a time of day: "call the bank" when it opens at 09:00, "take the bins out" after 19:00. Until then they clutter Today (GitHub issue #2382).

## What Changes

- **A start time.** A task with a start date may have a start time, a floating wall time `HH:MM`. A new additive task field `start_time`, null by default.
- **Today waits for it.** On its start day a task with a start time is deferred until that time: out of Today and the counts, in its project's Later with `Starts 21 Oct 09:00`. At that time it appears in Today on its own, without a write or a reload, offline too.
- **Set in the When popover.** The Start segment shows a time field under the start date, the same field as the due time. The When line and the row chip show the time after the date.
- **It goes with the date.** Clearing the start or parking the task clears the time in the same batch; moving the start date keeps it.

Out of scope: a deadline time (a deadline's countdown, overdue tone and deadline reminders are whole-day rules; a time would change each of them, so it is its own change); a zone for the start time (it is floating, like an all-day start); the assistant tools and agent-token REST writes (they keep date-only starts; the field is in the REST representation and the export for session and personal tokens); server-side views (`list_tasks` availability, urgency, the weekly digest) keep reading the start date only.

Not a ROADMAP.md item: a maintainer decision on issue #2382. No **BREAKING** change: the field is additive, and a client without it shows the task from the start of its start day.

## Capabilities

### Modified Capabilities

- `start-dates`: a new requirement "Start time".

## Impact

- `internal/sync` (a `nullable_clock` kind and the `task.start_time` field), the generated op schema, the v1 surface and OpenAPI description.
- `web/src/lib/startClock.ts` (new), `views.ts`, `taskSnapshot.ts`, `ops.ts`, `undoActions.ts`, `facets.ts`, `TaskRow.tsx`, `WhenControl.tsx`.
- `docs/deadlines-and-start-dates.md`, `docs/sync.md`, `docs/api.md`. No new dependency.
