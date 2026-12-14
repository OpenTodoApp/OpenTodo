# Design: repeating reminders

## D1 One additive field

`reminder.repeat_minutes`: null (the default) or a whole number of minutes from 15 to 1,440, kind `repeat_minutes` (`internal/sync/kinds.go`, `MinReminderRepeat`, `MaxReminderRepeat`). Not content. It converges by per-field last-writer-wins like every reminder field, so it can be set offline. A location reminder ignores it (readers check the kind, as for `urgent`); the shape check is unchanged. Changing the interval does not move the firing time or clear the delivery state.

Rejected: a repeat rule for tasks more often than daily (the maintainer's decision on #1735), and writing a new `fire_at` after each firing (an op per reminder per interval, racing with devices that recompute `fire_at` from the due date, and the panel would show a moving time).

## D2 Derived firings, the stop rule

With stored firing F and interval N, the reminder's firing at time now is F + k·N for the largest k ≥ 1 with F + k·N ≤ now; there is none before F + N. It is derived wherever a reminder is checked: web `intervalFireAt` (`withRepeat`, used by `reminderWatcher.dueReminders`), `nextIntervalFireAt` (`nextFireAt`, used by `shellPublish.shellReminders` to arm the phone's next notification), and Go `push.IntervalFireAt` / `nextIntervalAt` (scheduler, `NextDue`). When a relative reminder of a repeating task also repeats on missed occurrence days, the later of the two firings applies (the earlier of the two next ones).

It stops when the task is completed or deleted, the reminder is deleted, or `repeat_minutes` is set to null. A snooze sets a new F, so the interval counts from the snoozed time. Completing an occurrence of a repeating task moves the series' due date, which moves a relative or deadline reminder's F into the future, so the interval stops there too; an absolute reminder of a repeating task keeps its F, so it does not repeat at all. Away periods, archived or trashed projects, kept subtasks and graduated habits hold a repeat firing as they hold any firing.

## D3 Answered per firing

`delivered_at` and `dismissed_at` at or after a firing answer it: the server records each push as before, a device dismisses as before, and the next interval is later than both, so it fires again. Nothing new is written.

## D4 Server scan

`repeatQuery` (`internal/push/repeat.go`) now also selects reminders answered for their stored firing that have a `repeat_minutes`, and reads their kind and interval; the occurrence path keeps its kind, rule and 400-day bounds. `repeatCandidate.firing` and `.next` combine both derivations.

## D5 One control

The time reminder editor (Edit in the chip's menu, Custom…, At a time…) gets one Select labelled Repeat, after the time fields and before Save: Doesn’t repeat, Every 15 minutes, Every 30 minutes, Every hour, Every 2 hours, Every 4 hours (a stored interval outside the list is kept as its own choice). Its labels reuse existing strings. A repeating reminder's chip ends with a repeat icon whose accessible name is the interval. No helper text, no new row of chrome, no new task property, no new shortcut: the interface budget is unchanged.

## Impact

One nullable field, no route, no setting, no dependency, no change to image size or memory. The scheduler's repeat query reads two more fields per candidate. Native shells are unchanged: they are handed the next firing as for missed occurrences, and get the following ones at the next publication (app opened, background refresh) or by push.
