## 1. Calendar side panel

- [x] 1.1 `useCalendarSidePanel` in `web/src/app/calendar/useCalendarChrome.tsx`, called by `CalendarView`, `MonthView` and `PlanView`: the `panel` split without an empty pane from `SPLIT_QUERY` under "In a side panel", following the selection while a task shows (vitest `src/app/calendarSidePanel.test.tsx`)
- [x] 1.2 `useListSplit({ on })`: off in a project's Calendar layout (`useListScreen`)
- [x] 1.3 `usePlanPanel`: the planning list comes back when the task that replaced it closes on the same page

## 2. Check

- [x] 2.1 `vitest` of the calendar and the side panel, `npm run build`, `make bundle-budget`, `make openspec-validate`, `make docs-check`, `make shots` at 1280 light and dark and 390
