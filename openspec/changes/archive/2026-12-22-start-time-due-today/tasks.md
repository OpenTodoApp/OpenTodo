## 1. Today

- [x] 1.1 `inToday` keeps a task due today out until its start time; overdue tasks stay. Verify: `cd web && npx vitest run src/lib/startTime.test.ts`.

## 2. Docs and checks

- [x] 2.1 `docs/deadlines-and-start-dates.md` and changelog fragment `changelog.d/Changed/start-time-due-today.md`. Verify: `make docs-check`, `make openspec-validate`.
