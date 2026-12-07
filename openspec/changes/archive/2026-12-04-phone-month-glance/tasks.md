# Tasks

## 1. Marks in the phone Month

- [x] 1.1 `DayMarks` out of `QuarterCells`, the class `ui-day-mark` (D1). Verify: `npx vitest run src/app/quarterView.test.tsx` passes unchanged.
- [x] 1.2 `MonthWeek` below 640 px: spans, tasks, then projected occurrences as marks in their Colour by hue, three and `+N`, the event mark on the number row, the count kept in the cell's name (D2). Verify: `npx vitest run src/app/calendarSpans.test.tsx src/app/calendarProjections.test.tsx src/app/monthView.test.tsx src/phone`.

## 2. The chosen day

- [x] 2.1 The focused day's number ringed in the accent, the tint removed, at every width (D3). Verify: a test that the focused cell's number carries the ring and today's the fill; shots at 390 and 360 px light and dark and 1280 px.

## 3. Docs and checks

- [x] 3.1 The docs where the phone's Month is described; `changelog.d/Changed/phone-month-glance.md`; the Month story. Verify: `make docs && make docs-check`, `make ui-lint`.
- [x] 3.2 `npm test` and `npm run build` in `web/`, `make openspec-validate`, `make repo-check`. Verify: all pass.
- [x] 3.3 Story baselines from `ui-baselines.yml` for the changed Month and Quarter stories. Verify: the images looked at.
