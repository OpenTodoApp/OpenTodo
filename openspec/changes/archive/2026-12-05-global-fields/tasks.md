# Tasks

## 1. The resolver

- [x] 1.1 `internal/sync/fields.go`: `AllWorkspaces`, `FieldPlacement.Mine`, `Owns("*")`, global fields first in `ApplicableFields` (design D1, D2); the `field.workspace_id` schema comment names `"*"`. Verify: `go test ./internal/sync -run 'TestFieldVectors|TestGeneratedOpSchema'`.
- [x] 1.2 The TS twin in `web/src/lib/fieldTree.ts`; global cases in `web/src/lib/fields.vectors.json`, read by both sides. Verify: `go test ./internal/sync -run TestFieldVectors`, `cd web && npx vitest run src/lib/fields.test.ts`.
- [x] 1.3 Routine filters: `filter.FieldPlace.Mine` and `applies` in `internal/filter`, a global case in `web/src/lib/filter/evaluate.vectors.json`. Verify: `go test ./internal/filter ./internal/rules`, `cd web && npx vitest run src/lib/filter`.

## 2. Server, tools, import, reach

- [x] 2.1 `internal/httpapi/fields.go`: create with `"workspace_id": "*"`, names and limits across every project, workspace and project fields refuse a global field's name (design D3, D6). Verify: `go test ./internal/httpapi -run 'TestGlobalFields|TestWorkspaceFields|TestFields'`, including the 401 scenario.
- [x] 2.2 `internal/agenttools`: `list_projects` lists global fields first with `workspace_id` `"*"`. Verify: `go test ./internal/agenttools -run TestGlobalFieldsInTools`.
- [x] 2.3 `internal/importer`: neither `mapWorkspaces` nor `intoWorkspace` rewrites `"*"`. Verify: `go test ./internal/importer -run TestImportKeepsGlobalFields`.
- [x] 2.4 `internal/sync/reach.go`: a token limited to workspaces reads global fields and is refused when it writes one. Verify: the token scenario in `go test ./internal/httpapi -run TestGlobalFields`.

## 3. Web app

- [x] 3.1 `lib/fields.ts`: `createGlobalField` (through `createWorkspaceField` with `"*"`), names and limits across every project, workspace and project checks refuse a global field's name. Verify: the "global fields" tests in `web/src/lib/fields.test.ts`.
- [x] 3.2 `FieldsDialog` in global mode and the read-only "For every project" group in a workspace's and a project's dialog; the Fields row in Settings → Data → Projects (design D4). Verify: the "global fields" tests in `web/src/app/fieldsDialog.test.tsx` (with axe), `npm run typecheck`, `npm run build`, `make i18n-check`.

## 4. Docs and release

- [x] 4.1 `docs/custom-fields.md` ("Fields for every project"), `docs/api.md`, `docs/mcp.md`; regenerate the help. Verify: `make docs` and `make docs-check`.
- [x] 4.2 Changelog fragment `changelog.d/Added/global-fields.md` (Refs #2029) and the ROADMAP row. Verify: `make openspec-validate`, `make repo-check`.
