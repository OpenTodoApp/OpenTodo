## Why

"Tax office on 2 January, remind me at 14:00" saves a reminder that counts from the due: five hours after 09:00, the time assumed for a date with no time. Once the task gets a time, or its time changes, the reminder moves with it, and the person who asked for 14:00 is reminded at another hour. pixari (31 December): a reminder written with a time of day stays at that time; one written as a distance ("5 hours after", "10 minutes before") keeps following the due.

## What Changes

- A reminder gains an optional `at_time`, the time of day it was typed with in quick add (web, server parse, CLI). Only relative reminders made from a typed time have it.
- When a task's due changes, the device or server that writes the due also writes the offset of each reminder with `at_time` again, so it fires at that time on the same day counted from the due as before. A date that moves keeps the time on the new day.
- The new offset needs no knowledge of the old due, so a device that syncs later, and an older app that only recomputes the firing time from the offset, land on the same instant.
- A reminder whose firing no longer shows its `at_time` (an older app moved it) or that is set again by hand loses `at_time` and follows the due as before.
- Reminders already saved have no `at_time` and do not change.

## Capabilities

### Modified Capabilities

- `reminders`: a relative reminder typed as a time of day keeps that time when the due changes.

## Impact

- `internal/sync/ops.go` (additive field `reminder.at_time`), `internal/zoned/attime.go`, `internal/httpapi/push.go` and `quickadd.go`, `internal/cli/cmd_tasks.go`.
- Web: `lib/reminderAtTime.ts`, `lib/reminderSource.ts`, `lib/ops.ts`, `lib/reminders.ts`, `lib/types.ts`.
- The native apps take reminders from the web layer and the server: no Swift or Kotlin change.
