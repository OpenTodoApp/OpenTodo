---
title: Time tracking
summary: Track the time you spend on a task with a start and stop, add past work by hand, compare it with the estimate, and export it as a CSV.
audience: user
section: Reference
specs: [web-app, statistics, time-tracking]
screens: [features/time-tracking]
order: 25
---
# Time tracking

A task can carry an [estimate](time-blocking.md); time tracking records what it actually took. Each stretch of work is one **time entry**: when it started, when it ended (nothing while it runs) and an optional note. Entries are stored on your device first, work offline and sync like your tasks.

## Start and stop

- In any task list, select a task and press <kbd>y</kbd> to start tracking it; press <kbd>y</kbd> again to stop. With the task panel open, <kbd>y</kbd> acts on the open task.
- The row's actions menu (<kbd>.</kbd>) and the panel's **⋯** menu offer **Start tracking** or **Stop tracking**.
- Only one entry runs at a time: starting another task ends the running entry at that moment.
- Completing the task you are tracking stops the entry in the same step.

Completed and deleted tasks offer no start, and viewers of a shared project cannot track.

## The running indicator

While an entry runs, a pill in the sidebar's bottom row takes the place of your name: the elapsed time and the task's name, `1:05 · Write the report`, with a **Stop** button inside it; activate the pill to open the task. With the sidebar collapsed to icons it shows the time alone and opens a menu with **Open the tracked task** and **Stop**. On a phone the bar shows the time as a pill that opens a sheet with **Open** and **Stop**. While a [Focus](focus.md) session runs, the pill is its timer: activating it, or **Go to Focus** in the collapsed sidebar's menu, takes you back to the Focus screen, and on a phone the bar's pill opens Focus directly. During its break the pill reads `Break 4:32`, with **End the break**. The time counts in minutes, then as hours and minutes from one hour, and turns to a caution colour after 12 hours in case you forgot to stop. Screen readers hear it once when tracking starts and once when it stops.

If you stop the entry on another device, the indicator disappears here after that device syncs.

## Time entries

Choose **Time entries** in a task's **⋯** menu, or select the time tracked on its How line in the side panel. A task's row and its details show its time with its subtasks', for example "2h with subtasks". Time entries lists the task's entries, newest first, with their day, times, duration and note, and in a shared project who tracked each one. It shows the total (and, when its subtasks have time too, **With subtasks**: the task's time plus theirs at every depth, completed ones included), **Start tracking** or **Stop tracking**, and **Add time**:

- Type a duration, `45m`, `1h30` or `90` (minutes). On today it ends now; on another day it ends at 17:00.
- Or choose **Enter a start and an end** and type both times.
- Add a note if you like.

An end before the start is refused. The **⋯** menu of each of your own entries edits its start, end and note, or deletes it. Other members' entries can be read, not changed. The start, the end and the note are separate fields, so edits made on two devices at once are both kept.

## Tracked against estimated

Once a task has entries, its row shows the tracked time with the estimate, `35m / 1h`, or `35m tracked` without one. It takes the estimate's place in the line under the title, as one item. A running entry counts up to the current minute. A task's **Subtasks** heading adds up their estimates at every depth and says what is left, `3h left of 3h 45m`; the task's own estimate is not in it. Rows, the How line and Time entries show the task's total, everyone's entries included. Once the tracked time is over the estimate, the tracked figure turns red, in the row and on the How line; at exactly the estimate it stays in the usual colour. The task page's **Estimate** row reads the same `22m / 5m` and still opens the estimate.

A [repeating task](recurrence.md) is one task that moves on to its next date, so its entries stay on it from one occurrence to the next. Its total against the estimate counts only the current occurrence: the entries that started since it was last completed (or, for a [habit](recurrence.md#habits), skipped). An entry counts whole for the occurrence it started in. Time entries still lists every entry and adds **All occurrences** with their sum under the total. Skipping a repeating task that is not a habit leaves no record of the skipped day, so its time stays with the next occurrence. Statistics, the CSV export, Today's tracked total and the routine step **Tracked time** count every entry by the day it started, as before. The filter term `tracked`, the routine condition on tracked time and `tracked_minutes` for [AI assistants](mcp.md) also keep counting every entry, as in 1.0; `tracked occurrence` and `tracked_minutes_occurrence` give the current occurrence.

Today's header adds `3h planned · 1h 20m tracked`: the estimates of the open tasks listed, and your own entries that started today, each counted whole on the day it started even across midnight, with your [day start](dates-and-times.md#when-a-day-ends) applied. Select the tracked total to see [today's entries](#entries-in-statistics).

## Entries in Statistics

[Statistics](statistics.md) lists the period's entries under its tiles, newest first, and offers **Today**, compared with yesterday: the task, start and end, duration and note, and the day when the period is longer than today. They are your own entries, the ones the Tracked tile counts. A running entry counts up. Select one to open its task with Time entries open and correct it; Back returns to the same period. The ten newest show first, and **Show more** adds more. Select the tracked total in Today's header to open Statistics on today. **Group by** beside the list shows the entries by task, or by top-level task with its subtasks' time, with the total and the number of entries; the choice stays on the device.

**Export time entries** there downloads the same period as a CSV, which also holds other members' entries in a shared project.

## Statistics, filters and quick add

- [Statistics](statistics.md) shows the time you tracked in the period, per day and per project, and [lists its entries](#entries-in-statistics).
- The filter terms `tracked` and `tracked > 1h` list tasks by their tracked time, every entry counted; `tracked occurrence > 1h` counts a repeating task's current occurrence only; see [Filter queries](filters.md).
- In [quick add](quick-add.md#time-spent), `30m/2h` means 30 minutes already spent and a two-hour estimate.

## Export

**Export time entries** in Statistics downloads a CSV of the chosen period, today included, made on your device. Its columns are `date`, `start`, `end`, `minutes`, `task`, `project`, `labels` (joined by `;`) and `note`, then one column per custom field of the projects present. Times are in your time zone, a running entry has no end and counts up to the export, and the file starts with a byte-order mark so spreadsheets read it as UTF-8. The server writes the same file for `ot time export` and the API; see [Command-line client](cli.md#time) and the [HTTP API](api.md#time-entries).

## Shared projects and encryption

In a shared project every member reads every entry, and each entry names its author. Only the author edits an entry; the author, project admins and the owner can delete it. Statistics and Today count only your own entries.

With [end-to-end encryption](e2ee.md) the note is encrypted on your device; the times stay readable so the server can total and export them. The server's CSV and AI assistants then show `[encrypted]` for the note.
