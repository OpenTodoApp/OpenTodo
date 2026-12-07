# Step through a subtask's siblings

## Why

A task page opened from a list steps through that list with the arrows and j/k. A subtask opened from its parent's page, when the list did not hold it, had no arrows, so going through subtasks meant returning to the parent each time (GitHub issue #2135).

## What Changes

- On a subtask's page that is not in the list it was opened from, the position, the up and down arrows and j/k step through its siblings in the order the parent lists them; each step replaces the page, so Back still returns to the parent. A subtask the list holds keeps stepping through the list, and a lone subtask shows no arrows.

Not **BREAKING**.

ROADMAP: not on the roadmap; GitHub issue #2135.

## Capabilities

### Modified Capabilities

- `web-app`: ADDED "Stepping through a subtask's siblings".
