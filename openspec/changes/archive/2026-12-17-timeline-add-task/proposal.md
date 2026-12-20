# Add a task from a section heading on the timeline

## Why

GitHub issue #3126: while planning on a project's timeline a person spots a missing task, but to add it to the right section they switch to the list or board and back.

## What Changes

- Each section heading on the timeline (and "No section") gets the list's **+**, for whoever may add tasks to the project.
- From 768 px it opens the same quick add as the list's section add, under the heading, pre-set to that section; below 768 px it opens the shared add sheet with that section, as the list does.
- Dates and reminders are set through the quick add's usual tokens and the task's fields; the new task appears on the timeline at once (or under Unscheduled without a date).
- While the quick add is open the dependency arrows are hidden, since they are drawn from the rows' fixed heights.

No new op field, no route, no environment variable. Tasks are created through the same ops as the list's section add.

## Out of scope

- A new reminder or date form on the timeline: the normal task fields set them.
- Creating a section from the timeline.
- A "+" for a project without sections: its page's quick add stays the way to add.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `project-timeline`: add a task from a section heading.
