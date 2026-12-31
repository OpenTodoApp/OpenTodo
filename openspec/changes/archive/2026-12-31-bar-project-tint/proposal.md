## Why

The add bar at the bottom was approved as the prototype showed it, and there the bar took the colour of the project the line names. The first build left that out. A tinted bar says at a glance where the task will go, before it is added.

## What Changes

- While the line names a project with a colour, the add bar's edge and a faint wash take that colour; the focus edge too. A grey project, or none, keeps today's look.
- High contrast keeps the plain border.

## Capabilities

### Modified Capabilities

- `web-app`: "The add bar at the bottom" gains the project's tint.

## Impact

`web/src/app/quickadd/BarSuggestions.tsx` (the tint from the line's project chip), `web/src/app/QuickAdd.tsx`, `web/src/index.css`, a story. No op, no server change.
