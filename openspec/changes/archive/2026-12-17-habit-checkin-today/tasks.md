# Tasks: Check-in logs today

- [x] 1. Add `planTodayLog` (TS) and its Go port; wire `checkIn`, `skipToday`, `planLog`, and `PlanLog` (overdue-today branch only).
- [x] 2. Route widget completion (`applyWidgetComplete`) for habits through `checkIn` (explicit occurrence ticks unchanged).
- [x] 3. Add TS + Go coverage (overdue daily logs today, uncheck restores, unscheduled today keeps occurrence behavior, explicit due-date log unchanged) and run the habit, shell, and Go suites.
- [x] 4. Run `make openspec-validate`, `make docs-check`, and `make check` (noting pre-existing failures); rebuild the Docker test image, redeploy, and verify on web + Android.
