# Design

## D1. The source date

`readSource` (web, `web/src/lib/reminderSource.ts`) and `zoned.ReminderSource` (Go) walk up `parent_id` from the reminder's task to the first task with the date of the reminder's kind: `due` for relative, `deadline` for deadline. The walk ignores completion (a completed parent stays the source; D5 keeps the reminder silent then) and stops at an unknown id or a loop. Both run `web/src/lib/reminderSource.vectors.json`. The firing time is computed from that date exactly as before (`relativeFireAt`, `deadlineFireAt`, 09:00 local for a date without a time).

## D2. Who recomputes

Firing times stay stored fields written in the same batch as the date they follow, so the existing convergence argument holds (the due op and the fire_at ops share the batch's HLC stamp).

- Web: `reminderFollowUps` in `mutateMany` (`ops.ts`). Roots are the batch's tasks whose `due` or `deadline` changed, or whose `parent_id` changed while they have no such date of their own. From each root it collects the subtasks below without that date, reading the batch's own patches over the database, and recomputes their reminders. A subtask with its own date ends the descent.
- Server: `reminderOpsForTaskAs` (`internal/httpapi/push.go`), the one hook that REST, CalDAV, rules, occurrence actions, away mode, habits and agent writes already call, does the same over the user's live tasks.
- Shared projects: `followSharedDueChanges` (after each pull) now also follows arriving `parent_id` changes and walks the subtree, writing only reminders whose time changed.
- Creating or editing a reminder (web `addReminder`/`updateReminder`, REST `completeReminderBody`, agent tools `add_reminders`/`update_reminders`) computes from the source.

## D3. The panel

`RemindersField` reads the source with `useReminderSource` (a live query over the ancestors, only when the task has no date of its own) and shows one line under the reminders: the parent it counts from, the "no due time, 09:00" note for its own date-only due, or "Not scheduled: neither this task nor a task above it has a due date." The preset menu offers deadline reminders when a task above has a deadline. No new control; the row keeps its layout.

## D4. Reminders saved before

`fillInheritedReminders` runs after a completed pull: each live relative or deadline reminder with no firing time on an open task gets the time it counts to now. A time already past is written with `dismissed_at` set, so the watcher, the push scheduler and the native shells see it as answered and nothing fires late. It is idempotent (a reminder with a time is skipped). Several devices may write the same values; last-writer-wins converges on one.

## D5. Silence under a hidden parent

A subtask under a completed task is kept (keep-open-subtasks) and already fires nothing. A subtask under a task in the Trash is new: the web watcher (`keptAmong(…, true)`), the native shells' schedule (`withoutWaiting`) and the push scheduler (`keptTask`) treat it like a task in the Trash: not delivered, nothing recorded, delivered once after a restore. It applies to every reminder on such a subtask, since the subtask is hidden either way.

## Data model

None: derived from `parent_id`, `due`, `deadline` and `deleted_at`. No dependency, no effect on image size; the server reads the user's task list once per date-changing write that already read the reminder list.

## Interface budget

One muted line under the reminders, in place of the line that was there; no chrome, property or shortcut is added.

## Security

The walk reads only tasks the writer can already read (`sync.List`/`Get` for the user, the device's own database). Reminders stay in the user's personal scope; another member's device never writes them. Loops and missing ids end the walk; depth is bounded by the task count.
