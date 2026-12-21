# Change when a completed task was completed

## Why

A task ticked off late, or ticked on another day than the work was done, keeps the wrong completion time for good: the app shows no completion time on the task and offers no way to change it (GitHub issue #1667). The REST API already takes `completed_at` on a completed task; only the app is missing it.

## What Changes

- A completed task's facts show when it was completed: in the task panel the When line ends with "completed Tue 12 Oct, 14:05", on the task page and the phone's task page a **Completed** row reads "Tue 12 Oct, 14:05".
- Activating it opens a **Completed** editor with **Day** and **Time**. Leaving a field or Enter writes the new `completed_at` as one operation and one step of undo history; who completed the task stays as it was. A moment still to come is refused with "Choose a moment that has passed."; Escape discards the draft.
- Viewers read it as text. An open task has no such fact.

Knock-on effects follow from the one field, as any completion does: Completed's day groups, statistics and the activity read the new time; a recurring series is not moved, since only the completed task or occurrence record changes.

Not **BREAKING**: no new op field, no migration, no new route, no environment variable.

Out of scope: changing the completion time of several tasks at once, from a list row or from the CLI, and changing a habit's check-in time (a habit's day stays its occurrence date).

ROADMAP: not on the roadmap; GitHub issue #1667.

## Capabilities

### Modified Capabilities

- `web-app`: ADDED "Change when a task was completed".
