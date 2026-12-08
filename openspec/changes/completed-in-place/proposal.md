# Proposal

## Why

A person moving from Todoist asked for completed tasks to stay where they were. With **Show completed tasks** on, a project list moves every completed task into one Completed group at the end, newest first and flat: a completed parent such as "Abrechnung 2025" and its subtasks "12/2025" … "09/2025" end up as five unrelated rows, out of their order and away from their section or sub-project. For a project whose finished tasks are its record ("what did we bill, when, for what"), that loses the structure that made them readable. Todoist keeps them in place, struck through.

## What Changes

- **Keep completed tasks in place.** A second item in a project's **Project** menu, offered in the list layout while Show completed tasks is on. When on, the list shows its completed tasks where an open task with the same parent, section and position would be, ticked and struck through, and has no Completed group and no section "n completed".
- **Sub-projects too.** A sub-project open in place in that list shows its completed tasks in place as well.
- **Per project, per device**, like Show completed tasks itself; off by default, so nothing changes for anyone who does not choose it.

Not **BREAKING**: no new op field, entity, route, synced setting, mandatory env var or dependency.

Out of scope: the board (it keeps its Completed column), the timeline, reusable lists (always their Completed group), Today, Upcoming, labels and saved views; a sub-project whose tasks are all completed still offers no arrow, as today; syncing either setting.

Roadmap: adds a `completed-in-place` row to 0.20 "Everywhere" ([ROADMAP.md](../../../ROADMAP.md)).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-list-presentation`: a new requirement "Completed tasks kept in place".

## Impact

- Web: `web/src/lib/sections.ts` and `web/src/lib/liveData.ts` (the device preference), `web/src/lib/listGroups.ts` (`withCompletedInPlace`), `web/src/app/task-list/useListModel.ts` and `useSubProjectList.ts` (feeding the tree), `web/src/app/ProjectHeader.tsx` (the menu item), the catalogs (one string).
- Docs: `docs/completed-in-projects.md`.
- No server, sync or schema change.
