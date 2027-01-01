## Context

The 1.34.0 row (`0efebe5b`, before `bottom-bar`) is the reference. Later fixes to quick add that are not about the bar stay.

## Decisions

- **D1 The 1.34.0 row.** The files the bar changed go back to their state before it (`TaskListView`, `TokenSuggest`, `anchored`, `Tooltip`, `revealRow`, `announceAdded`, `stickyQuickAdd`); the bar's CSS, tint and chips-inside code are deleted.
- **D2 Suggestions under the row.** `QuickAdd`'s `bar` becomes `suggestions` (on for a list's row off the phone). The pills are no longer a floating layer: they sit at the end of the line under the field, after the chips, pushed to its far edge, so new chips never move them sideways.
- **D3 A still list.** While the row has focus or text, the line under it keeps one line of room (`min-height`), so chips coming and going never move the list. The pills' group fades in once (opacity only, `--duration-ui`, zero with reduced motion); a pill does not animate when the line changes.

## Risks

- A line with many chips wraps to a second line and still moves the list once; rare, and it was so in 1.34.0.
