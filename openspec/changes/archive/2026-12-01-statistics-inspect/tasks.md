# Tasks

Frontend tasks also run `npm test` on the touched areas and `npm run build` in `web/` before they are ticked. No backend code changes.

## 1. Model

- [x] 1.1 `web/src/lib/dashboard.ts`: per day, completions and own tracked minutes per label (`''` for none, unknown labels ignored); `timeOf(m, range, by, previous)` with the label breakdown, "other" keeping its folded ids and each row its previous value; `labelsUsed`; `Bucket.minutes`. Verify: `npx vitest run src/lib/dashboard.test.ts` ("Time by label", "The previous period", the existing breakdown cases with `by: 'project'`).
- [x] 1.2 The one pass keeps the completion records (with the clock hour) and creation records, newest first; `completedIn`, `createdIn`, `completedAt`, `lateIn`, `trackedTasksIn` and `inShare` read them for a selection. Verify: `dashboard.test.ts` ("Details": order, weekday and hour, days late, tracked minutes equal to the Tracked tile; "Other" folds the rest).

## 2. Layout and cards

- [x] 2.1 `StatsView.tsx`: the page up to 100 rem; the content a `@container/stats` in one `ui-column` well; tiles 1/2/4 and panels 1/2/3 columns by the content's width; Keeping up and the hour grid two columns wide in three; Estimates and Slipping stacked in the third (`contents` below); Slipping across two columns in two; the year last and full width; the entries list in two columns from 64 rem. Verify: `npx vitest run src/app/review/statsView.test.tsx` ("Columns follow the content's width", "Surfaces").
- [x] 2.2 `charts.tsx`: `ChartFigure` and `EmptyPanel` as `surface-card` cards (`PANEL_CARD`); heatmap cells 18 px from 72 rem; recessive guides and an area under the completed line; the selection ring (`SELECTABLE`, the muted tone). Verify: `statsView.test.tsx`, `npx vitest run src/ui/tokens` (token lint), and the stories viewed at 1440 and 390 px in light and dark.
- [x] 2.3 Tiles: `StatTile` with `shape`, `onToggle`, `roomy` (other screens keep the compact tile); `SparkBars` for Done and Tracked (hidden on Today), `Meter` for On time, `DayRow` of 14 days for Streak, all `aria-hidden`. Verify: `npx vitest run src/app/review/statsInspect.test.tsx` ("Shapes"), `src/app/habits` and `src/app/assistant` passing unchanged.

## 3. Looking behind a number

- [x] 3.1 `useChartGrid` selection: click, tap, Enter or Space select (again clears), Escape clears, `aria-selected` on the marks; `LineChart`, `HBars`, `Heatmap` and `DotGrid` take `selected`/`onSelect`. Verify: `statsInspect.test.tsx` ("Keyboard through Keeping up", "A click on an hour cell", "A heatmap day").
- [x] 3.2 `StatsDetail.tsx`: the details region (heading, close button returning focus, ten rows then "Show more", rows opening their task with `openTaskPanel`), with a polite announcement of the heading. Verify: `statsInspect.test.tsx` ("Tracked tile … returns focus", axe with details shown).
- [x] 3.3 Tiles' details: Done (completions), On time (late completions with days late), Tracked (tasks by time). Verify: `statsInspect.test.tsx` (the three tile cases).
- [x] 3.4 "Where does my time go?": Projects or Labels (`SegmentedControl`, shown when a label was used, remembered as `ot.stats.breakdown`), the previous period's tick, legend, tooltip and table column; a bar's details. Verify: `statsInspect.test.tsx` ("Where does my time go", "Time by label"), `npx vitest run src/app/review/statsTime.test.tsx`.
- [x] 3.5 A period change hides every selection (the tiles and panels are keyed by the period). Verify: `statsInspect.test.tsx` ("A period change hides every selection").
- [x] 3.6 What `statistics-time-entries` specified keeps working: the list, Today, `?period=`, the focus return to an opened entry, the export. Verify: `npx vitest run src/app/review/statsEntries.test.tsx src/app/review/statsPhoneLink.test.tsx` and `src/phone` passing unchanged.

## 4. Strings, stories, docs

- [x] 4.1 New strings in every catalog. Verify: `node scripts/i18n/extract.mjs --write` and `make i18n-check`.
- [x] 4.2 Stories: This year with labels; "Statistics details" with the late completions, a project's and a day's tasks open. Verify: the stories at 1440 and 390 px, light and dark; the UI baselines of "Screens/Review and statistics" and "Screens/Statistics charts" refreshed by the ui-baselines workflow.
- [x] 4.3 `docs/statistics.md` ("The tasks behind a number", labels and the previous period, the year listed last), `docs/design-system.md` (the surface table), the changelog fragment, ROADMAP. Verify: `make docs` and `make docs-check`.
- [x] 4.4 Checks: `npm run typecheck`, `npm run lint`, `make openspec-validate`, `make repo-check`, `make bundle-budget`.
