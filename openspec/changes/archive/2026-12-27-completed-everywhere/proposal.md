# Completed tasks at the end of every list

## Why

A person who tried OpenTodo for a day could not find the tasks they had ticked (Groceries, for the next round) and went back to their old app. A project can show them, but the choice is in the Project menu, off by default and on one device; the Inbox, Upcoming, Anytime, Someday, Assigned to me, labels and places cannot show them at all; Today hides them in Simple lists, the mode a new account starts in.

## What Changes

- Every list ends with a folded **Completed** group: the tasks it would hold if they were still open. Today keeps **Done today**, now in every mode.
- One **Completed tasks** row, Hide or Show, in the Display options of each list. The choice is personal and synced.
- In a project the choice moves from the Project menu to Display options, with **Keep completed tasks in place** under it.
- A project's board keeps its Completed column hidden until chosen.

## Capabilities

### Modified Capabilities

- `task-list-presentation`: the Completed group of every list; a project's group shown by default, its choice synced.
- `builtin-view-options`: Completed tasks on every built-in list and on places; shown by default.
- `list-display-options`: Completed tasks on projects and labels.
- `today-closed-list`: Done today shown in every mode unless hidden.
- `sections-and-boards`, `reusable-lists`: the choice's new home; no change in what they show.

## Impact

- Additive string fields on `project_prefs`, `label` and `user_prefs`; no migration, no new route, no environment variable, no dependency.
- A project where someone hid completed tasks by hand keeps hiding them on that device.
- Upgrading shows one folded line at the end of lists that have completed tasks.

## Out of scope

Saved views, Completed, Trash, the review, the calendar and the timeline keep what they do. Today does not keep completed tasks in place.
