## Why

`q` focuses a list's own quick add where there is one and opens the command bar in Add mode elsewhere, so the composer depends on the screen (#2133). The issue asks for one shortcut that always opens the popup.

## What Changes

- `Shift+Q` opens the command bar in Add mode from every screen, with the screen's defaults. `q` is unchanged.

## Capabilities

### New Capabilities
- (none)

### Modified Capabilities
- `keyboard-shortcuts`: a key for the quick add popup.

## Impact

`web/src/lib/shortcuts.ts`, `web/src/app/palette/useCommandBar.ts`, docs `keyboard.md` and `quick-add.md`. No server change.
