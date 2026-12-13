# Proposal

## Why

Checking in a habit that was overdue recorded the day it was first due, not today (GitHub issue #2798): a daily habit left for a week and checked in on Wednesday marked last Monday as done, and today stayed empty. People check in what they did today; past days have their own place in the thread and the month grid.

## What Changes

- **An overdue check-in records today.** For a habit without a target or an amount, on a scheduled day, the check-in writes today's record (done or tiny) and moves the habit to its next scheduled day after today, as completing it did; the days in between have no record and read as missed. One Undo takes back both.
- **Unchanged:** a check-in on a day the habit is not scheduled completes the late occurrence as before; target habits already record today (#2648); amount habits follow their tallies; editing past days, the API, CLI and MCP `log_habit` are unchanged.

## Capabilities

### Modified Capabilities

- `habits`: adds "Checking in an overdue habit".

## Impact

- `web/src/lib/habitActions.ts` (`checkIn`), its tests. No data change, no new op field, no new dependency.
