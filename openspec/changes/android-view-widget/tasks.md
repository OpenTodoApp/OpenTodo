# Tasks

- [x] Extend `mobile/contract/schema/widgets.json` (`x-since: 1`) with `workspaceId`, `ShellWidgetWorkspace`, and `ShellWidgetWorkspaceInbox`, and regenerate contract artifacts (`make bridge-contract`)
- [x] Publish `workspaceId`, `workspaces`, and `workspaceInboxes` from `web/src/lib/shellPublish.ts` with unit tests
- [x] Extend `WidgetModel.kt` and `Prefs.kt` to parse workspaces, workspace inboxes, and row `workspaceId`, with workspace-filtered view helpers
- [x] Add `ViewWidget.kt`, `ViewConfigActivity.kt`, `WidgetMetaCompat.kt`, XML widget metadata & layout, manifest entries, and `Widgets.kt`/`Bridge.kt` wiring
- [x] Add 10-locale Android strings and unit tests (`ViewWidgetTest.kt`); verify web tests, `make openspec-validate`, `node scripts/bridge-contract.mjs --check`, and `make android`
