## Why

Sharing is per project: moving a project into a shared project leaves it private, which surprised a user who expected it to pick up the parent's sharing (GitHub issue #3433). Membership is never an op and a project's people are a deliberate choice, so the move should not share it silently.

## What Changes

- After a project is moved under a shared project (dragged in the sidebar or with Move to), the toast offers **Share with them**: it adds the parent's people the project lacks, each with their role on the parent (the parent's owner as admin), as far as the mover may grant that role.
- Nothing changes without the click; a mover who cannot share the project is offered nothing.

## Capabilities

### Modified Capabilities
- `project-sharing`: "Sharing in the client" offers the parent's people after a move.

## Impact

`web/src/lib/parentSharing.ts` and `web/src/app/parentSharing.ts` (new), `SidebarProjects.tsx`, `menus/projectMenu.tsx`. It uses the existing member route (`POST /api/v1/projects/{id}/members` with `userId`); no new route, no op.

Out of scope: inheriting membership automatically, group grants of the parent. Advances no ROADMAP.md item.
