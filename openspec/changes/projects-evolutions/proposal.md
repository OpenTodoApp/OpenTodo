## Why

Small project evolutions from the issue round of 1 January 2027: a project that includes its sub-projects lists all their tasks in one run, with no way to see which sub-project each belongs to at a glance (#4064); and a board's columns move only from the section menu or the keyboard, not by dragging them like the cards (#3860).

## What Changes

- With **Include sub-projects** on, a project's **Group by** also offers **Project**: the project's own tasks first, then each sub-project in the sidebar's order, headed by its path below the project. Turning sub-projects off reads as the sections again.
- On a board, a section column can be dragged by its heading with a mouse or pen to a new place; a line shows where it lands. Touch keeps the menu's Move left and Move right.

## Impact

- Web: `lib/listDisplay.ts` (`offeredGroups`), `lib/listGroups.ts`, `app/task-list/useListDisplay.tsx`, `lib/sections.ts` (`moveSectionTo`), `app/boardColumnDrag.ts`, `app/BoardView.tsx`, two guides, `docs/sync.md`.
- No op field, route or setting is added: `project_prefs.group_by` already carries a string.
