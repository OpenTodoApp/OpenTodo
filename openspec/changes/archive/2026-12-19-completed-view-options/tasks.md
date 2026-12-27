## 1. Options

- [x] 1.1 `completedDisplay.ts` reads and keeps `groupBy` (day, week, month, project, none), `order` and `hidden`; unknown values read as the default (vitest `src/app/completedReview.test.tsx` "reads a missing or unknown value")
- [x] 1.2 `logbookGroups` groups by week and month and orders oldest first; `periodHeading` names them (vitest "groups by week and by month", "names weeks and months from today")
- [x] 1.3 The panel offers Group by, Order and Show on rows; the rows follow Show on rows on desktop and phone (vitest "offers every option in its panel", "groups by week, lists oldest first and follows Show on rows")

## 2. Check

- [x] 2.1 `vitest` of the Completed view, `npm run build`, `make openspec-validate`, `make docs-check`
