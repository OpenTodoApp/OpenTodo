## Why

With "Open tasks: In a side panel", a double-click on a row, or Enter on the task the panel shows, still opens the full task page. People who work in the panel trigger it by accident and lose the list they were in (GitHub issue #3311).

## What Changes

- Settings → Appearance → Task details gains "Double-click opens the page", on by default, shown while Open tasks is In a side panel.
- Switched off, a double-click on a row shows the task in the side panel, and Enter on the task the panel already shows keeps it there. The page stays one click away from the panel.
- The choice is a new synced user preference, `user_prefs.panel_page` ("" or "never").

## Capabilities

### Modified Capabilities
- `task-list-presentation`: "A click selects the row, a second click edits its title" lets the account keep a double-click in the side panel.

## Impact

Additive op field `user_prefs.panel_page` (`internal/sync/ops.go`, generated schema). `web/src/lib/rowClickPref.ts`, `useListBindings.ts`, `useListShortcuts.ts`, `useRowEditing.ts`, Appearance settings. The Inbox's split and the dialog are unchanged.

Out of scope: the calendar's and the timeline's double-click. Advances no ROADMAP.md item.
