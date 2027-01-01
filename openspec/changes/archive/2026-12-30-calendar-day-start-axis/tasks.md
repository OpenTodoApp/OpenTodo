# Tasks

- [x] Add pure coordinate helpers and `rotateCalendarDays` (including `timeBlocks` and visual `itemDateForVisual`) in `web/src/lib/dayAxis.ts` with unit tests.
- [x] Extend `MAX_END_HOUR = 30` in `web/src/lib/calendar.ts` and update **Grid ends** in `CalendarSettings.tsx`.
- [x] Clamp assistant `workday()` and `useFreeTime()` `endHour` to `24`.
- [x] Wire Day/Week calendar views, drag/resize, frame bands, event blocks, and honest `(+1)` end labels; keep `CalendarView` under ESLint's 250-line limit.
- [x] Wire Re-plan and sidebar **Schedule** (filtering finished early-morning items after midnight).
- [x] Update user guides, changelog, and tests.
- [x] Verify TypeScript, ESLint, knip, production build, bundle budget, built tests, and OpenSpec validation.
