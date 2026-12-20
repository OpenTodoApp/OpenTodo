## Why

Processing the Inbox, a task sometimes needs a project that does not exist yet. The Move picker only lists existing projects, so the review stops: leave, create the project, come back, move again (#2994).

## What Changes

- The task menu's **Move to project** picker (one task or a selection) and the Process mode's Move picker (`m`) offer **Create “…”** for a typed name no project has. Choosing it creates a top-level project with that name in the current workspace and moves the task (or the ticked tasks) into it, as one step with Undo, which removes the project again.

## Capabilities

### Modified Capabilities

- `bulk-actions`: a new requirement, Move to a new project.
- `inbox-triage`: a new requirement, Move to a new project while processing.

## Impact

- `web/src/lib/undoActions.ts` (`moveToNewProjectUndoable`), `web/src/app/undoable.ts`, `web/src/app/bulk/BulkActions.tsx`, `web/src/app/ProjectPickerField.tsx` (optional `onCreate`), `web/src/app/TriageView.tsx`, `docs/bulk-actions.md`, `docs/process-the-inbox.md`.
- No op, field or route change; no dependency.

Out of scope: choosing a parent (a sub-project) in the picker, the phone's Process sheet (its project list has no search field) and the native Android picker. Advances issue #2994 (no ROADMAP row).
