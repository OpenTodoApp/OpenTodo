# Proposal

## Why

Issue #3102: a person who sorts work into a parent project ("Work") with sub-projects at several levels ("Servers", "Desktop" → "Machines") opens the parent to see everything open, and finds it nearly empty: its tasks live in the sub-projects. Opening sub-projects in place (`subproject-inline`, #1665) shows one block per sub-project under its row, but not one list that groups, orders and filters every task together. The maintainer decided: an "Include sub-projects" option in the project's display panel.

## What Changes

- **Include sub-projects** in a project's display panel: a switch, off by default, offered on the List of a project with sub-projects. It is personal and per project, stored and synced like the list's other display options (a new `project_prefs.sub_projects` boolean).
- While on, the project's List holds its own open tasks and the open tasks of every non-archived sub-project at any depth, in one list under the page's grouping, order and filters. A row of a sub-project shows its project. The sub-project rows stay at the top for navigation, without the arrow that opens one in place.
- A sub-project's task keeps its project, section and order: it takes no place among the rows by drag, and a project's own task takes none beside it; a drop on a section header still moves it into the project, as for an opened sub-project.
- Quick add still adds to the project. Completed tasks, Board, Timeline and Calendar are unchanged. Off, the List is exactly as before, opening sub-projects in place included.
- One additive op field. No new route, entity, setting page, dependency or shortcut. Not **BREAKING**.

Out of scope: completed tasks of sub-projects, the board and the timeline, sidebar counts.

Roadmap: no ROADMAP.md item; it extends the shipped `project-organization` "Sub-projects inside a project view".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-organization`: adds "Include sub-projects in a project's list".

## Impact

- Server: `internal/sync/ops.go` (`project_prefs.sub_projects`, kBool), the generated op schema.
- Web: `web/src/lib/listDisplay.ts`, `web/src/lib/listGroups.ts` (the project scope's ids), `web/src/app/task-list/useListModel.ts`, `useListDrag.ts`, `ListGroups.tsx`, `web/src/app/views/DisplayPanel.tsx`, `DisplayOptionsBody.tsx`; one new message.
- Tests: `web/src/app/includeSubProjects.test.tsx`, `web/src/lib/listDisplay.test.ts`.
- Docs: `docs/sync.md`, `docs/projects.md`, `changelog.d/Added/project-include-subprojects.md`.
- Size: a few hundred bytes; the panel body is already lazy.
