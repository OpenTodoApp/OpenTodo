## 1. Fields

- [x] 1.1 `internal/sync/ops.go`: additive `task.billable`, `task.billing_text` (content), `project.billable`, `user_prefs.billing`, `user_prefs.billing_snippets` (content); `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; `go test ./internal/sync/... ./internal/e2ee/...`
- [x] 1.2 `web/src/lib/billing.ts`: `billingOn`, `isBillable(task, project)`, snippet parsing and writing, line insertion, suggestions; unit tests in `billing.test.ts`; `npm test`

## 2. Interface

- [x] 2.1 How you work: Billing switch and, while on, the Billing snippets row; copy in `settingsCopy.ts`; happy-dom test
- [x] 2.2 Task page and docked panel: the Billing group (lazy) with the Billable switch, the project's disabled state, the Billing text field, Add snippets and the suggestions; happy-dom tests for on, off, billable project, viewer, Add snippets and Tab on a suggestion
- [x] 2.3 Project menu: Billable tasks check item; test for the item's presence and the op it writes
- [x] 2.4 Strings in every catalog; `make i18n-check`

## 3. Filter, API, agents

- [x] 3.1 `web/src/lib/filter` and `internal/filter`: `billable` keyword, reserved word, evaluated with the project's flag; shared vectors; `npm test`, `go test ./internal/filter/...`
- [x] 3.2 REST: tests for PATCH with `billable` and `billing_text`, an invalid `billable` (400) and no credentials (401); `go test ./internal/httpapi/...`
- [x] 3.3 `internal/agenttools`: `billable` and `billing_text` in the task read shape and write properties; tests; `go test ./internal/agenttools/... ./internal/mcp/...`

## 4. Docs and checks

- [x] 4.1 `docs/`: the guide `docs/billing.md`, the `billable` term in `docs/filters.md`, the fields in `docs/api.md`; `make docs-check`
- [x] 4.2 Changelog fragment `changelog.d/Added/billable-tasks.md`
- [x] 4.3 `make check`, `make openspec-validate`
