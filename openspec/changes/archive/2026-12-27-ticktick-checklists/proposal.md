# TickTick checklists arrive as they were

## Why

[Discussion #1570](https://github.com/OpenTodoApp/OpenTodo/discussions/1570): a person moving from TickTick found the import "practically unusable". Of a checklist task, every line of the description became a subtask, all items became one subtask with their titles run together, and the subtasks of a completed task arrived open, as work to do.

## What Changes

- The text of a checklist task that belongs to no item stays its description.
- Every item becomes its own subtask, also when the backup writes several on one line.
- The items of a completed or abandoned task arrive completed, at the task's completion time.

Out of scope: tasks already imported (undo that import, then import again), and TickTick subtasks that are tasks of their own (`parentId`), which keep their own status. No new op field, route, dependency or environment variable. ROADMAP.md: none.

## Capabilities

### Modified Capabilities

- `data-import`: "TickTick structure".
