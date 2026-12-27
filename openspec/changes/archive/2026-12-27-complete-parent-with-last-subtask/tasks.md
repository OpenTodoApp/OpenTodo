## 1. Preference and completion

- [x] 1.1 `user_prefs.complete_parent` in the op Schema and the generated schema. Verify: `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, then `go test ./internal/sync`.
- [x] 1.2 The web engine completes finished parents in the same batch (single, bulk, without Undo). Verify: `cd web && npx vitest run src/lib/subtasks.parent.test.ts`.
- [x] 1.3 `complete_tasks` does the same on the server. Verify: `go test ./internal/agenttools -run TestCompleteTasks`.

## 2. Setting, docs and checks

- [x] 2.1 The switch in Settings → Tasks. Verify: `cd web && npx vitest run src/app/tasksSettings.test.tsx`, shots at 1280 and 390 px, light and dark.
- [x] 2.2 Changelog fragment `changelog.d/Added/complete-parent-with-last-subtask.md`, subtasks guide. Verify: `make docs`, `make docs-check`, `make openspec-validate`, `make i18n-check`.
