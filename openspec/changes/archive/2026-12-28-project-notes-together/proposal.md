# Proposal

## Why

A user keeps a "Birthday dinner" project with two tasks and a note of topics for the evening. The project page shows the tasks and nothing tells that the note exists; Notes shows the note and not the tasks. The note sits there and nothing reminds them to act on it. They asked to see a project's tasks and notes on one page, or at least a link between the two views.

## What Changes

- **Notes on the project page**: under the tasks, a Notes group lists the project's standalone notes (not shelved), newest change first, with Make task on each row and New note in the group's header. No group when the project has no notes.
- **Back to the tasks from Notes**: when Notes is narrowed to one project, a line "n open tasks" opens that project's page.

Web app and the web phone layout only. No op field, route, environment variable or dependency. Not **BREAKING**.

## Out of scope

- The native iOS and Android project screens (a follow-up if the web version is liked).
- Task notes and the project's own note in the group: they already show on the page.
- Ordering notes by hand on the project page, or mixing notes among the tasks.

ROADMAP: none; an enhancement of notes and projects.

## Capabilities

### Modified Capabilities

- `project-notes`: the project page lists the project's standalone notes.
- `notes-page`: Notes narrowed to a project links to its open tasks.
