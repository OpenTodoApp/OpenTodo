## Why

The add bar took the look made for a bar at the bottom of the window (a raised glass surface, the project's colour, chips inside over the text, every menu in one place) and kept it when it moved back to the top. The maintainer chose the list's add row as it was in 1.34.0. People also said too much moves while they type: the list jumps when chips appear and the suggestions slide sideways.

## What Changes

- A list's quick add is again the plain row of 1.34.0: same surface, place, chips and title preview under the field, menus under their buttons, the "Added to the bottom of …" note.
- Kept from the bar work: the microphone before voice capture is on, and the suggestions, now at the end of the line under the row.
- While the row is in use, the line under it keeps its room, so nothing under it moves as chips come and go; the suggestions fade in once and never slide.
- Removed: the raised bar surface, the project tint, chips inside the bar, the "one place" rule for the bar's menus, the glow on a new row.

## Capabilities

### Modified Capabilities

- `web-app`: the add bar requirements are removed; the suggestions move under the add row and keep it still.
- `design-system`: "Quick add field surface" no longer names the add bar.

## Impact

Web only (`QuickAdd`, `TaskListView`, `BarSuggestions`, overlay placement, `index.css`). No op, no server change, no new request. The phone is unchanged.
