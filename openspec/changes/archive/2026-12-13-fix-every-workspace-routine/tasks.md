## 1. Engine

- [x] 1.1 Namesake index and the label trigger and condition of an every-workspace routine (`internal/rules/workspace.go`, `worker.go`, `engine.go`, `notes.go`); verified by `TestEveryWorkspaceRoutineReadsLabelsByName` and `TestEveryWorkspaceNoteRoutineReadsLabelsByName` in `internal/rules/workspace_test.go` (Work's label fires and matches, a label of a workspace the owner left does not, a routine of Personal does not)

## 2. Checks and docs

- [x] 2.1 `go test ./internal/rules ./internal/ruleval ./internal/agenttools ./internal/mcp ./internal/httpapi`, `make docs-check`, `make openspec-validate`
- [x] 2.2 `docs/routines.md`, `docs/api.md`; changelog fragment `changelog.d/Fixed/fix-every-workspace-routine.md`
