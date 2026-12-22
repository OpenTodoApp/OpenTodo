# Tasks

## 0. Choice

- [ ] 0.1 The maintainer chooses from `Proposals/calendar-timeline`; record the choice in `design.md`

## 1. 3 days

- [ ] 1.1 Add the mode to `lib/calendarMode.ts`, `router.ts`, `CalendarRange.tsx` and the project layout; verified by router and mode tests, including an invalid date
- [ ] 1.2 Render three grid columns from the anchor at every width, moving by three with Previous, Next, `[`, `]` and a swipe; verified in `calendarView.test.tsx`
- [ ] 1.3 Replace the phone Week's "Time grid" item and carry a stored choice over to 3 days; verified by a test with `phoneWeekGrid: true`
- [ ] 1.4 Register `g 3` and the palette entry; verified by the shortcut conflict test
- [ ] 1.5 Check the six-part switch at 768 px in every locale; verified by screenshots

## 2. The circle in a block

- [ ] 2.1 Draw it in `DayColumn` blocks at least 96 px wide, with Undo; verified by tests for completing, reopening, no edit permission, projected occurrences and narrow blocks
- [ ] 2.2 Keep the circle out of select, drag and resize; verified by pointer tests with mouse and touch

## 3. The day as a line

- [ ] 3.1 Pure layout in `lib/dayLine.ts` (order, gaps, now, heights, overlaps); verified by unit tests, including an empty day and an event across midnight
- [ ] 3.2 `calendar/DayLine.tsx` in the lazy Calendar chunk, with the existing selection, keys, menus and Colour by; verified by component tests and `make bundle-budget`
- [ ] 3.3 "Time grid" in Day's menu with the default by width; verified by tests at 390 and 1280 px and after a reload
- [ ] 3.4 Show the grid while placing, with the planning list open and in a re-plan preview; verified by a test for each

## 4. Finish

- [ ] 4.1 Stories and baselines for the line and 3 days; delete `web/src/proposals/calendar-timeline.stories.tsx` once the widget change has its own drawings
- [ ] 4.2 `docs/time-blocking.md`, `docs/design-patterns.md`, `docs/design-decisions.md`, translations and `changelog.d/Added/calendar-timeline.md`; verified by `make docs-check` and `make i18n-check`
- [ ] 4.3 Before and after shots at 1280 and 390 px, light and dark; look at it in the iPhone and Android apps
- [ ] 4.4 `npm test` and `npm run build` in `web/`, then `make check`
