# Proposal

## Why

"My day starts at" (`day-boundary`) moves the logical today for lists, streaks and statistics, but the calendar still cuts every day at 00:00. A person who sleeps at 03:00 and sets their day to start at 05:00 sees a task at 01:00 in tomorrow's column, cannot set the grid to end at 03:00, gets no Re-plan between midnight and bedtime, and does not see that task in the sidebar Schedule (issue #3331). The same preference should give one unbroken day from waking to bedtime on every calendar surface.

## What Changes

- A day column in Day and Week runs from "My day starts at" to the next one, so with a day start of 05:00 the column of Tuesday runs from Tuesday 05:00 to Wednesday 05:00, and a task on Wednesday at 01:00 is drawn at the bottom of Tuesday's column.
- Grid ends can be set past 24:00, up to the day start of the next day (`03:00 +1`). Grid starts range from the day start to 23:00. With a day start of `00:00` both lists are exactly what they are today.
- Re-plan packs into the hours up to the grid end, past midnight, and treats the time between midnight and the day start as the end of the logical today.
- The sidebar Schedule and Today's agenda list the timed tasks and events of the logical today, including those after midnight, with a `+1` beside their time.
- Stored dates and times never change meaning: a task at Wednesday 01:00 keeps `due` Wednesday 01:00, and the lists (Today, Upcoming) still file it under Wednesday.
- Nothing changes for a day start of `00:00`.

Out of scope: moving or re-dating tasks; the task lists' membership (Today and Upcoming keep going by the stored date); Month view; the assistant's and agent tools' working-day hours (they keep `day_end_hour` at most 24, and read a grid end past 24:00 as 24:00); a day start after `06:00`; the native mobile apps' calendars.

Advances ROADMAP.md: `time-blocking` (Day and Week, Re-plan) and `date-time-preferences` (the day boundary reaching the calendar).

No new environment variable, dependency, route or op field. Grid preferences are per device and not synced, so the op log is untouched. Not **BREAKING**.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `time-blocking`: "Grid preferences" gains the wider end-hour range; new requirements "Day columns follow the day start", "Grid end past midnight" and "Re-plan past midnight".
- `app-shell`: "Schedule in the sidebar" lists the logical today's items after midnight with a `+1` mark.
- `today-agenda`: "Today's agenda" lists the logical today's timed events after midnight.

## Impact

- Web: `web/src/lib/calendar.ts` (`GridPrefs.endHour` range, a `logicalSlot(date, minutes, dayStart)` helper next to `blockFor`, `readGridPrefs` validation), `web/src/app/CalendarSettings.tsx` (the two selects), `web/src/app/calendar/DayColumn.tsx`, `useGridZoom.ts` and the layout that places blocks, `web/src/lib/replan.ts` and `useReplanPreview.ts`, `web/src/app/calendar/SidebarSchedule.tsx`, `TodayAgenda.tsx`, `useNowMinutes.ts`, `web/src/lib/assistantBlockData.ts` and `assistantDevice` (clamp to 24).
- Docs: `docs/settings-app.md` (Calendar), `docs/dates-and-times.md`; catalogs for `+1` and the `HH:MM +1` option label.
- Size: no dependency; about +0.4 KB gzipped, no server change, memory unchanged.
