## 1. Day axis and Grid ends

- [x] 1.1 Add `web/src/lib/dayAxis.ts` (`wallToVisual`, `visualToWall`, `itemDateForVisual`, `axisHourInfo`, `rotateCalendarDays` with cross-midnight merge and task extension past `24:00`). Verify with `npx vitest run src/lib/dayAxis.test.ts`.
- [x] 1.2 Raise `MAX_END_HOUR` to `30` in `web/src/lib/calendar.ts` and unlock `Grid ends` up to `24 + floor(day_start / 60)` with `(+1)` labels and hint in `web/src/app/CalendarSettings.tsx`. Verify with `npx vitest run src/app/preferencesPanels.test.tsx`.
- [x] 1.3 Wire `DayAxisStart` into `CalendarView.tsx`, `DayColumn.tsx` (`+1` gutter labels, `w-16` when rotated, `h === 0` alignment), `EventBlock.tsx`, `FrameBand.tsx`, `calendarDrag.ts`, and `useGridZoom.ts`. Verify with `npm run build` in `web/`.

## 2. Re-plan and Sidebar Schedule

- [x] 2.1 Update `web/src/lib/replan.ts`, `useReplanPreview.ts`, and `ReplanPreview.tsx` to use `logicalBlocks()`, include post-midnight obstacles up to `Grid ends`, format `(+1)` times, and keep upstream ghost CSS. Verify with `npx vitest run src/lib/replan.test.ts`.
- [x] 2.2 Update `web/src/app/calendar/SidebarSchedule.tsx` to include next-day `[00:00, day_start)` tasks/events with `+1` and omit items ending `<= day_start`. Verify with `npx vitest run src/app/sidebarSchedule.test.tsx`.

## 3. Verification and PR prep

- [x] 3.1 Verify post-midnight `nowMinutes` (`useNowMinutes.ts` already shifts by `+ 24 * 60` before `day_start`) and add post-midnight packing/Apply test in `web/src/lib/replan.test.ts`.
- [x] 3.2 Update `docs/dates-and-times.md` and `docs/time-blocking.md` for rotated day columns, `Grid ends` past `24:00`, Re-plan, and `+1` marks. (Note: `web npm run docs:check` hits a pre-existing CRLF match issue in `scripts/tokens.mjs` on Windows; CI validates it on Linux.)
- [x] 3.3 Remove the extra hint string in `CalendarSettings.tsx` so zero new `t()` strings are introduced (all community catalogs stay at 100%), update `web/src/lib/calendar.test.ts` for `MAX_END_HOUR = 30`, and run affected Vitest tests + `npm run build` in `web/`.
- [x] 3.4 Add `changelog.d/Fixed/calendar-day-start-axis.md` and validate with `openspec@1.13.2 validate calendar-day-start-axis --strict` (archive in the PR after review, and attach before/after screenshots at `1280` and `360` px).
