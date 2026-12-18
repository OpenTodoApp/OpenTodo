# The Completed group follows the list's Order by

## Why

GitHub issue #3086: in a project ordered by Name (an alphabetical grocery list), the Completed group ignores that order and always lists the most recently completed task first, so finding a ticked item to untick means scanning the whole group.

## What Changes

- A project's Completed group (and a reusable list's) is ordered by the list's **Order by**, with the same comparator as its open tasks: Name, due date, deadline, priority, urgency, a custom field, either direction.
- Under manual order, the default, it stays most recently completed first, as today.
- Completed subtasks stay nested under their completed parent in the subtasks' order.

No new op field, no route, no environment variable. Nothing is written: the order is read from the list's existing display options.

## Out of scope

- The board's Completed column keeps most recently completed first: a board has no Order by.
- The Completed view (logbook) keeps its own day or project grouping.
- "Keep completed tasks in place" is unchanged: those tasks are already in the open list's order.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `task-list-presentation`: the Completed group in a project follows the Order by.
- `reusable-lists`: a reusable list's Completed group does too.
