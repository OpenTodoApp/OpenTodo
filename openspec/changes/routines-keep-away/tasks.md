## 1. Routines and kept-away projects

- [x] 1.1 `refuseWhileKeptAway` in `create_routine`, `update_routine`, `run_routine` (test too) and turning a routine on; verified by `go test ./internal/httpapi -run TestRoutineMCPToolsWhileKeptAway`
- [x] 1.2 `routineRows` leaves out a kept-away project's routines; verified by the same test
- [x] 1.3 `runsWhileKeptAway` in `list_routine_runs` and `get_routine_run`; verified by `go test ./internal/httpapi -run TestRoutineRunRecordsWhileKeptAway`
- [x] 1.4 `go test ./...`

## 2. Docs and changelog

- [x] 2.1 `docs/mcp.md` "Projects kept away"; verified by `make docs && make docs-check`
- [x] 2.2 Changelog fragment `changelog.d/Security/routines-keep-away.md`; verified by `make repo-check`
- [x] 2.3 `openspec validate routines-keep-away --strict`
