# Design

## Context

Four things come close today. **Duplicate** (`project-templates` "Duplicate a task tree") copies a task and its open subtasks in place. A reusable list (`reusable-lists`) is a project whose ticked items are reopened in place. Note templates are notes with a `template` flag; their proposal leaves task templates out ("a task template is a project template"). Kept subtasks (`subtasks` "Kept subtasks") are tasks that exist and can be edited but are left out of every list of open work, by a rule derived from synced fields.

In #2688 the maintainer agreed to "the small, opt-in scope". A first version of this change went past it in two places: the feature was on in existing workspaces, and every way out of the app had a rule of its own. The maintainer asked on 2026-12-28 to cut both; D3 and D7 record what they became.

## Goals / Non-Goals

Goals: keep a task tree as a master that does not look like work to do in the app; start a fresh copy of it anywhere, offline; add as little as possible, and nothing for anyone who does not turn it on.

Non-goals: a template language, scheduled creation, a library, linked copies, hiding templates from calendar apps, files and guests.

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

The flag counts only on a task without a parent. A task is **templated** when it is not deleted and is such a task or has a templated ancestor. The walk up `parent_id` ends as not templated at a missing or deleted ancestor and at a cycle, exactly as the kept walk does, so both rules share their edge cases and their test shapes. Nothing is written to the subtasks, so adding, moving in and moving out need no extra ops and every device derives the same set. A flagged task moved under another task is an ordinary subtask until it is top-level again. Completion plays no part. The rule lives once per language beside the kept rule (`web/src/lib/subtasks.ts`, `internal/kept`), pinned by shared vectors.

### D3. Left out where kept subtasks are, and nowhere else

The task snapshot on the device (`web/src/lib/taskSnapshot.ts`) and, on the server, the agent tools, `ot`, the digest and the push scheduler drop kept subtasks today; templated tasks are dropped at the same points. One thing is added: a kept subtask is open by definition, a templated task may be completed, so the lists of completed work (Completed, Statistics, the digest) leave templated tasks out as well. A reminder that fell due meanwhile fires once the task is ordinary again, which is what a kept subtask does and needs no new state.

Everywhere else a templated task is what a kept subtask is there today: a task like any other. On `main` at 58d32ce1b nothing in CalDAV, the task feed, calendar sync, the vault, public links, published task pages, the routine engine or the REST task list asks whether a task is kept, and this change adds no such question for templates. So:

- A calendar app, a vault file, a public link or a routine that had the task before still has it, and can still complete or change it. Each such write is an ordinary operation; D4 and D5 keep it from harming the template.
- Whether a template blocks another task follows what a kept blocker does: in the app, whose lists read blockers from the task snapshot, it does not; in the agent tools and `ot`, which read every row, it does.
- **Duplicate project** carries the field, because a copy carries every task field except the assignee (`project-templates` "What a copy carries"), so a template is a template in the copy. A project template file does not know the field, so a project started from it has the tree as ordinary open tasks.

Alternative considered: **leave templates out at every way out**, with a rule for a task that was already served. It was in the first version of this change and is cut: it needs changes in eight more capabilities, a second read in the CalDAV sync report and new cases in both vault engines. Each surface can still get its rule later in a change of its own, with no change to the data.

### D4. No ticking in a template

The template view has no checkbox, so a step cannot be ticked off by mistake. A client that does not know the rule, the API, or a surface of D3 can still complete one; so can the user before the tree becomes a template. The view therefore shows every step the same way and ignores completion, and the copy ignores it too, so no step goes missing. Stop using as template shows the steps as they were, completed ones completed.

### D5. What a copy carries

The planner (`planTree` in `web/src/lib/templates.ts`) and its limit of 1,000 tasks are reused. The reader differs from Duplicate's (`treeFromTask`), which reads open tasks only: the template reader takes every descendant that is not deleted and writes it open. A copy carries what the planner carries apart from dates and repeats: title, description, notes, priority, labels, estimate, the evening mark and the dependencies inside the tree. It never carries do date, start date, deadline, repeat, assignee, completion, reminders, comments or attachments. A dated copy of an irregular task would mostly be dated wrong.

