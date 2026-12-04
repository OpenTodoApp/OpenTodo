# Proposal

## Why

A prospective user wrote that the calendar is the one thing stopping them from adopting OpenTodo: they need to see their tasks at a glance in a month, in the colour of the project or label, and they want a visual cue when they choose a day in Month.

On a phone, Month shows a number per day. The number says how much, not what: a day of three work tasks looks like a day of three errands. The phone's Quarter view already draws each day's tasks as short bars in their Colour by hue, so the shape exists and is only missing from the view people use most.

The chosen day is a pale tint of the accent (`bg-accent-soft/40`), at every width. On a phone, in daylight, it is hard to see which day the list below the grid belongs to.

## What Changes

- **Below 640 px a Month day shows its tasks as bars**, the Quarter's marks: the day's first three tasks (spans, then the ones due) as solid bars in their Colour by hue, then `+N`. Repeating occurrences are not drawn in the grid (a daily one would fill every cell); they stay in the day's list. The bars replace the count. Colour by stays the calendar's existing choice (project or label); no new setting.
- **The day keeps its count in its accessible name**; the bars are decoration.
- **The chosen day's number sits in a filled ink circle**, at every width, in place of the faint tint, as in Apple Calendar. Today not chosen is accent text without a fill; today chosen is a filled accent circle. No ring, so the keyboard focus ring stays distinct.
- **The phone's event mark moves to the day's number row**, as in Quarter.

Out of scope:
- Quarter and Year: unchanged in look (Quarter's marks are shared, not changed).
- Desktop Month's rows, capacity line and span bars.
- A new Colour by setting.

Advances the calendar work of the ROADMAP's `calendar-clarity` (Colour by), carried to the phone's Month. No op, no route, no environment variable.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `month-view`: below 640 px a day shows its things as coloured marks instead of a count; the chosen day is marked with an accent ring at every width.

## Impact

- `web/src/app/calendar/DayMarks.tsx` (new, out of `QuarterCells.tsx`), `MonthWeek.tsx`, `QuarterCells.tsx`; `index.css` (the mark class renamed from Quarter's to a shared one).
- Tests: `calendarSpans.test.tsx`, `calendarProjections.test.tsx`, `monthView.test.tsx`; the Month stories.
- `scripts/screens.mjs` (what a calendar shot waits for), the docs that describe the phone's Month.
- No dependency, no op schema change.
