# Tasks

## 1. Logic

- [ ] 1.1 Add `logicalSlot(date, minutes, dayStart)` and its inverse to `web/src/lib/calendar.ts`, and widen `readGridPrefs` to end hours 1 to 48; verify with unit cases in `calendar.test.ts` (01:00 at day start 05:00, 04:59 and 05:00, `00:00` unchanged, invalid values)
- [ ] 1.2 Make `replan.ts` take logical minutes and an end past 1440; verify with the "Room after midnight" and "A late meeting" scenarios in `replan.test.ts`

## 2. Screens

- [ ] 2.1 Settings › Calendar: the two selects follow the day start and label `HH:MM +1`; verify with `CalendarSettings.test.tsx`
- [ ] 2.2 Day and Week columns draw and write the after-midnight part (`DayColumn.tsx`, layout, drop and resize); verify with the three scenarios of "Day columns follow the day start"
- [ ] 2.3 Sidebar Schedule and Today's agenda list the after-midnight items with `+1`; verify with `sidebarSchedule.test.tsx`
- [ ] 2.4 Clamp the assistant and agent working-day hours to 24; verify with `assistantBlockData` tests

## 3. Docs and release

- [ ] 3.1 Update `docs/settings-app.md` and `docs/dates-and-times.md`, add the catalog strings, add `changelog.d/Added/day-past-midnight.md`, run `make docs`; verify with `make docs-check`
- [ ] 3.2 Run `make check`, then `make preview` and `make shots` at 1280 and 390 px in light and dark for the Settings rows, a Week column and the Schedule
