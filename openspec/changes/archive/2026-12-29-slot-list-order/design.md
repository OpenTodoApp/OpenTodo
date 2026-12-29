## D1. The slot's start is an order key, not a due time

The order reads a slotted task's due as `{ date, time: slot.start }`. Nothing is written, so sync, the calendar feed, CalDAV and reminders see the task as before. The slot that shows the task is the one the row's time column already names (`slotOf`: the first-created live slot of the task's day listing it), so the order and the column cannot disagree.

Rejected: writing the slot's start as the task's due time when it is added to a slot. The slot design keeps slotted tasks date-only on purpose (D3: "No field is added to tasks for slots"; a slot's tasks are done together, not at their own times), and a written time would draw the task again as its own block.

## D2. Day parts

With day parts on, the Due date order ranks a day by part first (day-parts "Part of the day in the due order"). A slotted task keeps the part its own fields give it (usually none), and the slot's start only replaces the missing time within that part. Today's Time of day groups place tasks the same way, so Upcoming and Today still agree. Ranking a slotted task by the part of its slot's start would also move it between Today's groups; that is a separate decision, left for the maintainers.

## D3. Where it lives

`listGroups` gets an optional `slotStart(task)` from the list model (the same slots the time column reads). `dayOrder` passes it to the Due date comparators. Without slots the comparators are unchanged.

## Impact

Presentation only: no data model, sync, network or dependency change. No new control, property, scroll region, sidebar destination or shortcut, so the interface budget is unchanged.
