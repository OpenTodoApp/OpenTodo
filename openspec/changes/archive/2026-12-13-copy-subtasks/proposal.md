## Why

Some task trees are lists to reuse: recipes with their ingredients, trips with what to pack. Making a shopping list from the recipes chosen this week means typing the ingredients again (#2738).

## What Changes

- The task menu (one task or a selection) gets **Copy subtasks to project** when a chosen task has open subtasks. It opens the project picker, where typing a new name offers **Create “…”**.
- The open direct subtasks of the chosen tasks are copied as top-level tasks of the picked project (or the Inbox), in order, one per title (case and spaces ignored). Titles the destination already has open at its top level are left out, so the same list can be filled again.
- A copy keeps its title, notes, priority, labels and estimate. Its dates, repeat, assignee and own subtasks stay behind. The source tasks don't change.
- One undoable batch of ordinary ops, together with the new project when one is created.

Out of scope: keeping a link from a copy to its source, updating the list when the source selection changes, converting a task tree into a project or back (#1499, which moves the tree instead of copying it), quantities when the same item appears twice.

Roadmap: none; a small addition to `subtasks`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `subtasks`: copy the open subtasks of tasks to a project.

## Impact

- Web: `lib/copySubtasks.ts` (lazy), `app/bulk/BulkActions.tsx` (the item), `lib/bulk.ts` (whether a ticked task has open subtasks), `ui/ActionMenu.tsx` (a picker's Create closes the menu). Two new messages in every catalogue. No op field, route or migration: copies are created tasks.
- Docs: `docs/copy-subtasks.md` (with its screenshot scene).
