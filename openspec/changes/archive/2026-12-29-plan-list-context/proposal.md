## Why

The planning list showed only titles. A subtask named "OpenTodo" under "Set up OIDC", in the Inbox list, a label or a saved view, could not be told apart from others of the same name or placed with its project in mind (#3890).

## What Changes

- Each task in the planning list shows, in a muted line under its title, where it comes from: its project (with the parent projects, as "Homelab › Backups") unless the list is that one project, then its parent task unless that parent is shown just above it.
- Nothing is shown when there is nothing to add.

## Capabilities

### Modified Capabilities

- `time-blocking`: a new requirement, "Where a task to plan comes from".

## Impact

`web/src/app/calendar/planSource.ts` (`planContext`), `SectorGroups.tsx` (`PlanRow`, `PlanGroups`), `PlanPanel.tsx`. Read only; no write.
