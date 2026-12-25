## 1. Scope

- [x] 1.1 `AwayScope.workspaces` and `AwayWhose.workspaceOf` (web), `AwayScope.Workspaces` and `Place` (server); covers checks them after the shared-project rule (vitest `src/lib/away.test.ts` "a chosen workspace covers"; Go `TestAwayOnlyChosenWorkspace`)
- [x] 1.2 The Away dialog lists the workspaces when there is more than one
- [x] 1.3 `POST /api/v1/away` `workspaces`, 404 for an unknown one; `ot away --workspace` (Go `TestAwayCommandWorkspace`)

## 2. Docs and checks

- [x] 2.1 `docs/away.md`, `docs/api.md`; vitest, Go tests, i18n-check, `make docs-check`
