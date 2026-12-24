# Design

## D1. The keys reuse the dialogs the actions menu opens

`t` sets the menu's follow-up dialog to "Date for N tasks" for the ids (ticked, else the selected row), exactly as Date → Pick a date… does; the pick runs the same bulk `due` write with Undo. `Shift+M` opens the actions menu with `startPicker = 'move'`, as `Shift+L` does with `labels`, so Move to project keeps its review step, every-workspace list and "Create …". A read-only row does nothing, as for the other edit keys.

## D2. Key choice

`t` is free in the list scope; the scopes that use it for "back to today" (timeline, calendar, Month, Quarter, Plan, Process the Inbox, Close the day, Notes) are their own scopes or views and override it in the registry, so the conflict test keeps passing. `Shift+M` is free everywhere (`Ctrl+Shift+M` is the notes editor's, in a text field). `v` and `m` keep their meanings.

## Data model

None: the keys call the existing bulk writes (ops through `mutate()`), so offline behaviour and convergence are those of the actions menu.

## Interface budget

No new chrome. Two shortcuts, registered in the registry without a conflict; the menu items Pick a date… and Move to project show them as hints.
