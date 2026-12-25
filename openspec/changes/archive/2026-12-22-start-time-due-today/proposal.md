## Why

GitHub issue #3195: a task due today with a start time later today still showed in Today, so the start time did nothing for it. Repeating tasks always carry a due date, so their start time never worked. The maintainer chose that such a task leaves Today until its start time.

## What Changes

- A task due today or with a deadline today, whose start is today at a time still ahead, is out of Today (and its counts) until that time, like any task starting at a later time.
- A task due or with a deadline before today stays in Today whatever its start time.

## Capabilities

### Modified Capabilities
- `start-dates`: "Start time" lets a start time hold back a task due today.

## Impact

`web/src/lib/views.ts` (`inToday`). No op, no server change. Advances no ROADMAP.md item.
