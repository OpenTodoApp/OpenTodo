# Proposal

## Why

Some work is made of the same tree of subtasks every time and comes up irregularly: a packing list for a trip, a house cleaning with one subtask per room and steps under each, a server maintenance checklist (#2688). A routine run by hand builds the tree from its own steps, so it is not edited like a task; a project template is a whole project; a reusable list is a project too and reopens ticked items in place; and **Duplicate** needs a master task that stays open: it shows up in lists and counts, a ticked step is missing from every later copy, and the copy lands next to the master.

## What Changes

- **A Task templates switch, off by default for everyone.** A person's own switch in Settings → Features (`user_prefs.task_templates`), like People, Goals and Billing. A missing value reads as off, so nothing changes in any workspace, existing ones included, until a person turns it on. Off hides, never deletes.
- **A task can be a template.** While the switch is on, **Use as template** in the menu of an open top-level task sets an additive boolean field `template`. The task and everything under it leave task lists, counts, search and reminders, by a derived rule beside the one for kept subtasks, and also the lists of completed work. **Stop using as template** brings them back.
- **One place for templates.** A **Task templates** page lists them; a template opens and is edited like any task, without checkboxes to tick.
- **New task from template.** From that page or the command palette, the whole tree is copied into a chosen project or the Inbox as ordinary open tasks, in one batch with one Undo, offline included. Dates and repeats are not carried over.
- **Shared projects.** The field is the project's data, so a template made by one editor leaves every member's lists; assignees are kept.

Outside the lists a template is treated as a kept subtask is today: no rule is added for it, so CalDAV, the task feed, calendar sync, the vault, public links, published pages, routines and the REST task list go on reading it as the task it is (`design.md` D3).

Not **BREAKING**: one additive op field on tasks and one additive preference; no new API route or parameter and no environment variable.

Out of scope: rules of their own for the surfaces named above, each a possible later change; a workspace switch; placeholders; built-in or library task templates; a routine step; CLI or MCP commands for making or using templates; start-day date shifting; saving task templates into project template files; updating copies when the template changes; a new kind of activity event (the change shows as an edit of the field).

Roadmap: none; it builds on `subtasks` and `project-templates`.

## Capabilities

### New Capabilities

- `task-templates`: the switch, marking a task tree as a template, keeping it out of lists, shared projects, listing and editing templates, creating a task from one, and the field in the REST API.

### Modified Capabilities

- `app-shell`: a Task templates row in More while the switch is on.
- `first-run`: Task templates is one of the person's own switches the "more features" button counts.

## Impact

- Server: `task.template` and `user_prefs.task_templates` in `internal/sync/ops.go`; the rule beside `internal/kept`, applied where kept tasks are left out (agent tools, `ot`, digest, push); `template` on the REST task.
- Web: the rule in `web/src/lib/subtasks.ts` and the task snapshot; two menu entries; a lazy Task templates page; the row in Settings → Features, in More and in the features sheet; two palette commands.
- Docs: a new `docs/task-templates.md`; `docs/settings-features.md`, `docs/api.md`, `docs/contracts.md`.
