## Why

Completing an `every 3 days after completion` task several times on the same day
moved its due date further into the future each time (#3589): the next date
counted from the completion day was treated as an exception once an earlier
completion that day had written a record for it, so the series jumped another
interval from that date instead of counting from the completion day.

## What Changes

- A completion-relative rule's next date is always counted from the completion
  day, even when a record already holds that date. Calendar rules keep jumping
  over exception dates as before.
- The shared occurrence vectors gain the repeated-same-day-completion case, so
  the web and Go calculators stay in agreement.

## Capabilities

### Modified Capabilities
- `recurring-tasks`: "Completion-relative rules" states that completing again
  the same day gives the same due date.

## Impact

- Web: `web/src/lib/occurrences.ts` (`nextFree`), its shared vectors and
  `web/src/lib/recurring.test.ts`.
- Server: `internal/recurrence/occurrences.go` (`Rule.NextFree`), pinned by the
  same vectors.
- Docs: `docs/recurrence.md`. No new field, no op change, no new route; writes
  are the ordinary occurrence record and series move, offline and converging as
  before (every device computes the same date from the completion day).

Out of scope:
- Projected occurrences of a completion-relative series still assume each
  occurrence is completed on its own day.
- Calendar rules still jump over exception dates.

Advances no ROADMAP.md item.
