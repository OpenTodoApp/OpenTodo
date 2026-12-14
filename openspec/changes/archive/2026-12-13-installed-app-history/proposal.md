# Proposal

## Why

The installed app opens in its own window without the browser's bar, so on a computer there is no Back or Forward button: the only way back to the last page is a keyboard shortcut or a trackpad gesture (GitHub issue #1946). A mouse without side buttons has no way at all.

## What Changes

- **Back and Forward in the installed app.** In the installed app on a computer (from 768 px), the sidebar's header row shows Back and Forward between the workspace control and Search. They step through the window's history, like the browser's own buttons and the keyboard shortcuts that already do this.
- **Off where there is no step.** Back is off on the first page of the window and Forward until the user went back, where the browser says so (the Navigation API); elsewhere both stay on.
- **Nowhere else.** A browser tab has its own buttons, a phone has the tab bar, Back in the bar and the edge swipe, and a native app frame draws its own Back: none of them gets the two buttons. The icon rail does not show them.

Out of scope: new keyboard shortcuts (the browser's own, Alt+← and Alt+→ or ⌘[ and ⌘], already work in the installed window), a history menu on a long press, and Back and Forward inside a dialog or panel.

Advances no ROADMAP item; it answers issue #1946.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: a new requirement, "Back and Forward in the installed app".

## Impact

- `web/src/app/HistoryButtons.tsx` (new, its own chunk), `web/src/app/Sidebar.tsx`, `web/src/ui/patterns/Sidebar.tsx` (a `nav` slot in `SidebarHeader`), `web/src/app/historyButtons.test.tsx`, one new message ("Forward") in every catalogue, `docs/install-app.md`.
- No data change, no new op field, no new route, no new dependency. The entry chunk grows by the lazy import only.
