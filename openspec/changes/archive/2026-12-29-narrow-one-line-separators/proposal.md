# Proposal

## Why

Opening task details can narrow a desktop list below 40 rem. One line then wraps properties below the title and loses the boundary between groups. Detailed already keeps that boundary. This extends the ROADMAP.md item `task-group-separators` for #3936.

## What Changes

Keep the existing separator between adjacent top-level groups at every desktop pane width in both layouts. A parent and its visible descendants stay together. Phone dividers, print, board cards, row spacing and the placement of properties are out of scope.

## Capabilities

### Modified Capabilities

- `task-list-presentation`: use one desktop separator rule in One line and Detailed.

## Impact

Only the web stylesheet and row layout guide change. No new setting, data, API or dependency.
