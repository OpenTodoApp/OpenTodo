## Why

Renaming a workspace in a short window puts the save bar on top of the Name field after the first character (#2253): the bar is sticky at the bottom of the page, so when the form runs on below the window it sits over the form's own rows, the field being typed in included. The person cannot see what they type, and the app's focus-not-obscured check only runs when the keyboard moves focus, not when a bar appears over a field that already has it.

## What Changes

- When the settings save bar appears or grows over the focused field, it asks the app's focus-not-obscured check (`lib/focusClearance`, already installed for focus moved by the keyboard) to scroll the field clear. Focus and the typing are not touched; the bar keeps its place and its behaviour. Focus outside the bar's column, or in a menu, sheet or dialog over it, moves nothing.

Out of scope: when the bar appears (it still appears on the first change, as the save rule says), the bar's look, the leave guard, focus moved by a pointer, and other sticky bars. Advances no ROADMAP item; a fix to the settings save rule.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `settings-navigation`: "Settings save behaviour" says the save bar never covers the focused field.

## Impact

- `web/src/ui/patterns/SaveBar.tsx`: calls `clearFocusOfBars` when the bar appears or grows; every settings form with a save bar gets it.
- No op, field, sync or server change.
