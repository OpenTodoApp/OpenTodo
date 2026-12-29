# Proposal

## Why

In a user survey of December 2026 one of the four requests was "a more polished calendar". Looking at the calendar on main (4a7b120c) with realistic data showed what makes it feel rough, at 1280 and 390 px, light and dark:

- Every day of the Week has an empty dashed "Unscheduled" box, and the all-day chips cut a title after a dozen letters.
- A daily repeating task fills every later cell of the Month and every later day of the Week with a dashed box.
- Task blocks and event blocks look alike, so a person cannot tell at a glance what can be ticked off.
- The header shows five views at once (Day, Week, Month, Quarter, Plan), where every other desktop page now has a calm header (`calm-precise-desktop`).
- Half-hour lines and a red now line make the grid louder than what is on it.
- On a phone, the Week repeats "Nothing planned. Add a task" for each empty day, and the Month's thin bars are hard to read.

The maintainer reviewed three clickable directions on 2026-12-25 (computer and phone, Luce and Notte) and chose "A · Ordinata": the same views, quieter.

This change advances no ROADMAP.md item: it improves an existing screen (scope rule of 2026-12-22: no new features).

## What Changes

- **A calm header.** From 768 px the switch holds Day, Week and Month; Quarter and Plan move into the page's menu as checked choices, with their shortcuts unchanged. Below 768 px the row under the bar is Previous, a Day, Week, Month segmented control and Next; Today joins the bar.
- **An all-day row only when used.** On a computer the row of date-only tasks shows only when a day of the range has one, at most three per day and "+N more"; an empty day draws no box. During a drag the row shows on every day as a drop target.
- **Tasks and events told apart by shape.** A task block is a soft fill of its hue with its completion circle before the title; an event is the surface with an outline in its calendar's colour and no circle. A block under an hour is one line: the title, then its start time.
- **A quieter grid.** Hour lines only (placing still snaps to 15 minutes), the now line in the accent, weekend columns on a faint tint.
- **Repeating tasks once.** In the Week a projected occurrence is faint text with the repeat mark, without a box; the Month from 640 px draws no projected occurrences in its cells, as the phone Month already does.
- **Month cells as quiet lines.** A row in a cell is a small mark in its hue, the time and the title, without a fill.
- **On a phone.** Consecutive empty days of the Week fold into one line ("Mon 21 – Tue 22 · Nothing planned"), a tap on it adds on its first day; the Month marks a day with up to three dots under its number; the Day's date-only tasks fold into one line of chips and "+N".
- **Fix #3331 alongside.** Not in this change's specs: the calendar honouring a day that ends after midnight is a bug fix with its own pull request.

## Out of Scope

- New calendar functions: several time blocks for one task (#3569), tasks attached to events (#3557).
- Plan and Quarter beyond moving their switch into the menu; a project's Timeline and Board; the event editor.
- The native shells' calendar (they host the web calendar; their own Calendar widget is `calendar-widget-titles`).
- Any data, sync or API change. No op field, no route, no environment variable, no dependency.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `time-blocking`: Tasks as calendar blocks, Unscheduled lane on a touch screen, Calendar chrome on a phone; adds A calm calendar header.
- `calendar-feeds`: Events drawn in Day and Week.
- `month-view`: Cell contents, Month on narrow screens.
- `recurring-tasks`: Projected occurrences in the calendar.
- `phone-ui`: adds Empty days on the phone's Week.

## Impact

- `web/src/app/CalendarRange.tsx`, `calendar/useCalendarChrome.tsx`, `calendar/DayColumn.tsx`, `SlotBlock.tsx`, `EventBlock.tsx`, `calendar/projections.tsx`, `calendar/WeekAgenda.tsx`, `calendar/MonthRow.tsx`, `MonthWeek.tsx`, `calendar/laneFold.ts`, `CalendarView.tsx`, `MonthView.tsx`, and their stories and baselines.
- First load: no change expected; measured with `make bundle-budget`.
