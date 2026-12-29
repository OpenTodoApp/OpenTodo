## Why

With People on, typing a new name in a task's Assignee field made the task wait on that name, but the person never reached People, so they had to be added a second time by hand (#3911).

## What Changes

- With People on, a name added from Assignee → Not in the app is also saved as a person, linked to the task as Waiting on, in one step of undo history and offline.
- With People off nothing changes: the task waits on the typed name only.

## Capabilities

### New Capabilities

### Modified Capabilities

- `people`: a new requirement, "A new name from the assignee field".

## Impact

`web/src/lib/personActions.ts` (`waitOnNewPerson`), `web/src/app/undoable.ts`, `web/src/app/AssigneePicker.tsx`, docs/people.md. No schema change: a person and a link, as when they are added on the People page.
