# Drop a task on Anytime

## Why

GitHub issue #3104: from Today, taking a date off a task means opening it. Dragging it onto Anytime in the sidebar did nothing, although Inbox, Today, projects and labels take a dropped task.

## What Changes

- The sidebar's Anytime takes a dragged task: its schedule (do-on date, start, time sector, evening, part of the day) is cleared as a move to the Inbox clears it, and its project, priority and deadline stay. One batch, one Undo; a repeating task keeps its schedule and the toast says why, as on the Inbox.

No new mandatory environment variable, no change to the op log format, routes or stored fields.

## Out of scope

- Drops on Upcoming and Calendar (the issue's other asks): left for a later decision.
- The Inbox drop, which already moves a task to the Inbox (`inbox-drop-unplaces`).

ROADMAP.md: none.

## Capabilities

### Modified Capabilities

- `project-organization`: Anytime is a drop target in the sidebar.
