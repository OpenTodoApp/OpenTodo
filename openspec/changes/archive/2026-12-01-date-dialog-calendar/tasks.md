## 1. Dialog

- [x] 1.1 `DateField` `inlineCalendar`: the compact `CalendarGrid` under the field, no calendar button, Alt+Down focuses the calendar's day, a pick always reported, `pickerField()` focus (`dateForTasksDialog.test.tsx`)
- [x] 1.2 `DateForTasksDialog`: reads the tasks, opens on the shared date or today's month, closes without a write on the same date, ignores an emptied field (`dateForTasksDialog.test.tsx` "sharedDate", "Date for N tasks")
- [x] 1.3 `BulkDialogHost` and Earlier's `GroupDateDialog` use it (`npm test -- earlierGroup bulk datetime touchSheetFocus`)
- [x] 1.4 Keyboard and labels: axe has no serious violation, the grid's arrows and Enter pick (`dateForTasksDialog.test.tsx` "accessibility", "Alt+Down")

## 2. Docs and checks

- [x] 2.1 `docs/bulk-actions.md`; `make docs`, `make docs-check`
- [x] 2.2 Story `task-date-and-time-fields--date-for-tasks-dialog` and its baselines; changelog fragment `changelog.d/Changed/date-dialog-calendar.md`
- [x] 2.3 `npm run typecheck`, `npm run lint`, `make i18n-check`, `make openspec-validate`
