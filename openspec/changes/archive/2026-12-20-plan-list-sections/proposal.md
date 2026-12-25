# Planning list keeps a project's sections

## Why

GitHub issue #3169: Plan from a list shows a project's tasks as one flat list, so a project organised in sections and subtasks loses its shape exactly when it is being planned. The maintainer chose variant A of the workbench proposal (PR 3296).

## What Changes

- Plan from a project lists its tasks under the project's section headings, in the project's section order; tasks without a section come first, without a heading. Each heading shows its count and estimate, as the sector groups do.
- Subtasks sit indented under their parent (up to three steps), in the project's order.
- Tasks in an archived section are left out; a task of a deleted section counts as without a section; empty sections don't show.
- Plan from a saved view keeps the view's own grouping when it has two or more groups.
- Lists and labels stay one flat list.

No new op field, no route, no environment variable. ROADMAP.md: none.

## Capabilities

### Modified Capabilities

- `time-blocking`: the planning list keeps a project's sections and a view's groups.
