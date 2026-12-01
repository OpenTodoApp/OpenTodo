# Tasks

## 1. Quarter

- [x] 1.1 Add `marks` (`{ task, projected }`, alongside `titles`) to `YearDay` in `web/src/lib/yearView.ts`. Verify `npx vitest run src/lib/yearView.test.ts`, with a case for a task's mark, a projection's mark and a span's mark.
- [x] 1.2 Add `web/src/app/calendar/QuarterCells.tsx` (Month's cell recipe, marks in the Colour by hue, `+N`) and the `ui-quarter-mark` recipes in `web/src/index.css`. In `MonthsSpanView`, give Quarter a page-height layout, padded weeks and Colour by (`useRangeCounts(..., { colorBy })`). Verify `npx vitest run src/app/quarterView.test.tsx src/app/yearView.test.tsx`, with new cases for the marks, `+N` and the padded weeks.
- [x] 1.3 Screenshots at 1280, 1920 and 390 px in light and dark: the weeks reach the page's bottom, titles show in wide cells, and the phone keeps one target per month.

## 2. Plan

- [x] 2.1 Replace `planLoadTooltip()` with `planLoadParts()` and `planLoadLegend()` in `web/src/lib/plan.ts`. Verify `npx vitest run src/lib/plan.test.ts`.
- [x] 2.2 In `web/src/app/calendar/PlanRow.tsx`, rewrite `CapacityBar` (segments drawn like their rows, rescaled with a notch when over) and add `CapacityFigure` and `CapacityLegend`, with the `ui-load-*` recipes in `web/src/index.css`. Put the date and the figure on one line in `PlanGrid` and `PlanAgenda`, with 8 px padding and gaps. Verify `npx vitest run src/app/planView.test.tsx`, with cases for the empty day, the over notch and the segments.
- [x] 2.3 Open the focused day's legend in `PlanGrid` on keyboard focus (`aria-describedby`, closed by Escape and blur). Verify a `planView.test.tsx` case.

## 3. Stories, docs and release

- [x] 3.1 Update the Quarter story's description. Neither the Quarter nor the Plan story has a committed UI baseline (`web/src/ui/__screenshots__/`), so there is nothing to refresh.
- [x] 3.2 Describe the new Quarter and the bar's legend in `docs/quarter-calendar.md` and `docs/calendar-views.md`. Verify `make docs` and `make docs-check`.
- [x] 3.3 Add `changelog.d/Changed/calendar-quarter-and-plan-polish.md`. Verify `make docs-check`.
- [x] 3.4 Run `npm run typecheck`, `npm run lint`, vitest on `src/app/calendar`, `src/app` and `src/phone`, `make i18n-check`, `make openspec-validate` and `make repo-check`.