### D6. Shared projects

`template` is a task field like any other, so in a shared project it is the project's data and every member's device derives the same set. Whoever may edit the task may set and clear it; viewers may not. The effect on other members is stated rather than prevented: the tree leaves their lists and reminders, assignees are kept and get no notification, and the change shows in Activity with its author as an edit of the field ("changed template").

Alternative considered: **offer Use as template only in unshared projects.** Smaller, but a shared packing or cleaning list is a main use, and the field would still arrive through sync from the API.

### D7. A person's own switch, off for everyone

`user_prefs.task_templates`, `on` or off, as `people`, `goals` and `billing` are. A missing value reads as off, so the feature is off by default in every workspace, new or existing, and no one sees anything of it before turning it on. It needs no owner, no connection and no change to `workspaces`. Off hides the page, the row in More, the palette commands, Use as template and New task from template. It does not turn a template back into work, because the rule of D2 must give the same set on every device, whoever's it is. So Stop using as template stays in the menu of a task that is a template, as Billing keeps its menu item on a project that is already billable.

The cost is in shared projects: a member with the switch off sees a tree leave the lists and has no page that lists it. Its link and its Activity still open it, Stop using as template is there, and the switch is the member's own to turn on.

The switch joins the person's own switches that the "more features" button counts (`first-run` "More features in the sidebar"), as People and Goals are, and is offered once under New. Its row in Settings → Features is specified with the switch, as People's is.

Alternative considered: **a ninth workspace feature.** A missing key there reads as on, so existing workspaces would start with it on, which the first version of this change accepted. Reading this one key as off instead would be the only exception to that rule, and the feature would still have to be added to the setup, the workspace settings and the palette.

### Interface budget

No row of chrome above a list, no visible task property, no primary sidebar destination, no new shortcut. One lazy page reached from **More** and the command palette, with one scroll region; one more row in Settings → Features and one more tile in the features sheet.

Patterns of `docs/design-patterns.md` used: "Settings are rows, discovery is tiles" (a row in Settings, a tile in the features sheet), "The control for a setting" (a `Switch`), "Where an item goes in the sidebar" (More, not a destination), "One feature, one place" (the row is in Planning) and "Words on screen". No new pattern.

Proposal stories, `Proposals/task-templates` in `web/src/proposals/`: the Task templates page (with templates and empty), an open template, and the New task from template picker. They are the first step of building (task 3.1), after this design is reviewed; the alternative the maintainer chooses is recorded here then.

## Data model

Two additive fields: `task.template` (bool, default false) and `user_prefs.task_templates` (string, default empty). No rename, no migration.

## Size and memory

No dependency. A few hundred bytes of the rule on the first load, as for kept tasks; the page is lazy. Image size unchanged; one set of ids per snapshot in memory.

## Risks / Trade-offs

- A template that was served to a calendar app, a vault file or a public link stays there as an open task, and one with a due date stays in the calendar. The guide says so and suggests a template without dates.
- A routine that finds tasks by a condition can still change a template. A copy leaves out what such a routine usually sets (dates, assignee, completion), but not a changed title, priority or label.
- An older app or cached web app shows templated tasks as ordinary tasks until it is updated, and may fire its own local reminders. Nothing is lost; the flag is kept.
- A step under a trashed step of a template is not templated, as a subtask of a trashed parent is not kept; where a parent is trashed without its subtasks (CalDAV does this today), such a step shows as an ordinary task.

## Open Questions

Each with the choice made here.

1. Only top-level tasks as templates? Yes.
2. Should a copy drop dates and repeats, or shift them by a start day as project templates do? Drop.
3. Should a copy include completed steps, written open, or only open ones as Duplicate does (D4, D5)? Include them: a step ticked by mistake must not go missing. The cost is that steps completed long before the tree became a template come back in every copy until they are deleted from the template.
