# Proposal

## Why

Some work is made of the same tree of subtasks every time and comes up irregularly: a packing list for a trip, a house cleaning with one subtask per room and steps under each, a server maintenance checklist (#2688). A routine run by hand builds the tree from its own steps, so it is not edited like a task; a project template is a whole project; a reusable list is a project too and reopens ticked items in place; and **Duplicate** needs a master task that stays open: it shows up in lists and counts, a ticked step is missing from every later copy, and the copy lands next to the master.

## What Changes

- **A task can be a template.** **Use as template** in the menu of an open top-level task sets an additive boolean field `template`. The task and everything under it leave task lists, counts, search and reminders, by a derived rule like the one for kept subtasks, and also the lists of completed work. **Stop using as template** brings them back.
- **One place for templates.** A **Task templates** page lists them; a template opens and is edited like any task, without checkboxes to tick.
- **New task from template.** From that page or the command palette, the whole tree is copied into a chosen project or the Inbox as ordinary open tasks, in one batch with one Undo, offline included. Dates and repeats are not carried over.
- **The ways out of the app follow.** CalDAV, the task feed, calendar sync, the vault and public links leave templated tasks out, each with a rule for a task that was already there; a published page of a template is unavailable until it is stopped. Routines do not find them, and they block no other task.
- **Shared projects.** The field is the project's data, so a template made by one editor leaves every member's lists; assignees are kept.
- **A ninth workspace feature, Task templates.** It is stored as off for accounts created from then on. **Existing workspaces read it as on**, like every feature added before, because a missing key reads as on; they see two menu entries and one row in More, and nothing else changes until a task is made a template. With the feature off, existing templates can still be stopped.

Not **BREAKING**: one additive op field, one additive query parameter and one additive workspace feature id; no new API route and no environment variable. `GET /api/v1/tasks` leaves templated tasks out by default, which changes no answer until a task is made a template.

Wider than the scope named in #2688 ("a small, opt-in scope", "off by default"), and each part can be cut without touching the rest: the feature being on in existing workspaces (the alternative is in `design.md` D7), and the rules for CalDAV, the task feed, calendar sync, the vault, public links and published pages (`design.md` D3).

Out of scope: placeholders; built-in or library task templates; a routine step; CLI or MCP commands for making or using templates; start-day date shifting; saving task templates into project template files; updating copies when the template changes; any change to webhooks; a new kind of activity event (the change shows as an edit of the field).

Roadmap: none; it builds on `subtasks` and `project-templates`.

## Capabilities

### New Capabilities

- `task-templates`: marking a task tree as a template, keeping it out of lists, shared projects, listing and editing templates, creating a task from one, the feature being off, the REST API, the agent tools and the CLI.

### Modified Capabilities

- `workspaces`: `task-templates` joins the switchable workspace features; the Features tab lists nine.
- `first-run`: a ninth tile in the setup, a section in What else it can do, the count of the "more features" button.
- `settings-navigation`: a Task templates row in Settings → Features.
- `command-palette`, `app-shell`: a Task templates row in More after Routines; the row and the commands go with the switch.
- `project-templates`: a saved template file leaves template tasks out, and a duplicated project keeps them as templates.
- `task-dependencies`: a templated task does not block.
- `routines`: a routine does not find templated tasks.
- `caldav-sync`, `calendar-feeds`, `calendar-sync`, `markdown-vault`, `public-links`: templated tasks are left out, with the rules for tasks that were already served.
- `task-pages`: the published page of a template answers as invalid until it is stopped.

## Impact

- Server: `task.template` in `internal/sync/ops.go` and the workspace feature id in `internal/sync/workspace_features.go` and `internal/store/workspaces.go`; the rule beside `internal/kept`, applied where kept tasks are left out (agent tools, `ot`, digest, push), in the CalDAV view that CalDAV, the task feed and calendar sync share (`internal/httpapi/davroutes`), in public links and published pages, in routines and in the vault engine; `template` on the REST task and as a list parameter.
- Web: the rule in `web/src/lib/subtasks.ts` and the task snapshot; the blocked rule; two menu entries; a lazy Task templates page; the feature in the setup tiles, Settings → Features, the palette and the sidebar.
- Obsidian plugin: the same rule in its vault engine, with the shared vectors.
- Docs: a new `docs/task-templates.md`; `docs/workspace-features.md`, `docs/api.md`, `docs/contracts.md`, and the CalDAV, calendar, vault and sharing pages.
