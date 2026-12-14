# Tasks

- [x] 1.1 Fill rule by priority in `web/src/lib/closedList.ts` and `internal/closedlist`, priority passed from the web, `today_summary` and `ot today`. Verify: the shared vectors "priority first…", "priority before Earlier…" and "focus and taken tasks keep their slots ahead of priority" pass in `closedList.test.ts` and `go test ./internal/closedlist`.
- [x] 1.2 Today on the web: a P1 added to a full day takes a slot. Verify: `closedListToday.test.tsx` "a new P1 task on a full day takes a slot and the last one waits".
- [x] 1.3 Settings copy and translations, the `today_summary` description (goldens), `docs/today-limit.md`, `docs/cli.md`, `docs/architecture.md`, a changelog fragment, `make docs`. Verify: `node scripts/i18n-check.mjs` and `make docs-check` pass.
