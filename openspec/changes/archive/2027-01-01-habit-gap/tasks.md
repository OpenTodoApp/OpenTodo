# Tasks

## 1. Build

- [x] 1.1 Accept completion-relative rules for build habits; day states, schedule and numbers of a gap habit (`web/src/lib/habits.ts`, `internal/habits`), shared vectors updated; verify `web/src/lib/habits.test.ts` and `go test ./internal/habits`
- [x] 1.2 Check-in, skip, completion, set a day, take back and log for a gap habit (`recurring.ts`, `seriesPlan.ts`, `habitLog.ts`, `PlanActOn`, `PlanLog`, MCP `update_tasks`); verify `web/src/lib/habitGap.test.ts`, `internal/habits/gap_test.go`, `go test ./internal/agenttools ./internal/sync`
- [x] 1.3 Every few days in the habit form, its summary, strings in every language; verify `web/src/app/habits/habitsScreen.test.tsx` and `make i18n-check`
- [x] 1.4 Guides (`habits`, `habit-days`, `recurrence`) and changelog fragment; verify `make docs-check`
- [x] 1.5 Look at the habit form at 390 px and on the tablet, light and dark, and attach the shots to the pull request
