# Design: reminders on missed occurrence days

## D1 Derived, never written

The repeat's firing time is computed wherever a reminder is checked: web `repeatFireAt` (`reminderWatcher.dueReminders`) and Go `push.RepeatFireAt` (scheduler). It is the latest occurrence day O strictly after the due date whose firing (O's due instant plus the offset) is at or before now, when that is later than the stored `fire_at`. Floating dues are read in the device's zone on devices and in the user's zone on the server, as the stored `fire_at` already is.

Rejected: writing a new `fire_at` every day from the server. That is an op per reminder per day, it races with devices recomputing `fire_at` from the due, and it changes what the task panel shows as the reminder's time.

## D2 Latest occurrence

`Rule.Latest(due, target)` / `latestOccurrence`: interval rules count from the due date (`step(due, k)`, so month ends do not drift); pattern rules walk `firstAfter` (or `inPhaseAfter` anchored on the due date for every-N-weeks rules) from a short lookback before target. `until` bounds it, rules after completion have none. Shared vectors in `recurrence.vectors.json` ("latest").

## D3 Answered once per day

The existing fields answer each firing: `delivered_at` and `dismissed_at` at or after the repeat's firing time. The server records the push as before; a device dismisses as before. The next occurrence day's firing is later than both, so it fires again.

## D4 Server scan

`repeatQuery` reads only relative reminders already answered for their stored firing (so `dueQuery` skips them), stored within the last 400 days, whose task has a repeat rule in some scope; the task, the rule and eligibility are checked in Go. `NextDue` adds the next repeat firing so the job wakes for it.

## Impact

No data model change, no dependency. The scheduler does one more indexed query per pass, over open repeating tasks' reminders only.
