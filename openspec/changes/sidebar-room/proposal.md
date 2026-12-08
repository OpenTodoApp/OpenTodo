# Proposal

## Why

At 1280 by 800 px the sidebar spends about 360 px on fixed rows before the first favourite: the workspace row, the space switch, Add task, six destinations and More. The first project shows at y ≈ 528, and three projects fit before Labels. Project names are cut ("Home renov…") because the row keeps room at rest for things that show only on hover: the menu button, the hover count, and a shared project's people mark, which is always there. Looked at on a seeded preview on 2026-12-07 (`shots/today-1280-*.png`), and checked against the UI/UX rules of progressive disclosure and visual hierarchy.

## What Changes

- **Add task moves into the header row**, as a plain plus icon button after Search, at the row's end, drawn like Search. It keeps its name, its `q` key in the tooltip, and what it does on each screen. The row under the space switch goes, so the destinations start one row higher.
- **The icon rail keeps the row's order from the top**: the workspace's picture, Search, then Add task. Search no longer drops to the footer when the sidebar is collapsed, so it stays in one place in both states.
- **A project row's end yields to the name with a mouse.** With a fine pointer from 768 px the menu button, the hover count and a shared project's people mark take no width at rest, so the name runs to the row's end. On hover, on keyboard focus, with the menu open and on the current project they show over the end of the name, on the row's background with a short fade, and the name does not move. On touch nothing changes. "Shared project" and the count stay in the row's accessible name in every case.

Every control does what it did before and writes nothing new, so nothing changes offline or for sync.

Out of scope: the space switch (change `habits-space`), the destinations and their order, the More menu, the groups, the footer's other controls, the phone drawer (it has no Add task and keeps its marks), the project header's member list.

Advances the ROADMAP section "UX polish (2026-11 feedback)": the sidebar gives its room to the user's own lists.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: "Sidebar header row" holds Add task, and the rail keeps Search at the top; "Add task in the sidebar" moves from its own row into the header; one requirement is added for a project row's end yielding to the name with a fine pointer.

## Impact

- Changed: `web/src/ui/patterns/Sidebar.tsx` (`SidebarHeader` gets an `onAdd` action and keeps Search in the rail), `web/src/app/Sidebar.tsx` (no `AddTaskItem` row), `web/src/app/sidebarDestinations.tsx` (`AddTaskItem` becomes the header's button), `web/src/app/SidebarFooter.tsx` (no Search in the rail), `web/src/app/SidebarProjects.tsx` (the row's end over the name), `web/src/index.css` (`ui-room-row`: the row's end over the name).
- Tests: `web/src/app/addTaskButton.test.tsx`, `web/src/app/sidebar.test.tsx`, `web/src/ui/patterns/Sidebar.test.tsx`, `web/src/app/sidebarFooter.test.tsx`; stories in `web/src/app/sidebar.stories.tsx`.
- Docs: `docs/interface-guide.md` (the sidebar paragraph), `docs/quick-add.md`, `docs/sharing.md`.
- No op field, no route, no server change, no environment variable, no dependency.
