# Find a person from the command bar

## Why

`Ctrl+K` finds any task, project, label, view, note and setting, but not a person: to open Marta's page one first has to go to People. The maintainer chose this on 2026-12-28 as one of six things worth taking from Monica, which searches everything in one place.

## What Changes

- The command bar lists the saved people under **People**, with their face, found by name, nickname, how to reach them, where they live and the line about them. Picking one opens their page.
- Nothing is listed while People is off. What to remember, gift ideas and details are not searched: a stranger looking at the screen should not read them because a word matched.

## Impact

- Spec: `command-palette`.
- Code: `web/src/app/palette`. No API, CLI or MCP change: `ot people` and `list_people` already search.
