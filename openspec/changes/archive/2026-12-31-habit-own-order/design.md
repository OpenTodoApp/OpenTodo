# Design

## Context

`useHabitsModel` sorts open habits by `due.time`, then title, and groups them by part of the day; the week board (from 640 px), the narrow rows, the phone screen and the sidebar all read it. Today's pills sort the same way on their own. Label pages, saved views and the day order already keep a personal manual order as an order list (`manual_order`, `user_prefs.today_manual_order`, manual-ordering "Manual order of a label page or saved view").

## Decisions

### D1. One personal order list on the settings row

`user_prefs.habits_manual_order` is a `kOrderList` (at most 500 distinct ids), written whole as one last-writer-wins value. It is personal like `today_manual_order`, so a shared or partner habit is ordered by each person for themselves, and moving never writes the habit's task row. Rejected: the task's `position` (it is the project's list order and is shared), and a field per habit (two devices moving different habits would interleave into an order neither chose).

### D2. Placed first, then today's order

Within a part of the day the habits in the list come first, in its order, then the rest by Remind me time, then title, as before. A move writes the part's habits from the top down to the moved one in their new order, merged into the stored list (other parts' ids keep their place), and drops ids of habits that no longer exist. A new habit is unplaced, so it comes after the placed ones. One list serves all parts: a habit moved to another part in its form keeps its id in the list and takes its rank there.

### D3. Ways to move, inside the existing patterns

Move up / Move down are the shared `moveItems` entries in the habit's menu (the board's and rows' "More ways to check in" menu and the phone's hold sheet), left out at the ends of a part. Alt+Up / Alt+Down on a focused row move it and keep the focus, as list rows do. On the board a mouse drag of a row (`beginDrag`, rows as drop targets of their own part only) drops before or after a row. Touch keeps the hold for the sheet, so the phone moves with the sheet. "Order changed" with Undo, through the shared undo of one `user_prefs` op.

### D4. No new screen or layout

No chrome is added: the moves live in menus and keys that exist, so the screen stays within the interface budget (one title row, five row properties, one scroll region). Alt+Up/Down are already the list reorder keys and are registered in the Habits screen's scope, so they don't conflict. The choice itself was taken by the maintainer in Factory (OT-1484), and recorded in `docs/design-decisions.md`; it revisits habits-home's "time then title" only within a part of the day.

## Data model impact

Additive only: `user_prefs.habits_manual_order` (order list, default `[]`, settings, not content). Regenerated `web/src/generated/opSchema.ts`, `internal/sync/testdata/schema_fixture.json` and the v1 surface snapshot. No dependency, no effect on image size or memory.

## Offline and convergence

The move is applied locally first through `mutate()`, so it works offline; it syncs as one op, and two devices converge to the newer whole list. Unknown ids are ignored when reading and dropped at the next move.
