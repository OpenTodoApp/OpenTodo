## 1. Menu

- [x] 1.1 `useCalendarTaskMenu` (`web/src/app/calendar/taskMenu.tsx`): one handler on the page reads the task under the pointer and opens the row's actions menu, loaded on first use; a handled event, a touch `contextmenu` and a lifted drag open nothing
- [x] 1.2 Day and Week, Month and Plan use it (vitest `src/app/calendarTaskMenu.test.tsx`: Complete from a lane row and a timed task in each view, Reopen on a done task and on a skipped occurrence, a projection keeps its own menu, touch and empty places)

## 2. Check

- [x] 2.1 `vitest` of the calendar, `npm run build`, `make bundle-budget`, `make openspec-validate`, `make docs-check`
