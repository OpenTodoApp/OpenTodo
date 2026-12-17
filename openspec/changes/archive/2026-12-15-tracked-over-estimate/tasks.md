## 1. Tone and pair

- [x] 1.1 `trackedOver` and `TrackedPair`: the row chip's tracked figure in the danger tone only when over; equal is not over (vitest `src/app/timeTracking.test.tsx`)
- [x] 1.2 The How line's tracked part takes the danger tone when over, the usual tone once the estimate is raised to equal (vitest `src/app/task-detail/facets.test.tsx`)
- [x] 1.3 The task page's Estimate row reads `22m / 5m`, still opens the estimate; plain without entries or with Time tracking off (vitest `src/app/task-detail/facets.test.tsx`)
- [x] 1.4 A list with tracked time widens its estimate slot on every row (vitest `src/app/rowGrid.test.tsx`)

## 2. Check

- [x] 2.1 `npm test` and `npm run build` in web/, `make bundle-budget`, `make openspec-validate`, `make docs-check`
