## Why

Renaming a workspace in a short window puts the save bar on top of the Name field after the first character (#2253): the bar is sticky at the bottom of the page, so when the form runs on below the window it sits over the form's own rows, the field being typed in included. The person cannot see what they type, and a keyboard user can tab into a field the bar hides (WCAG 2.2 "Focus Not Obscured").

## What Changes

- The settings save bar scrolls the focused field clear of itself: when it appears or grows over that field, and when focus moves to a field under it. Focus and the typing are not touched; the bar keeps its place and its behaviour.

Out of scope: when the bar appears (it still appears on the first change, as the save rule says), the bar's look, the leave guard, and other sticky bars (toasts already do the same). Advances no ROADMAP item; a fix to the settings save rule.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `settings-navigation`: "Settings save behaviour" says the save bar never covers the focused field.

## Impact

- `web/src/ui/patterns/SaveBar.tsx`: the bar scrolls the focused field above itself; every settings form with a save bar gets it.
- `web/src/ui/overlay/stack.ts`: `scrollerOf` is exported for it.
- No op, field, sync or server change.
