# Proposal

## Why

Anytime lists every open task without a date. That suits things to do, but not a project that is a list to keep: shopping by store, things to pack, books to read. Its items never get a date, so they all land in Anytime and bury the tasks someone could pick up now ([#4136](https://github.com/OpenTodoApp/OpenTodo/issues/4136)). Parking the items in Someday or keeping a saved view beside Anytime are workarounds, one per item or one more list.

## What Changes

- **Show in Anytime** in a project's menu, on by default. Off, Anytime leaves out the project's tasks and those of its sub-projects, with **First task per project** too. Everything else is unchanged: the project, search, Today and Upcoming once a task has a date, reminders, counts, the weekly review.
- The choice belongs to the project, like "Needs a next action": the owner and admins make it, and it holds for every member.
- The API, the assistant tools and `ot` list Anytime by the same rule and can set the choice.

Not **BREAKING**: one additive op field, `project.out_of_anytime`; no migration, route, environment variable or dependency. An older client ignores the field and lists the tasks as before.

Out of scope: leaving a project out of Today, Upcoming, Someday or Assigned to me; a choice per section or per label; changing what a reusable list does by itself.

Roadmap: none (a small ask from a user; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-organization`: a new requirement "Keep a project out of Anytime".
- `builtin-view-options`: "First task per project on Anytime" leaves out the projects kept out of Anytime.

## Impact

- `internal/sync/ops.go` (new `project` field) and the generated op schema; `internal/inbox` (the rule), `internal/httpapi` (project output), `internal/agenttools`, `internal/cli`.
- Web: `lib/anytimeProjects.ts` (the rule), `lib/listGroups.ts`, `lib/assistantDevice/read.ts`, the project menu, Anytime's next actions.
- Guides: built-in views, projects, API, assistants, command line. Text in every shipped language.
