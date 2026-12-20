# Design

## Context

Four things come close today. **Duplicate** (`project-templates` "Duplicate a task tree") copies a task and its open subtasks in place. A reusable list (`reusable-lists`) is a project whose ticked items are reopened in place. Note templates are notes with a `template` flag; their proposal leaves task templates out ("a task template is a project template"). Kept subtasks (`subtasks` "Kept subtasks") are tasks that exist and can be edited but are left out of every list of open work, by a rule derived from synced fields.

In #2688 the maintainer agreed to start with this OpenSpec change for "a small, opt-in scope", with the design reviewed before any code. This design is wider than that in two places, both marked below and both easy to cut: the feature is on in existing workspaces (D7), and the ways out of the app are specified in full (D3).

## Goals / Non-Goals

Goals: keep a task tree as a master that does not look like work to do, anywhere; start a fresh copy of it anywhere, offline; add as little as possible.

Non-goals: a template language, scheduled creation, a library, linked copies.

## Decisions

### D1. A template is a task with a flag

`task.template` (`kBool`, default `false`, not content), as `note.template`. Everything else a task has (subtasks to any depth, notes, labels, priority, sync, sharing, encryption, Trash, history) applies unchanged, so there is no second editor and no second storage.

Alternatives considered:
- **A separate template entity.** Rejected: the same fields, a second editor and a second sharing path.
- **A label or a special project.** Rejected: labels and projects belong to the user, and moving the task out of its project loses where it belongs.
- **Project templates only.** Rejected for this case: one tree inside a project is not a project, and saving and uploading a file is a lot for something used often.
- **A reusable list.** It is a project, and it reopens ticked items in place; it does not give a fresh tree inside another project.
- **A routine step that copies a tree.** It still needs a master task that stays out of the lists.

### D2. Which tasks are templated is derived

The flag counts only on a task without a parent. A task is **templated** when it is not deleted and is such a task or has a templated ancestor. The walk up `parent_id` ends as not templated at a missing or deleted ancestor and at a cycle, exactly as the kept walk does, so both rules share their edge cases and their test shapes. Nothing is written to the subtasks, so adding, moving in and moving out need no extra ops and every device derives the same set. A flagged task moved under another task is an ordinary subtask until it is top-level again. Completion plays no part. The rule lives once per language beside the kept rule (`web/src/lib/subtasks.ts`, `internal/kept`), pinned by shared vectors, and the vault engines (Go and the Obsidian plugin) read the same vectors.

### D3. Left out where kept tasks are, in the lists of completed work, and at the ways out

The task snapshot on the device and the server's tool snapshot already drop kept tasks; templated tasks are dropped at the same points. Kept tasks are open by definition, so the lists of completed work (Completed, statistics, the digest) need the rule added. Unlike kept tasks, templated tasks are also left out at the ways out of the app, because a template is never work to do:

- **CalDAV, the task feed and calendar sync** read one view (`internal/httpapi/davroutes`), whole (`load`) or partial (`narrow.go`), and every path places a task with `calendarOf`; the partial paths already read a task's parents up to the top. Giving a templated task no calendar there covers all three, and its resource then answers as a trashed task's does today (run on main): 404 to GET and DELETE, 412 to a PUT with `If-Match`, and a PUT without a condition under its name or UID makes a new ordinary task with a new id, because the create path takes a new id when the UID's id is taken. A templated parent is then "in another calendar", which the parent rule already keeps as client data. Two pieces are new. The blocker lookup (`taskByUID`) does not ask for a calendar and must leave templated tasks out. And the sync-collection report lists only tasks with a change of their own since the token (run on main: a subtask of a deleted parent is not mentioned), so for a task whose `template`, `parent_id` or `deleted_at` changed it has to add that task's subtasks and report those that are templated now as removed; this reads the whole view for that request.
- **Calendar sync** removes the event of a task that left its selection and forgets the link, and it clears a due date only for a task still in the selection whose event is gone (`internal/calsync/cycle.go`, `removed`). So neither its own removal nor a user deleting the event of a templated task can clear the due date (run on main with a task leaving the selection through its scope), and the event is written again when the task returns.
- **The vault** is a device with its own engine, so it derives the rule itself. Three places need it: the list of tasks a file shows (`fileTasks`), so the lines go and the record of written lines (`Printed`) is refreshed with the file; the merge of a line whose task is not live, so an edited line goes to the conflict file; and the placing of lines, where a line with the id of a templated task must become text as a line with an unknown id does, or it would be merged into the template. `removedLines` trashes a task whose written line is missing from a changed file, so a templated task must never stay in `Printed`.
- **Public links** leave the tasks out where the project's tasks are read (`PublicProject`); the tick looks the task up in that same list, so it answers `not_found` with no further change. A link already handed out stays valid.
- **Published task pages** are links to one top-level task with its subtasks, and a page with tick rights lets a guest tick them. The page of a template answers `page_invalid`, as for a task in the Trash, and works again when the template is stopped.
- **Routines and pickers** do not find or offer them, and a templated task does not block.

