# Delete a focused section heading with the Delete key

## Why

GitHub issue #3118: on a computer, Delete or Backspace moves the selected task to the Trash, but does nothing on a focused section heading. A section can only be deleted from its menu (or `.` then Delete section…).

## What Changes

- With a section heading focused, Delete or Backspace opens the same "Delete section…" confirmation as its menu: its open tasks move to "No section", and Undo restores it.
- The menu's Delete section… shows the key, and the shortcut is in the `?` sheet and `docs/keyboard.md`.

No data change: the deletion is the existing `deleteSectionUndoable`.

## Out of scope

- Delete on other focused rows (labels, views, projects): unchanged.
- A viewer's heading answers no key, as before.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `action-menus`: Delete on a focused section heading.
