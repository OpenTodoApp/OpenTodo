# Duplicate in a task row's menu

## Why

Duplicate is in the task page's actions menu and on Shift+D, but not in the More actions menu of a task row, where people look for it first (GitHub issue #2490).

## What Changes

- A single task's row menu offers **Duplicate**, with Shift+D shown as its shortcut, to whoever may edit the task. It runs the existing duplication: the copy, with its open subtasks, below the task, as one undoable change.

Not **BREAKING**: no field, route or setting.

Out of scope: duplicating several selected tasks at once.

ROADMAP: not on the roadmap; GitHub issue #2490.

## Capabilities

### Modified Capabilities

- `web-app`: ADDED "Duplicate in a task row's menu".
