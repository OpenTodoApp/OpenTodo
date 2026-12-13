## Context

`openTaskPanel` is the one way to open a task: it docks the task in the shell's panel slot on a page that keeps a split, and opens the task page otherwise. `PanelHost` draws the slot's occupant with `TaskDetail`. The overlay module (`ui/overlay`) gives every dialog Escape through one stack, focus kept inside and returned, and the page behind made inert.

## Decisions

- **D1 A value of the existing preference.** `user_prefs.task_open` gains `dialog`. It is synced like `panel`: how a person likes to read tasks is theirs, not the device's. Data model: no new field, no rename; older clients read `dialog` as `page` and never rewrite it. `PanelHost`, mounted once by the shell, tells `panel.ts` whether the account chose it.
- **D2 Where it applies.** From 1024 px (`DIALOG_QUERY`, the side panel's threshold), every open that would otherwise open the task page opens the dialog instead: lists, boards, the calendar, the palette. A page that docks tasks itself (the Inbox's and triage's split) keeps docking. Below 1024 px nothing changes, so the phone keeps its task page and a tablet keeps its sheet.
- **D3 The same content as the docked task.** The dialog shows `TaskDetail` (`variant="dialog"`): its header with the checkbox, title, menu (Expand opens the page) and Close, then the facts, fields, subtasks, attachments, notes and timeline, in a card up to 56 rem wide and 56 rem tall that scrolls inside. The occupant stays a docked task in `panel.ts` (`?task=` in the address, a subtask or parent opens in the same dialog, a route change closes it); only the frame differs.
- **D4 The frame is lazy and uses the overlay module.** `TaskDialog` is loaded the first time a task opens in it, so the entry chunk gains only a few lines. It registers with `useOverlay` (`blocking`): Escape closes it unless a picker above it is open, focus stays inside and goes back to the row, and the page behind is inert. A click on the scrim closes it. It enters and leaves with the dialog motion.

## Interface budget

No chrome is added to any list: the dialog is an overlay, not a row or a region of the page. It adds one scroll region (the card's body) while open and hides none of the task's properties. No new shortcut. Settings gains one segment in an existing control.

## Risks

- A long title or many facts fill the card: its body scrolls, the header stays.
- Image size and memory: unchanged (no dependency).
