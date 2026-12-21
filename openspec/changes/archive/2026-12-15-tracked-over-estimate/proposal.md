# Tracked time over the estimate

## Why

GitHub issue #3010: a person wants to see at a glance when a task has taken longer than its estimate, in the list and in the task's details, without opening Time entries and comparing two numbers. The row already reads `22m / 5m`, but nothing marks the overrun, and the task page shows the estimate without the tracked time at all.

## What Changes

- Once a task's tracked time is over its estimate, the tracked figure takes the danger tone: in the row chip only the left figure of `22m / 5m`, on the panel's How line the "22m tracked" part. At equality, or without an estimate, the usual tone.
- The task page's Estimate row (and the phone task page's) reads `22m / 5m` while the task has tracked time and Time tracking is on; it still opens the estimate editor.
- Everything is live: the running entry, a new or edited entry and a new estimate update the figures and the tone.

No new op field, no new route, no new environment variable: the figures are computed on the device from the entries it holds.

## Out of scope

- `0m / 5m` before any time is tracked: a task without entries keeps the plain estimate, as rows and Today's header already do ("Nothing tracked yet").
- Moving the panel's tracked part into its estimate part: the How line keeps "5m · 22m tracked", whose tracked part opens Time entries.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `time-tracking`: the tracked figure marks an overrun; the task page's Estimate row carries the tracked time.
