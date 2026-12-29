## Why

A right-click on a row of the Notes list opened the note's menu at the row's More button, at the far end of a wide window, so the pointer had to cross the whole list every time (GitHub issue 3965). A task row's menu opens at the pointer (action-menus "Right-click opens the row's menu"), and a person expects the same of a note row.

## What Changes

- A right-click on a note row in the Notes list opens the note's menu at the pointer. The More button still opens it at the button, a touch long press is unchanged (a sheet on a phone), and closing the menu gives the focus back to the row.

## Impact

- `web/src/app/notes/NoteRow.tsx` (the row and NoteMenu), a component test.
- No data, server or API change.
