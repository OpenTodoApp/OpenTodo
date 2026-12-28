# Proposal

## Why

With Native screens on, the iPad and Android tablet draw their own sidebar from the web app's `sidebar` view. The web sidebar shows one line above its footer while the sync needs attention (offline with changes waiting, a sync error, signed out, locked, a server limit; sync-indicator-attention), and the native sidebar has no such line. A person on a tablet cannot tell that their changes are not reaching the server (#3622, follow-up).

## What Changes

- The `sidebar` view gets an optional `status`: the sync line's severity (warning or error), its words and the sentence a screen reader reads, from the same function the web footer uses (`syncLine`). Absent while the sync is healthy, as on the web.
- The iOS and Android native sidebars draw it at the foot of the sidebar, below the list: a shaped icon (hourglass for a warning, a circled mark for an error) and the words. A tap asks the page to sync now (the existing `sync` intent), as the web footer's Retry.
- Older shells ignore the field; older web apps never send it.

Out of scope: the web footer's details popover (Copy, Retry) and two-factor set-up from the line; the account row, notifications and Your apps of the web footer.

No op field, route, setting, environment variable or dependency.

Roadmap: none (multi-device parity); GitHub issue #3622.

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

`mobile/contract/schema/channel.json` (additive: `ShellSidebarView.status`, `ShellSidebarStatus`, `ShellSyncSeverity`) and the generated files; `web/src/app/SyncStatus.tsx` (`syncLine`, `useSyncLine`), `web/src/app/surfaces/sidebarView.ts`, `useSidebarView.ts`; iOS `SidebarScreen.swift`; Android `SidebarScreen.kt`, `SidebarSurface.kt`, `Glyph.kt`. Fixture `sidebar-offline.json`.
