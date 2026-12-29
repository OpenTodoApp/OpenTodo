## 1. Order and moves

- [x] 1.1 `listGroups.ts`: Upcoming's Today groups carry a today slot (with the part for the day groups) and use the day order under Upcoming's Manual order. Verify: `cd web && npx vitest run src/app/task-list/dayOrderDrop.test.ts` "Upcoming with Start with Today".
- [x] 1.2 `dayOrderDrop.ts`, `listReorder.ts`: a line in another group that writes nothing is refused. Verify: same test, "under Today grouped by Priority".

## 2. Docs and checks

- [x] 2.1 Changelog fragment `changelog.d/Fixed/upcoming-today-manual-order.md`, Upcoming guide. Verify: `make docs`, `make docs-check`, `make openspec-validate`, `cd web && npm test`.
