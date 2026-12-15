# Tasks: Avoidance habits

- [x] 1. Add `habit_mode` and `slipped` to `internal/sync/ops.go` and regenerate schema (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`).
- [x] 2. Implement avoidance day states, stats, `KeptDays`, and `PlanLog` in `internal/habits/` and `web/src/lib/habits.ts` + `web/src/lib/habitLog.ts` + `web/src/lib/habitActions.ts` + `web/src/lib/habitDay.ts` + `web/src/lib/seriesSplit.ts`.
- [x] 3. Add avoidance vectors to `web/src/lib/habits.vectors.json` and verify both Go (`go test ./internal/habits/...`) and TS (`cd web && npx vitest run src/lib/habits.test.ts`).
- [x] 4. Expose `mode` and `slipped` in REST API, MCP agent tools, and CLI (`internal/agenttools/`, `internal/httpapi/habits.go`, `internal/cli/cmd_habits.go`) with Go tests.
- [x] 5. Update web and phone UI (`HabitForm`, `DayMark`, `DayMenu`, `Thread`, `HabitHistory`, `HabitYear`, `HabitRow`, `HabitBoard`, `HabitPage`, `TodayStrip`, `PhoneHabits`, `habitText`, `habitUndo`) and add unit tests.
- [x] 6. Add translations for all new UI strings across all 14 locale catalogs in `web/src/locales/` and verify `make i18n-check`.
- [x] 7. Update `docs/habits.md` and `docs/habit-days.md`, add `changelog.d/Added/habit-avoidance.md`, and run `make openspec-validate`, `make docs-check`, and `make check`.
- [x] 8. Back up local OpenTodo data, build Docker image `opentodo:avoidance-test`, deploy to `hyrule`, and verify on web and Android.
