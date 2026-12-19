# Design

## Context

Three things come close today. **Duplicate** (`project-templates` "Duplicate a task tree") copies a task and its open subtasks in place. Note templates are notes with a `template` flag; their proposal leaves task templates out ("a task template is a project template"). In #2688 the maintainer agreed to a small, opt-in task template, with this design reviewed before any code. Kept subtasks (`subtasks` "Kept subtasks") are tasks that exist and can be edited but are left out of every list of open work, by a rule derived from synced fields.

## Goals / Non-Goals

Goals: keep a task tree as a master that does not look like work to do; start a fresh copy of it anywhere, offline; add as little as possible.

Non-goals: a template language, scheduled creation, a library, linked copies.

## Decisions

### D1. A template is a task with a flag

`task.template` (`kBool`, default `false`, not content), as `note.template`. Everything else a task has (subtasks to any depth, notes, labels, priority, sync, sharing, encryption, Trash, history) applies unchanged, so there is no second editor and no second storage.

Alternatives considered:
- **A separate template entity.** Rejected: the same fields, a second editor and a second sharing path.
- **A label or a special project.** Rejected: labels and projects belong to the user, and moving the task out of its project loses where it belongs.
- **Project templates only.** Rejected for this case: one tree inside a project is not a project, and saving and uploading a file is a lot for something used often.
- **A routine step that copies a tree.** It still needs a master task that stays out of the lists.

### D2. Which tasks are templated is derived

The flag counts only on a task without a parent. A task is **templated** when it is such a task or a descendant of one. Nothing is written to the subtasks, so adding, moving in and moving out need no extra ops and every device derives the same set. A flagged task moved under another task is an ordinary subtask until it is top-level again. The rule lives once per language beside the kept rule (`web/src/lib/subtasks.ts`, `internal/kept`), pinned by shared vectors.

### D3. Left out where kept tasks are, and at the data exits

The task snapshot on the device and the server's tool snapshot already drop kept tasks; templated tasks are dropped at the same points. Unlike kept tasks they are also left out of CalDAV, calendar feeds, the Obsidian vault, public links, routines and the REST task list, because a template is never work to do. Export, backup and Trash keep them.

### D4. No ticking in a template

The template view has no checkbox, so a step cannot be ticked off by mistake. A client that does not know the rule, or the API, can still complete one; the copy ignores completion, so no step goes missing.

### D5. What a copy carries

Every field **Duplicate** carries, except do date, start date, deadline, repeat and assignee; every live descendant, all open. A dated copy of an irregular task would mostly be dated wrong. The same planner and batch limit as `duplicateTask` are used.

### Interface budget

No row of chrome above a list, no visible task property, no primary sidebar destination, no new shortcut. One lazy page reached from **More** and the command palette, with one scroll region. Proposal stories for the page and the project picker come first when building starts (task 3.1), after this design is reviewed.

## Data model

One additive field, `task.template` (bool, default false). No rename, no migration.

## Size and memory

No dependency. A few hundred bytes of the rule on the first load, as for kept tasks; the page is lazy. Image size unchanged; one set of ids per snapshot in memory.

## Risks / Trade-offs

- An older app or cached web app shows templated tasks as ordinary tasks until it is updated. Nothing is lost; the flag is kept.
- The list of places that must leave templated tasks out is long. Reusing the kept rule covers most of it; shared vectors and one test per surface cover the rest.

## Open Questions

Each with the choice made here.

1. Only top-level tasks as templates? Yes.
2. Should a copy drop dates and repeats, or shift them by a start day as project templates do? Drop.
3. A workspace feature switch? Yes; as with the other features, existing workspaces read it as on.
4. Should the REST task list leave templates out by default? Yes, so that integrations do not show them as open tasks.
