# Proposal

## Why

A routine runs as the person over all their data, kept-away projects included. An AI assistant that may write routines could create one that finds the tasks of a project kept away from AI assistants, run it, and read the answer, or change and move those tasks through its steps. Its run records also name the items a run went over. "Keep away from AI assistants" promises that every assistant surface acts as if the project did not exist; routines were a way around it.

## What Changes

- While any project of the account is kept away, `create_routine`, `update_routine`, `run_routine` (a test run too) and turning a routine on answer the tool error `unavailable`; the person does those in the app. Turning a routine off and trashing one stay open: they reach nothing.
- A kept-away project's own routines are left out of `list_routines`, `get_routine` and the routine resources like its tasks.
- While any project is kept away, `list_routine_runs` and `get_routine_run` answer counts and codes only: no task or note id, changes, reason, Ask AI blocks, proposal or step ids.
- Docs: `docs/mcp.md` ("Projects kept away").

Not **BREAKING**: no new environment variable, no op change, no data model change.

## Out of scope

- A finer rule that builds a routine's view without the kept-away projects, so assistants keep routine management while a project is kept away. It needs its own change in the routines engine.
- The in-app routine screens, the REST routes with a session or a `full` token, and the engine's own runs: they are not assistants.

## Roadmap

No `ROADMAP.md` item covers it. It is hardening from an internal security review (December 2026).

## Capabilities

### Modified Capabilities

- `agent-project-exclusion`: a new requirement for routines while a project is kept away.

## Impact

- `internal/agenttools/routines.go` (`routineRows`, `refuseWhileKeptAway`, `runsWhileKeptAway`).
- Tests: `TestRoutineMCPToolsWhileKeptAway`, `TestRoutineRunRecordsWhileKeptAway` (`internal/httpapi/routines_mcp_test.go`).
