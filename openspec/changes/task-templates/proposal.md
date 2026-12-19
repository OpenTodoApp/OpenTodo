# Proposal

## Why

Some work is made of the same tree of subtasks every time and comes up irregularly: a packing list for a trip, a house cleaning with one subtask per room and steps under each, a server maintenance checklist (#2688). A routine run by hand builds the tree from its own steps, so it is not edited like a task; a project template is a whole project, and **Duplicate** needs a master task that stays open: it shows up in lists and counts, a ticked step is missing from every later copy, and the copy lands next to the master.

## What Changes

- **A task can be a template.** **Use as template** in the menu of a top-level task sets an additive boolean field `template`. The task and everything under it leave task lists, counts, search and reminders, the way kept subtasks do. **Stop using as template** brings them back.
- **One place for templates.** A **Task templates** page lists them; a template opens and is edited like any task, without checkboxes to tick.
- **New task from template.** From that page or the command palette, the whole tree is copied into a chosen project or the Inbox as ordinary open tasks, in one batch with one Undo, offline included. Dates and repeats are not carried over.
- A ninth workspace feature, **Task templates**, off for new accounts.

Not **BREAKING**: one additive op field, one additive query parameter, no new route or environment variable.

Out of scope: placeholders; built-in or library task templates; a routine step; CLI or MCP commands for making or using templates; start-day date shifting; saving task templates into project template files; updating copies when the template changes.

Roadmap: none; it builds on `subtasks` and `project-templates`.

## Capabilities

### New Capabilities

- `task-templates`: marking a task tree as a template, keeping it out of lists, listing and editing templates, creating a task from one.

### Modified Capabilities

- `workspaces`: `task-templates` joins the switchable workspace features.
- `project-templates`: a saved template file leaves template tasks out, and a duplicated project keeps them as templates.

## Impact

- Server: `task.template` in `internal/sync/ops.go`; the rule beside `internal/kept`, applied where kept tasks are left out and in CalDAV, calendar feeds, the Obsidian vault, public links and routines; `template` on the REST task and as a list parameter.
- Web: the rule in `web/src/lib/subtasks.ts` and the task snapshot; two menu entries; a lazy Task templates page; the feature switch.
- Docs: a new `docs/task-templates.md`, `docs/workspace-features.md`, `docs/api.md`.
