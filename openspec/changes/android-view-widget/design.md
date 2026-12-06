# Design

## Decisions

- **D1 — Additive widget publication for workspaces.** `mobile/contract/schema/widgets.json` adds `ShellWidgetWorkspace` (`workspaces`), `ShellWidgetWorkspaceInbox` (`workspaceInboxes`), and optional `workspaceId` on `ShellWidgetTodayRow`, `ShellWidgetUpcomingRow`, and `ShellWidgetProject` (`x-since: 1`). When locked, `workspaces` carries `id` only, `workspaceInboxes` carries `workspaceId` and `count` with empty `tasks`, and `workspaceId` is omitted from rows.
- **D2 — Device-local per-widget configuration.** Each `ViewWidget` stores a `ViewWidgetConfig(workspaceId: String?, view: Kind, projectId: String?)` in `Prefs` keyed by `appWidgetId`, never synced, cleared on widget deletion and server sign-out.
- **D3 — Native Kit picker on add, reconfigure, and header tap.** `ViewConfigActivity` uses OpenTodo's Compose Native Kit (`ProvideKit`, `KitTheme`, `Sheet`) to pick Workspace ("All workspaces" or a specific workspace) and View (Today, Upcoming, Inbox, or a Project filtered to that workspace). Tapping the widget's header title reopens `ViewConfigActivity`; tapping a row opens the task; tapping a completion circle reuses `WidgetStore.complete` and `HiddenRun`.
- **D4 — Compatibility with older servers.** When an unlocked `publishWidget` payload lacks `workspaces` or `projects`, `WidgetMetaCompat` reads `opentodo` IndexedDB in the WebView (read-only) to attach `workspaces`, `projects`, `workspaceInboxes`, and row `workspaceId` values without altering server behavior.
- **D5 — Data model & size.** No server, op-log, API, or third-party dependency change. No new Android permission.
