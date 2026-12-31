# Design

## D1. The sheet is a view of the web app

`task-sheet` (args `ShellTaskRef` `{id}`) answers `ShellTaskSheet`: the title, whether it is done, its route, the words of When and its picks (Today, Tomorrow, Next week, No date, each a `ShellRowAction` with `selected` on the current one), Choose… (the `sheet` `date` intent the swipe sends now), the rows Project and Priority with their value, and for Priority the four choices; the sheet's words (`ShellTaskSheetWords`). A read-only task (a project shared read-only) carries no actions and `readOnly`. The view follows the task while the sheet is open, so a pick shows at once and a change made elsewhere arrives. A task that is gone or a locked account answers `not-found` or `locked`, and the shell opens the route instead.

## D2. Writes are the `task` intents

Each pick sends the intent the view prepared (`reschedule`, `clear-date`, `priority`, `sheet` `move` or `date`), so the writes, the Undo and the toast are the web app's. The title is the new action `rename` with `title` (optional field, additive), applied by `titleUndoable` as the task page does. Offline the writes go to the outbox as every write does.

## D3. Where it opens

A tap on a row of the native Today or a native list, on a phone layout, opens the sheet when the web app has the view (it answered once in this run); otherwise, and on a tablet, the row opens the task page as before. Swipe left opens it too. The sheet is the kit's bottom sheet (`Sheet`, as quick add: scrim, handle, drag to close) in the frame's sheet layer, shown once the view's first value arrives; a view that does not come within 1.5 s opens the route. Open details closes it and opens the route. The prototype's look: Calma colours from the kit, 44 pt targets.

## D4. Contract version

Fields and names added under `x-since` 3, the contract version not yet released with these additions; a shell of 1.31 never asks for the view, and a web app without it answers `invalid`, which the shell reads as "open the page".

Data model: none. Image size and memory: none.
