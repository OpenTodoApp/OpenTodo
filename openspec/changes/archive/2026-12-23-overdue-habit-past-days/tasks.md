## 1. Web

- [x] 1.1 `editableDay` allows a due or upcoming day before the logical today; `setPastDay` plans through `planSetDay`, which acts on the day an overdue habit stands on as on its own day. Verify: `npx vitest run src/lib/habitActions.test.ts -t "the days of an overdue habit"`.
- [x] 1.2 The week board gives an overdue habit's days up to yesterday and today's check-in a control. Verify: `npx vitest run src/app/habits/habitBoard.test.tsx -t "overdue"`.
- [x] 1.3 The month grid offers Done, Tiny version and Skipped without Clear on those days. The phone's day strip lists an overdue habit on them, and its ring sets them. Verify: `npx vitest run src/app/habits/habitBoard.test.tsx src/phone/phoneHabits.test.tsx`.

## 2. Server

- [x] 2.1 `habits.Editable` and `habits.PlanLog` log these days as the app sets them. Verify: `go test ./internal/agenttools -run TestLogAnOverdueHabitsDays`, `go test ./internal/habits ./internal/httpapi`.

## 3. Docs and checks

- [x] 3.1 `docs/habit-days.md` and `docs/habits-phone.md` describe the overdue days, and the changelog fragment is `changelog.d/Fixed/overdue-habit-past-days.md`. Verify: `make docs`, `make docs-check`, `make openspec-validate`, `npm test` in web/, `go test ./...`.
