# Design

## D1. The options live in the Completed view's own panel

The panel keeps its rows: Group by, then a new Order row (Newest, Oldest), then Show on rows with the chips and look of every other list's panel (`DisplayOptionsBody`), then the projects Combobox. The rows a page shows follow the chosen Show on rows exactly as on other lists (`hidden` passed to the row renderer); on the phone too. The display button is marked while any option differs from its default. The panel still loads lazily with the button.

No new screen or pattern: the panel reuses the Group by select, the Show on rows chips and the select row of the existing display panels (`web/src/app/views/DisplayOptionsBody.tsx`), so no workbench proposal.

## D2. Week, month and none

Completions are grouped by the logical day they happened, then by the first day of that day's week (the person's week start) or the first of its month; consecutive completions of the same period form one group, so newest and oldest first both read in order. By None the shown completions are one group without a heading. Grouped by project, each project's group is placed by its first completion in the chosen order.

## Data model

None on the server. The device value `completed.display` gains `order` (`newest` | `oldest`) and `hidden` (row properties turned off); a missing or unknown value reads as the default, so values stored before this change still read as before. Nothing is synced, so nothing converges; everything is computed from local data, offline included.

## Interface budget

No chrome is added above the list (the options are in the existing popover). Rows show at most the properties they showed before; Show on rows can only remove some.

## Size

No dependency. The panel is in the lazy Completed chunk; the list model adds a few hundred bytes for week and month grouping.
