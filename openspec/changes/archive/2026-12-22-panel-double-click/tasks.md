## 1. Preference and lists

- [x] 1.1 `user_prefs.panel_page` in the op schema, `panelOpensPage`/`setPanelOpensPage`. Verify: `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`.
- [x] 1.2 A double-click and Enter keep the task in the side panel while it is off. Verify: `cd web && npx vitest run src/app/task-list/clickSelects.test.tsx` "Double-click opens the page".
- [x] 1.3 The switch in Appearance → Task details while Open tasks is In a side panel. Verify: settings shot.

## 2. Docs and checks

- [x] 2.1 Changelog fragment `changelog.d/Added/panel-double-click.md`, appearance settings guide. Verify: `make docs`, `make docs-check`, `make openspec-validate`, `cd web && npm test`.
