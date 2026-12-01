## Why

GitHub issue 2193: with several destinations promoted to the sidebar (Settings → Appearance → Show in sidebar), the part of the sidebar pinned at the top (the workspace row, the Tasks and Notes switch, Add task and every primary destination) grows with each one and leaves the scroller below it no height at all. On a 1024×600 or 1280×720 screen the scroller is 8 px tall, so Favourites, Projects, Labels and Views cannot be reached, and on a 390×640 phone the drawer's footer is pushed off screen too. Nothing in the pinned part can give way, because only the middle part scrolls.

## What Changes

- The sidebar keeps two pinned ends: the workspace row (with search) at the top and the footer (account, notifications, sync, brand line) at the bottom, with the day's schedule above the footer as today.
- Everything between them scrolls as one: the Tasks and Notes switch, Add task, the primary destinations and the More row or group, then Favourites, Projects, Labels and Views. On a screen tall enough for all of it nothing moves; on a short one the destinations scroll away with the groups instead of taking their room.
- No new control, label or setting. The look of a sidebar that fits is unchanged.

Out of scope: the number of destinations that can be promoted, the phone tab bar, the icon rail's layout and the schedule. No ROADMAP item; a bug fix to the app shell. No new environment variable, no op or data change.

## Capabilities

### Modified Capabilities

- `app-shell`: "Sidebar structure" pins only the workspace row and the footer; the destinations scroll with the groups.

## Impact

`web/src/app/Sidebar.tsx` (the space switch, Add task and the primary destinations move into the scroller, in a block whose top padding takes the place of the header row's bottom margin in `web/src/ui/patterns/Sidebar.tsx`, so nothing moves), `web/src/app/sidebar.test.tsx`, and a browser check `scripts/e2e-sidebar.mjs` run by `scripts/e2e.sh`. No dependency, no bundle change worth naming.
