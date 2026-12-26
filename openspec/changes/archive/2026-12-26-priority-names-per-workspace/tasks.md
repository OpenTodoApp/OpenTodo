# Tasks

## 1. Data

- [x] 1.1 Add `workspace_priority_names` (string, default `""`, `Content: true`) to `user_prefs` in `internal/sync/ops.go` `Schema`; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; verify `go test ./internal/sync/... ./internal/e2ee/...` and that the generated `ContentFields` lists the field
- [x] 1.2 Export carries the field and an import keeps it like `calendars_hidden` (ids of another server's workspaces match nothing); verify `go test ./internal/importer/...`

## 2. Client

- [x] 2.1 `readWorkspacePriorityNames`, `resolvePriorityNames` in `web/src/lib/priority.ts` (malformed reads as none, locked reads as none, per-level fallback); verify `priority.test.ts`
- [x] 2.2 `setWorkspacePriorityName`, `resetWorkspacePriorityNames` in `web/src/lib/priorityWrites.ts` (other workspaces kept, keys sorted, empty entries dropped, `""` when none); verify `priority.test.ts`
- [x] 2.3 `DateTimePrefsProvider` resolves for the current workspace, general names in All workspaces; verify a `priorityNamesCard.test.tsx` case switching workspace
- [x] 2.4 Priorities card in `WorkspaceGeneral.tsx` with placeholders and Reset for this workspace, shown with two or more workspaces; verify `priorityNamesCard.test.tsx`, a story, shots at 1280 and 390 px light and dark
- [x] 2.5 Strings in every catalogue; verify `make i18n-check`

## 3. Documentation and release

- [x] 3.1 `docs/priorities.md` "Other names in a workspace" and the `docs/e2ee.md` field list; verify `make docs` and `make docs-check`
- [x] 3.2 Changelog fragment `changelog.d/Changed/priority-names-per-workspace.md`
- [x] 3.3 `make check`
