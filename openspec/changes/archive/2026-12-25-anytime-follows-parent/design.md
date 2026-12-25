# Design

## D1. "Not available now"

A task above a subtask holds it back when it is open and one of these is true:

- `start` is `someday`;
- `start` is a date after the viewer's logical today (a start today, at any time, has come: the rule reads dates only, so the server, which keeps no clock time for it, agrees);
- `sector` is a period whose first day is after today. This week, This month, This quarter and carried sectors have begun, so their subtasks stay; a week two weeks out, Next month and later hold them back;
- it is blocked by an open task (task-dependencies "Blocked state is derived", cycles broken as everywhere).

The walk goes up `parent_id` to the top, stopping at an unknown id or a loop. Completed ancestors are skipped (their subtasks are already kept out of every list by `subtasks` "Kept subtasks").

A do-on date or deadline on the parent does not hold its subtasks back: they are when the parent is due, not when it can be started.

## D2. Where it lives

- Web: `web/src/lib/heldBack.ts` (`heldBack`, `unavailable`, `sectorAhead`), used by `tasksForView` and `patchViewTasks` for Anytime and by the on-device assistant's `list_tasks` (which also learns that a sector takes a task out of Anytime, as the app already does).
- Server: `internal/inbox/held.go` (`HeldBack`), used by `internal/agenttools` (`list_tasks` and the `opentodo://views/anytime` resource) and `internal/cli` (`ot list --anytime`).
- Both run `web/src/lib/heldBack.vectors.json`.

Native screens draw the lists the web engine computes, and no widget lists Anytime, so nothing changes in Swift or Kotlin.

## D3. Incremental updates

Anytime's list follows a write from the rows it changed (incremental-list-updates D2). A change to a task with subtasks, or to a task that blocks a task with subtasks, can move a whole subtree, so the list is then worked out in full; every other change is patched as before, with the changed row tested against its ancestors in the snapshot.

## Data model

None: derived from `parent_id`, `start`, `sector`, `blocked_by`, `completed_at` and `deleted_at`, which already sync. Convergent and offline by construction. No dependency, no effect on image size or memory.

## Interface budget

No screen changes layout: Anytime lists fewer rows. No chrome, property or shortcut is added.
