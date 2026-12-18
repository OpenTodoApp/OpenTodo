# Order by on a project board

## Why

GitHub issue #3113: a person who uses a project's Board to see their courses side by side has to drag cards into date order by hand, because Order by is offered only in the List layout.

## What Changes

- On a project's Board, the display panel (already opened by the header's display button for the layout choice) also offers **Order by** and the direction. It does not offer Group by, because the columns are the board's grouping, and it does not offer row options.
- Each column's cards follow the project's Order by. This is the same stored choice the List layout uses, so a project ordered by due date shows both its list and its board by due date. Manual order (ascending) shows the cards by position, as before.
- The Completed column keeps its most recent first.
- A drop among a column's cards, or a keyboard move, switches to Manual order, as in the list. A drop on a column (a move to another section) leaves the order alone.
- The `r` order keys work on the board too. The group keys do nothing there.

No new op field, no route, no environment variable. The order is the project's existing display fields (`sort_by`, `sort_dir` in the user's project preferences), written as before: offline first, converging per field.

## Out of scope

- A board-only order separate from the List's.
- Ordering saved views' boards, which already follow the view's order.
- The Timeline layout.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `list-display-options`: the Board layout offers Order by and follows it.
- `sections-and-boards`: a board column's cards follow the project's Order by.
