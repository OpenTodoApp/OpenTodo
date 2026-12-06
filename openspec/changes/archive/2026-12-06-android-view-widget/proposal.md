# Change: Configurable View & Workspace widget on Android

## Why

OpenTodo currently offers separate fixed Android widgets for Today, Upcoming, Inbox, and Project. Users with multiple workspaces cannot pin a widget filtered to a specific workspace (for example, a "Work · Today" widget alongside a "Personal · Inbox" widget) or switch a widget's view and workspace without removing and re-adding a different widget.

## What Changes

- Extend the additive `publishWidget` bridge contract (`mobile/contract/schema/widgets.json`, `x-since: 1`) with:
  - optional `workspaceId` on `ShellWidgetTodayRow`, `ShellWidgetUpcomingRow`, and `ShellWidgetProject` (omitted while locked)
  - `ShellWidgetWorkspace` (`workspaces`) and `ShellWidgetWorkspaceInbox` (`workspaceInboxes`) on `ShellWidgetData`
- Update `web/src/lib/shellPublish.ts` to populate `workspaceId`, `workspaces`, and `workspaceInboxes` using `Partition` (counts only while locked).
- Add a resizable **View** (`ViewWidget`) Android home-screen widget with a Compose Native Kit configuration sheet (`ViewConfigActivity`, `APPWIDGET_CONFIGURE` + `reconfigurable` + header tap) where users pick:
  - **Workspace**: All workspaces or any published workspace
  - **View**: Today, Upcoming, Inbox, or any Project in the selected workspace
- Add a read-only IndexedDB compatibility enricher (`WidgetMetaCompat`) so older servers whose web bundle predates `workspaces`/`projects`/`workspaceInboxes` in `publishWidget` still populate workspaces, projects, labels, and per-workspace filters immediately.

## Impact

- Affected specs: `native-shells`
- Affected code: `mobile/contract/schema/widgets.json`, generated contract files, `web/src/lib/shellPublish.ts`, `mobile/android/app/` (`ViewWidget.kt`, `ViewConfigActivity.kt`, `WidgetMetaCompat.kt`, `WidgetModel.kt`, `Prefs.kt`, `Widgets.kt`, `Bridge.kt`, layouts, XML metadata, strings, tests).
- No server, database, op-log, or third-party dependency changes.
