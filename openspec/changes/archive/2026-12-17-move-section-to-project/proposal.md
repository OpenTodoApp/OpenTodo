# Proposal

## Why

Tasks can move to another project, but a section cannot: it only moves up or down inside its own project. Moving a block of work means recreating the section and moving its tasks one by one (issue #3119, reported on Discord).

## What Changes

- The section menu offers **Move to project…**: a project picker; the section goes to the end of the chosen project with its tasks, open and completed, and their subtasks, as one step with Undo.
- Decisions for the open questions of the issue: a name clash keeps two sections; custom field values travel with the tasks as in a task move; a section moves only between projects that are not shared (a task's sharing scope never changes, and the server refuses such a `project_id`), so shared projects are not offered and a section of a shared project offers no move; an Inbox section offers no move.
- No new op field: the section's `project_id` and `position` and each task's `project_id` are existing fields.

## Out of Scope

- Dragging a section heading onto a project in the sidebar: a later change.
- Moving a section into or out of a shared project (it would need copies of every task, as a cross-scope task move does).

## Capabilities

### Modified Capabilities

- `sections-and-boards`: "Move a section to another project".
