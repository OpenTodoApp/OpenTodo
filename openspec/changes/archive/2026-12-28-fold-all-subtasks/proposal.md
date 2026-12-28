## Why

A project of long checklists (a warehouse's picking lists, 40 articles each) becomes one very long page, and each task has to be folded by hand (GitHub issue #3707).

## What Changes

- Collapse all subtasks and Expand all subtasks in a project's menu, in the list layout, while some task has subtasks. Per device, like folding one task.

## Impact

- `web/src/app/task-list/collapsedRows.ts` (`setCollapsed`), `useListScreen.tsx`, two strings in every catalog, `docs/projects.md`. No sync or server change.
