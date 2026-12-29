# Tasks

## 1. Sync

- [x] 1.1 `created_by` in the task schema (`internal/sync/ops.go`), generated `web/src/generated/opSchema.ts`; `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`
- [x] 1.2 `StampCreatedBy` in `ApplyStrict`, creations only; `go test ./internal/sync -run 'TestStampCreatedBy|TestApplyStrictStampsCreationOnly'`
- [x] 1.3 `checkCreatedBy` refuses later writes with `created_by_set`; `go test ./internal/sync -run TestCreatedBySetOnce`
- [x] 1.4 `recordFields` copies the series' value; `go test ./internal/sync -run TestRecordCopiesSeriesCreatedBy`

## 2. REST and assistant tools

- [x] 2.1 Task JSON carries it; `go test ./internal/httpapi -run TestRestTaskCarriesCreatedBy`
- [x] 2.2 `createdByOK` on create and PATCH, the refusal answer, `occurrenceFixed`, `splitFixed`, agent-token creates; `go test ./internal/httpapi -run TestRestCreatedByIsNotWritable`
- [x] 2.3 A record keeps the series' creator; `go test ./internal/httpapi -run TestRestOccurrenceRecordKeepsSeriesCreator`
- [x] 2.4 `created_by` in the assistant task view (`internal/agenttools/data.go`); `go test ./internal/agenttools`

## 3. App

- [x] 3.1 `withCreatedBy` in `mutateMany`, `recordFields`, cross-scope copies, History hides it; `npx vitest run src/lib/createdBy.test.ts`, `npm test`, `npm run typecheck`

## 4. Docs

- [x] 4.1 `docs/sync.md`, `docs/api.md`, `docs/mcp.md`, `docs/openapi.json` (`UPDATE_OPENAPI=1`), `internal/cli/schema/task.json` and its golden, changelog fragment; `go test ./...`
