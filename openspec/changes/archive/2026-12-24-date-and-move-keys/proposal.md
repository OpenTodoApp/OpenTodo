# Proposal

## Why

A user who moved a whole Todoist setup to OpenTodo misses two list keys: one to give the selected task a date and one to move it to another project (Todoist's `T` and `V`). Today both take the actions menu (`.`) and a submenu, so two or three keys and a mouse-like hunt; only Process the Inbox has direct keys (`s`, `m`). Issue #3568.

## What Changes

- **`t` in a task list or board**: opens "Date for N tasks" (the dialog of the actions menu's Date → Pick a date…) for the ticked tasks, else the selected one: type `fri` or `3/11` or pick a day, Enter.
- **`Shift+M` in a task list or board**: opens the actions menu straight into Move to project, for the ticked tasks, else the selected one: type to find a project, Enter.
- Both registered in the shortcut registry, so they appear in the cheat sheet, the guide and the menu items' hints. The calendar, timeline and Plan keep `t` for "back to today"; their scopes win, as every scoped key does.

Out of scope: Todoist's exact keys (`v` already cycles a project's layout, `m` moves the current project on its page), a key for Move to section, and changes to the Inbox processor's keys.

ROADMAP: none (an enhancement from user feedback).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keyboard-shortcuts`: a requirement for the two list keys.

## Impact

- `web/src/lib/shortcuts.ts`, the list key hooks (`web/src/app/task-list/useListShortcuts.ts`, `web/src/app/useListKeys.ts`), `web/src/app/bulk/BulkActions.tsx` (export of the date dialog's opener, the hints on its items), tests, `docs/keyboard.md` (generated table) and a changelog fragment. No op, route, setting, string or dependency: the dialogs and their writes exist already.
