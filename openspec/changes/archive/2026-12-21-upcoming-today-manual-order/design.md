## Context

`day-manual-order` D2 left Upcoming's Today groups out of the day order: they took only a drop that moves a task to today. Their rows follow Today's display options (`upcoming-start-with-today`), so under Upcoming's Manual order a reorder there could show nothing.

## Decisions

### D1. Upcoming's Manual order applies to its Today groups
When Upcoming is ordered by Manual order, the day's own groups at the top (not Earlier or Blocked) are listed in the day order, the shared `today_manual_order`. Grouping and Nest subtasks still come from Today's display options. Under another Upcoming order, nothing changes; the first move switches Upcoming to Manual order, as on any other day.

### D2. A line writes today and the group's part
Each of Upcoming's Today groups carries a slot with today's date and, for Today, Morning, Afternoon and This Evening, its part (none for Today). So a task from Tomorrow at a line in Morning becomes due today in the morning, in one batch with its place and one Undo; a task already today moving between parts gets that part, as in Today. Under Priority, Label, Deadline or None, a line in another group would write nothing and is refused, as in Today. Earlier, Blocked and Waiting for a slot have no slot. Part headings still take no drop.

## Data model

None: no new field, no op change.

## Interface budget

No new chrome, shortcut or property; the existing drop line shows on more rows.

## Risks

Under Upcoming's Manual order and another order on Today, Upcoming's Today groups and Today's page list today in different orders. That is the same as for any day reached by both pages.
