# Proposal

## Why

The sidebar ends with a line that gives the app's name and version ("OpenTodo 1.31.0"). It says nothing a person needs while they work. The maintainer asked on 2026-12-27 to take it away in every app that has it.

This change advances no ROADMAP.md item.

## What Changes

- The sidebar, the icon rail and the phone's drawer end with the account row.
- The version stays in Settings → About with What's new, whose dot stays on "About and support" in Settings.
- The sync status, which took that line's place, is one line above the account row while it needs attention, so the row does not move.
- A branded server keeps its name and logo on the page's title, the installed app and the sign-in screens; they leave the sidebar.

## Out of Scope

- The other apps of the family: OpenTodo Read has its own change; OpenTodo Family has no such line.
- No op field, no route, no environment variable, no dependency.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: Sidebar structure, Sync status is quiet, Sidebar header row; removes Brand line in the sidebar footer.
- `instance-branding`: The instance's name and mark everywhere the app named itself.
- `offline-first-sync`: Sync error visible in compact layouts.

## Impact

- `web/src/app/SidebarFooter.tsx`, `SyncStatus.tsx`; `SidebarBrandLine.tsx` is deleted.
