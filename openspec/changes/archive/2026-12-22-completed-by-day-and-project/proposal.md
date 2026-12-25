## Why

GitHub issue #3303 (a user retiring a custom review page): Completed should read "what I did, and for which area", day after day, with each project's colour, and projects should turn off and on without opening the panel. The maintainer chose variant A of the workbench proposal: a coloured edge per project block.

## What Changes

- Group by gains **Day, then project**: each day's heading, then one block per project in the order of its first completion that day, each with the project's colour on its inline-start edge. Native lists name the day in the first block's heading.
- Quick project chips above the list, one per project with completions (two or more), turn a project off and on: the same device narrowing as Display options' project list.

## Capabilities

### Modified Capabilities
- `web-app`: "Completed logbook".

## Impact

`web/src/lib/logbook.ts`, `completedDisplay.ts`, `listGroups.ts`, `app/task-list/ListGroups.tsx`, `app/surfaces/listParts.ts`, new lazy `app/completed/CompletedProjectChips.tsx`. Device-only, no op.
