# Proposal

## Why

A sub-project's page has no way back to the projects above it (#2348). In Clients › Halloween › Client A, Client A's header shows only its own name: the sidebar is the only way up. A task's page already shows its path, so a project should read the same.

## What Changes

- **A sub-project's header shows the projects above it.** From the top-level project down to the nearest parent, separated by chevrons, then the sub-project's own name as the title: "Clients › Halloween › Client A". Each step opens its project, by pointer and by keyboard. Two or more projects in between fold into one "…" menu, as a task's parents do.
- **A narrow header keeps the nearest step up.** Beside the sidebar on a tablet, or beside the docked task panel, the row shows a back arrow with the nearest parent's name before the sub-project's name, the rule a task's page follows.
- **A top-level project's header is unchanged.**

Out of scope: the phone UI (`web/src/phone`) below 768 px, whose bar keeps the name alone for now; it follows in a later change. The calendar layout's header, which does not measure its column yet, keeps the full path at every width.

Advances no ROADMAP item; it answers #2348.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-organization`: a sub-project's page header shows its ancestors as a path.
- `app-shell`: "A page header follows its own width" names a sub-project's page beside a task's page.

## Impact

- `web/src/app/task-detail/TaskPath.tsx` (the path takes a page title as its last step), `web/src/app/ProjectHeader.tsx`.
- `web/src/app/projectPath.test.tsx`, `web/src/app/taskList.stories.tsx` (a third-level project), its baselines.
- `docs/projects.md`, one new message ("Project path") in every catalog, a changelog fragment.
- No server, API, op or data change.
