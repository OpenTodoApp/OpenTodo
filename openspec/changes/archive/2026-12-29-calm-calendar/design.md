# Design

## Context

The calendar (`web/src/app/CalendarView.tsx`, `MonthView.tsx` and `web/src/app/calendar/`) was built feature by feature: time blocking, events, projections, slots, frames, the planning list. Each part is specified and works; together they are noisy. The rest of the desktop app became calm on 2026-12-24 (`calm-precise-desktop`), and the phone in November (`calm-mobile`). A clickable prototype in three directions was reviewed with the maintainer on 2026-12-25 (canvas "Calendario più curato").

## Goals / Non-Goals

**Goals:**
- The calendar reads like the rest of the app: one quiet header, quiet lines, colour only where it carries meaning.
- What can be ticked off is told from what cannot by shape, not only by colour.
- Nothing is lost: every view, shortcut, drag, drop target and setting stays reachable.

**Non-Goals:**
- New calendar functions (#3569, #3557) or new data.
- The native calendar widget (`calendar-widget-titles`).

## Decisions

### D1. The proposal stories
`web/src/proposals/calm-calendar.stories.tsx`, under **Proposals/calm-calendar**: Computer: Week, Computer: Month, Phone: Week, Phone: Month, Phone: Day. Each story is the chosen alternative.

### D2. What was chosen, and over what
| Question | Chosen | Rejected |
| --- | --- | --- |
| Direction | "A · Ordinata": the same views, quieter | "B · Striscia e lista" (a small month and the list of tasks without a time beside the grid; the Upcoming strip on a phone); "C · Mese e agenda" (the chosen day always in a list beside the grid or under the month) |
| Views in the header | Day, Week, Month; Quarter and Plan in the page menu | All five in the switch |
| Date-only tasks | One all-day row, shown when a day uses it, three per day and "+N more" | An "Unscheduled" box in every day |
| Task or event | A task has its completion circle and a soft fill; an event is an outline in its calendar's colour | Both a fill with a leading edge (the event's edge hatched) |
| Repeating tasks | The next occurrence in full; later ones faint text in the Week, none in the Month's cells | A dashed box on every later day |
| Grid | Hour lines, the now line in the accent, weekends on a faint tint | Half-hour lines, a red now line |
| Phone Week | Consecutive empty days in one line | "Nothing planned. Add a task" for every day |
| Phone Month | Up to three dots under the day's number | Short bars |

### D3. The completion circle on a block
The circle is the same control as a list row's checkbox: it completes with Undo, is skipped for a read-only task, and is the block's first tab stop inside it. A block shorter than 30 minutes keeps the circle at 11 px with a 24 px hit area that does not extend past the block's own height on a fine pointer; on a touch screen the block already opens the task page, where the task can be completed.

### D4. Previous and Next on a phone
The prototype left them to the swipe; the change keeps them as buttons at both ends of the segmented control, so the Week and Month can be moved without a gesture (keyboard, switch access).

### D5. Patterns used
`docs/design-patterns.md`: Words on screen, One feature one place (Quarter and Plan in one place, the menu). New rows in `docs/design-decisions.md` for D2.

### D6. Interface budget
At most 2 rows of chrome above the first day: the header, and below 768 px the bar and the one row under it. Task properties on a block: title, time, and the circle. No new shortcut; Quarter and Plan keep theirs. Scroll regions: the sidebar, the calendar's scroller and the planning list when open (3).

### D7. Data model
None: no field, no op, no stored preference added. The all-day row's "+N more" reuses the per-device expanded day that the all-day strip already keeps.
