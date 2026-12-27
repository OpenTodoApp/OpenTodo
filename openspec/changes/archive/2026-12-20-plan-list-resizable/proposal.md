# Resize the planning list

## Why

GitHub issue #3234: the Calendar's planning list keeps a fixed width beside the grid, so long task titles are cut and a wide screen cannot give the list more room. A docked task can already be resized from its left edge.

## What Changes

- From 1024 px the planning list's left edge is a resize handle, the same one a docked task has: drag, ← and → (16 px, 64 px with Shift), Home or a double click for the default.
- The handle is named "Resize the planning list". Its width is kept on the device under its own key, separate from the task panel's, and never synced.
- The same limits as the task panel: at least 22 rem, at most the window's width less 38 rem (64 rem cap).

No new op field, no route, no environment variable.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `time-blocking`: the planning list's width.
