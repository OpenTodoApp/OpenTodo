## Why

Bugs reported on GitHub, found again on main on 31 December 2026:

- #4144: an amount habit (5 glasses a day) left at 4 of 5 stayed on that day, and reaching 5 of 5 the next day completed the day left short instead of the next one, which still read open.
- #4028: dragging today's occurrence of a habit in the calendar moved the whole habit, though a later occurrence dragged the same way moves alone.
- #4111: moving a task into a project of another sharing scope (the copy and trash of "Task scope is fixed by its project") left its comments on the trashed original, so the moved task showed none.
- #4104: a shared project whose other members had all left kept the shared mark in the sidebar and "1 member" in its header.

## What Changes

- An overdue habit's check-in rule covers amount habits too: reaching the amount today records today, and the habit moves past today, also when it was behind by one day only.
- A habit's current occurrence dropped on another day or time in Day, Week or Month moves alone, as a later one does.
- The mover's own comments go with a task copied into another sharing scope; other people's comments stay with the original.
- A shared project with nobody besides its one member, no group and no open invitation reads as not shared.

Out of scope: copying comment attachments, and other people's comments, which only their authors may write. No ROADMAP item; bug fixes.

## Capabilities

### Modified Capabilities

- `habits`: Checking in an overdue habit; a habit's day dragged in the calendar.
- `project-sharing`: Task scope is fixed by its project (comments follow); a project shared with no one else.

## Impact

`web/src/lib/habitLog.ts`, `habitAmounts.ts`, `habitActions.ts`, `web/src/app/calendar/projections.tsx`, `CalendarView.tsx`, `MonthView.tsx`, `web/src/lib/commentCopies.ts`, `ops.ts`, `undo.ts`, `sharing.ts`, `SidebarProjects.tsx`, `ProjectHeader.tsx`. No new op field, route or setting; every write is an ordinary op, offline and convergent.