Export, backup, sync between devices and Trash keep them.

Alternatives considered:
- **Treat templates as kept tasks are treated at the ways out (leave them in).** This is the smallest change and matches the scope named in #2688; a calendar app, a vault file and a public page would then show the template as an open task. It is the cut offered in Open Questions 6.
- **Refuse a PUT to a templated task's resource with 403.** Rejected: calendar apps retry or show an error for a resource they were told is gone, and it needs a second lookup the trashed-task path does not have.

### D4. No ticking in a template

The template view has no checkbox, so a step cannot be ticked off by mistake. A client that does not know the rule, or the API, can still complete one; so can the user before the tree becomes a template. The view therefore shows every step the same way and ignores completion, and the copy ignores it too, so no step goes missing. Stop using as template shows the steps as they were, completed ones completed.

### D5. What a copy carries

The planner (`planTree` in `web/src/lib/templates.ts`) and its limit of 1,000 tasks are reused. The reader differs from Duplicate's (`treeFromTask`), which reads open tasks only: the template reader takes every descendant that is not deleted and writes it open. A copy carries what the planner carries apart from dates and repeats: title, description, notes, priority, labels, estimate, the evening mark and the dependencies inside the tree. It never carries do date, start date, deadline, repeat, assignee, completion, reminders, comments or attachments. A dated copy of an irregular task would mostly be dated wrong. For Duplicate project, the project reader keeps `template` on a top-level task and, under a template, its completed subtasks.

### D6. Shared projects

`template` is a task field like any other, so in a shared project it is the project's data and every member's device derives the same set. Whoever may edit the task may set and clear it; viewers may not. The effect on other members is stated rather than prevented: the tree leaves their lists and reminders, assignees are kept and get no notification, and the change shows in Activity with its author as an edit of the field ("changed template"), since any field without a kind of its own is worded that way; a kind of its own would need the Go and TypeScript derivations and their vectors. A member on an older app keeps seeing ordinary tasks (see Risks).

Alternative considered: **offer Use as template only in unshared projects.** Smaller, but a shared packing or cleaning list is a main use, and the field would still arrive through sync from the API.

### D7. A workspace feature, on in existing workspaces

`task-templates` is the ninth workspace feature. By the existing rule a missing key reads as on, so every existing workspace has it on after the upgrade, and only accounts created afterwards start with it off. That is the same as for every feature added before, and it is not the "off by default" named in #2688 for existing users. What an existing user sees is two menu entries and one row in More.

A ninth feature touches every place that lists the eight: the setup's tiles and its Help page, the "more features" count, Settings → Features, Settings → Workspaces → Features, the palette and the sidebar. No start of the setup turns it on. In Settings → Features it sits in Planning after Routines.

With the feature off, a template would be out of the lists with no way back. So the Task templates page stays reachable by its link and from its Features row, shows the standard line that the feature is off, and lists the templates with Stop using as template only.

