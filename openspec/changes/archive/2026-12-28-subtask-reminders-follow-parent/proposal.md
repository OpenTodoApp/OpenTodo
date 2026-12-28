# Proposal

## Why

The maintainer gave an undated subtask ("book it") a "30 days before" reminder, under a parent with a due date. The reminder was saved with its offset and no firing time, so it never fired, and the panel said only "No date · 1 reminder". A subtask with no date of its own is done for its parent's date (`subtasks` "Subtasks follow their parent in Anytime" already treats it so), so its relative reminder should count from that date.

## What Changes

- **Offset reminders count from the nearest dated task above.** A relative reminder on a task without a due date counts from the due date of the nearest task above it that has one; a deadline reminder on a task without a deadline from the nearest deadline above. A date of the task's own always wins.
- **They move with it.** Changing a task's due date or deadline recomputes, in the same batch, the reminders of the subtasks below that count from it; moving a task under another parent recomputes it and its subtree. Every writer does it: the web engine (and so the native screens), the REST API, CalDAV, rules, the agent tools; another member's change to a shared parent is followed by each member's own device, as for the task itself.
- **Reminders saved before** without a firing time get one on each device's next sync; one whose time has already passed is written dismissed, so nothing fires late in a burst.
- **Silent under a hidden parent.** A reminder never rings while the task is under a completed task (kept subtasks, already the rule) or under a task in the Trash (new: an assistant trashes one task without its subtasks).
- **The panel says where it counts from**: "Counts from the due date of “…”", or "Not scheduled: neither this task nor a task above it has a due date."

Not **BREAKING**: no op field, route, setting or environment variable.

## Out of scope

Absolute and location reminders (they do not count from a date). Default reminders for undated subtasks (they are added when a task gets a due date). Subtasks inheriting a date in any list or field.

ROADMAP item advanced: none (a fix after the maintainer's feedback).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reminders`: relative and deadline reminders count from the nearest dated task above; reminders wait under a task in the Trash.
