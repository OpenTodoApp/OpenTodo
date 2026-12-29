## Decisions

### D1. Keys by position

One registry entry per position, `go.space1` to `go.space5` (`g 1` to `g 5`), section go, scope global, registered by `useSpacePositionKeys` in the shell. Each opens the home of the space at that position among the spaces that are on (`chooseSpace`), and does nothing when fewer spaces are on or with fewer than two (no switch). Turning a space off moves the digits of the spaces after it. `g` then a digit is free in the registry; vim counts come before `g`. The named keys stay.

### D2. The digit in the corner

While "Show shortcut hints" is on, each option shows its digit as a `Kbd` (`only`, `hint`) at its bottom end corner, half below the switch's edge, so it neither covers the icon nor changes the switch's size; the existing `.ui-kbd` rule hides it on a touch device without a keyboard. The tooltip names the space with its position key. The rail draws the same digit on each stacked icon.

### D3. Workbench

Variants A, B and C were shown as Proposals/space-switch-hints (source kept in the project files, not committed); B was chosen. Interface budget: no new row, destination or scroll region; five new registry entries without a conflict. No dependency, no image or memory impact.
