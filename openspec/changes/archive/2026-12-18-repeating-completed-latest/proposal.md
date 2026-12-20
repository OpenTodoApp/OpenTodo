# A repeating task shows only its latest completed occurrence

## Why

GitHub issue #3082: with "Show completed tasks" on in a project, every completed occurrence of a repeating task stays a row of its own, so a daily task adds a ticked row each day and the list fills with old occurrences of the same task.

## What Changes

- In a project list that shows completed tasks, kept in place or in its Completed group (and the board's Completed column), a repeating task shows its open occurrence and, of its completed occurrence records, only the one completed last. Today's tick stays visible; older ones are left out of the list.
- The section's "n completed" and the "n completed tasks hidden" line count what the list would show.
- The rule lives in the shared list logic (`web/src/lib/listGroups.ts`), so the web app, the phone layout and the native surfaces fed by the same model agree.

Presentation only: nothing is deleted or changed. The Completed view, search, the task's history and habit streaks keep every occurrence. No new op field, no route, no environment variable.

## Out of scope

- A display option to show every past occurrence in the list (the issue's "maybe"); can follow if asked.
- Today's Done today group, Upcoming and the calendar.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `task-list-presentation`: completed occurrences of a repeating task in a project's list.
