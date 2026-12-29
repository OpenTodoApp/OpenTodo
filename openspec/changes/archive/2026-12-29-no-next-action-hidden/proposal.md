## Why

A project with "Needs a next action" off is a plain list (reminders, insurance, finances). The app still picked its first task as the next action, listed it under Anytime's First task per project and on its review card, where it meant nothing and could not be removed (#3838).

## What Changes

- A project that needs no next action has none: Anytime with First task per project leaves it out, and its weekly review card has no Next action line.
- Its tasks stay where they are everywhere else. Nothing is written; the rule is derived on the device.

## Capabilities

### Modified Capabilities

- `method-views`: "Projects that need no next action are not flagged" becomes "Projects that need no next action have none", which no longer lists such a project's next action.
- `project-organization`: "Needs a next action setting" points to the renamed requirement.

## Impact

`web/src/lib/method/rules.ts` (`nextActionOf`), `web/src/app/review/ProjectWalk.tsx`, the shared vectors `internal/digest/testdata/next_action_fixture.json` (the server reads only `withoutNextAction`, unchanged), docs/method/place.md.
