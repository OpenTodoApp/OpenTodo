## Context

`task.start` is null, `"someday"` or a date; deferral is computed on the device from `start > today`, where `today` is the logical day (day-boundary). Lists, counts and the badge are derived from one shared task snapshot and patched from the rows each write changed (incremental-list-updates), keyed on `today`.

## Decisions

- **D1. A separate field, `start_time`.** Kind `nullable_clock`: null or `"HH:MM"` from 00:00 to 23:59, floating. Read only while `start` is a date. Rejected: widening `start` to `"YYYY-MM-DDTHH:MM"`, which changes an existing field's values (older clients compare it as a date string and would refuse or misplace it). The app clears the time in the batch that makes `start` null or `someday`, so a parked task brought back does not get an old time; moving the start date keeps it, as moving a due date keeps its time. Not content: a scheduling field like `start`. Data model impact: one additive task field.
- **D2. One clock, moved once a minute.** `isDeferred` gains one case: the start is the logical today and `start + "T" + start_time` is after the start clock, a local wall minute `YYYY-MM-DDTHH:MM`. The clock is a module value moved only by the task snapshot's minute tick, never read live, so a list patched from a write sees the same answer for a row before and after it. When a tick passes a timed start of any row, the snapshot derives its sets in full, which every list, count and the badge work out again; a tick that passes none changes no answer and publishes nothing. Before the day start (day-boundary) the calendar date is ahead of the logical today, so a timed start on the logical today has come. Rejected: reading `Date.now()` in the predicates (patched counts drift at the crossing) and passing a time through every caller of `today` (some 40 call sites for one rare case).
- **D3. The time field.** Under the start date in the Start segment, only while the start is a date: the due time's field, label hidden ("Start time" for screen readers), no helper text. The When line reads `from Tue 20 Oct 09:00` / `since …`; the row chip `Starts 20 Oct 09:00` until the time, then `Started …`.

## Interface budget

No new chrome, row or property: one field inside an existing popover segment, shown only with a start date; the time joins the start's existing text in the When line and the row chip. No shortcut.

## Risks

- A device asleep past the time shows the task on its next tick (at most a minute after it wakes).
- Older clients show a timed task from the start of its start day.
- Effect on image size and memory: none measurable (no dependency, one interval while lists are open).