Alternative considered: **a personal switch** in Settings → Features (a synced preference, like Goals), off for every account, existing ones included. It is opt-in for everyone and needs no change to the setup or the workspace specs; but in a shared project one member would see the feature and another not, while the field hides the tasks for both. It is the cut offered in Open Questions 3.

### D8. Reminders

While templated, no reminder fires. A reminder that fell due meanwhile fires once the task is ordinary again, which is what a kept subtask does and needs no new state. Dropping such reminders would need the time the flag was cleared and a rule of its own.

### D9. REST

`template` on the REST task is the stored flag, with no derived field next to it: a client that needs the set asks for `template=true`. `GET /api/v1/tasks` leaves templated tasks out by default, so integrations that list tasks (and `ot`, which lists through it) do not show them as open work; no answer changes until a task is made a template.

### Interface budget

No row of chrome above a list, no visible task property, no primary sidebar destination, no new shortcut. One lazy page reached from **More** and the command palette, with one scroll region; one more tile in the setup and one more row in Settings → Features.

Patterns of `docs/design-patterns.md` used: "Settings are rows, discovery is tiles" (a row in Settings, a tile in the setup and the features sheet), "The control for a setting" (a `Switch`), "Where an item goes in the sidebar" (More, not a destination), "One feature, one place" (the row is in Planning, with the workspace scope shown on the row) and "Words on screen". No new pattern.

Proposal stories, `Proposals/task-templates` in `web/src/proposals/`: the Task templates page (with templates, empty, and with the feature off), an open template, and the New task from template picker. They are the first step of building (task 3.1), after this design is reviewed; the alternative the maintainer chooses is recorded here then.

## Data model

One additive field, `task.template` (bool, default false), and one additive workspace feature id, `task-templates`. No rename, no migration.

## Size and memory

No dependency. A few hundred bytes of the rule on the first load, as for kept tasks; the page is lazy. Image size unchanged; one set of ids per snapshot in memory, and one per CalDAV view.

## Risks / Trade-offs

- An older app or cached web app shows templated tasks as ordinary tasks until it is updated, and may fire its own local reminders. Nothing is lost; the flag is kept. The server's lists, pushes and ways out follow the rule whatever the app.
- An older `ot vault` or Obsidian plugin keeps templated tasks as lines. Edits there are ordinary operations.
- The list of places that must leave templated tasks out is long. Reusing the kept rule covers most of it; shared vectors and one test per surface cover the rest.
- A step under a trashed step of a template is not templated, as a subtask of a trashed parent is not kept; where a parent is trashed without its subtasks (CalDAV does this today), such a step shows as an ordinary task.
- A sync-collection report may list as removed a templated task the calendar app never had, when that task changed since the token.
- In the vault, a templated task left in the record of written lines would be trashed the next time its file changes; the engine tests must cover a later change of the file.
- A calendar app that writes to a template's old address without a condition makes a second task under the same resource name; when the template is stopped, two tasks answer to that name and the first wins.
- Nine tiles in the setup instead of eight.

## Open Questions

Each with the choice made here.

1. Only top-level tasks as templates? Yes.
2. Should a copy drop dates and repeats, or shift them by a start day as project templates do? Drop.
3. A workspace feature, on in existing workspaces, or a personal switch that is off for everyone (D7)? A workspace feature.
4. Should the REST task list leave templates out by default? Yes, so that integrations do not show them as open tasks.
5. Should a copy include completed steps, written open, or only open ones as Duplicate does (D4, D5)? Include them: a step ticked by mistake must not go missing. The cost is that steps completed long before the tree became a template come back in every copy until they are deleted from the template.
6. Should the rules for CalDAV, the task feed, calendar sync, the vault, public links and published pages be part of this change, or should those treat a template as a kept subtask for now (D3)? Part of this change.
7. Should a reminder that fell due while its task was templated fire after Stop using as template, or be dropped (D8)? Fire, as for kept subtasks.
