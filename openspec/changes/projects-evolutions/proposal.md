## Why

Small project evolutions from the issue round of 1 January 2027: a project that includes its sub-projects lists all their tasks in one run, with no way to see which sub-project each belongs to at a glance (#4064).

## What Changes

- With **Include sub-projects** on, a project's **Group by** also offers **Project**: the project's own tasks first, then each sub-project in the sidebar's order, headed by its path below the project. Turning sub-projects off reads as the sections again.

## Impact

- Web: `lib/listDisplay.ts` (`offeredGroups`), `lib/listGroups.ts`, `app/task-list/useListDisplay.tsx`, one guide, `docs/sync.md`.
- No op field, route or setting is added: `project_prefs.group_by` already carries a string.
