## Why

A routine set to Every workspace did not fire in a workspace other than the one it was made in (#2633). Its trigger or condition names a label by id, and labels belong to a workspace: a project moved to another workspace gets that workspace's label of the same name, and a label made there is another label too. So "When Errand is added" never matched Work's "errand", although the When card says Every workspace. Decision on the issue: Every workspace means every workspace the routine's owner belongs to.

## What Changes

- A routine of every workspace reads a label its trigger or condition names as that label in each of the owner's workspaces: the live labels with the same name (ignoring case and surrounding spaces) in a workspace the owner belongs to. Label added, Label removed, a note's Label added and the condition's labels (any, all, none) hold for any of them, on tasks and on notes.
- A label of a workspace the owner does not belong to never counts. A routine of one workspace and a shared project's routine keep the one label they name.
- The same engine serves the app, `POST /api/v1/rules/{id}/run` and `…/test`, and MCP `run_routine`, so all of them read labels the same way.

Out of scope: what a step writes (Change tasks adding Personal's label to a Work task keeps adding that label; a follow-up can pick the task's workspace's namesake), the editor's wording of a label of another workspace ("Errand (Personal)"), Find tasks (it already matches labels by name through the filter query). No data, op, API or setting change. Advances no ROADMAP.md item; a fix for #2633.

## Capabilities

### New Capabilities

### Modified Capabilities
- `routines`: new requirement "A routine of every workspace reads its labels by name".

## Impact

`internal/rules` (`workspace.go`: `namesakes`, `sameLabel`, `withNamesakes`; `worker.go`: the label trigger; `engine.go`: the condition; `notes.go`: the note trigger and condition), tests in `internal/rules/workspace_test.go`, `docs/routines.md`, `docs/api.md`. Server only: devices plan a run only after the server fired it.
