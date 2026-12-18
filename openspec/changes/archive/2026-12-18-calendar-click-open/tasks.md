## 1. Calendar clicks

- [x] 1.1 `clickOpens` in `web/src/app/calendar/doubleTap.ts`: a mouse or pen click under "Open details" also opens; `tapTask` (Day, Week and Month blocks and rows), the multi-day bar (`SpanBand`), a task in a slot (`SlotBlock`) and the Plan's compact row (`TaskRow`) use it (vitest `src/app/calendarView.test.tsx`: a click on a Day block and a Month row opens the task under "Open details" and only selects under "Select")

## 2. Check

- [x] 2.1 `vitest` of the calendar, `npm run build`, `make bundle-budget`, `make openspec-validate`, `make docs-check`
