## Context

A project's display options (`list-display-options`) are stored per project in the user's preferences row and drive the List layout. Until now the Board ignored them, and its display panel showed only the layout choice.

## Decisions

### D1. The board follows the project's one Order by

The board sorts each column's cards with the comparator the list uses (`orderColumns` in `web/src/lib/listGroups.ts`, built on `displayOrder`). It uses the project's stored Order by, so no new field is needed and List and Board never disagree about which order the project is in. The alternative was a board-only order, which would need a new op field and a second control for what people think of as one choice. It was not taken.

Manual order (ascending) leaves the columns exactly as before. The Completed column keeps its specified most-recent-first order.

The panel on a board shows Order by and the direction only. Group by is left out because the columns are the grouping. Row options are left out because they are about list rows.

Moving a card follows "Moving a task switches to manual order": a drop among cards, or a keyboard move, switches the project to Manual order first. A drop on a column is a section move, and the order stays.

## Data model

None: the existing `sort_by` and `sort_dir` project preferences.

## Interface budget

No new chrome: the board's existing display button gains two controls in its popover. No new shortcut: the existing `r` order keys now also apply on a board.
