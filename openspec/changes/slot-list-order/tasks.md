## 1. Order

- [x] 1.1 Tests in `web/src/lib/listGroups.test.ts`: Upcoming and Today ordered by Due date list a slotted task at its slot's start, ascending and descending; with day parts on, within its own part; Manual order's unplaced tasks the same; without slots nothing changes. Verify with `npx vitest run src/lib/listGroups.test.ts` (fails first).
- [x] 1.2 Add `slotStart` to `GroupInput` and use it in `dayOrder`'s Due date comparators (`compareDueWithParts`, the default and descending Due date order). Verify with the tests of 1.1.
- [x] 1.3 Pass the slots' starts from `useListModel`. Verify in the browser: tomorrow's 08:00 slot's tasks above its 13:30 slot's tasks in Upcoming, before and after shots at 1280 and 390 px.

## 2. Docs and checks

- [x] 2.1 Slots guide (`docs/slots.md`, Capacity and lists) and a changelog fragment `changelog.d/Fixed/slot-list-order.md`. Verify with `make docs` and `make docs-check`.
- [ ] 2.2 `npm test` and `npm run build` in `web/`, then `make check`.
