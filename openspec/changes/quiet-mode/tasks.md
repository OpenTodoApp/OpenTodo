## 1. Preference

- [ ] 1.1 Declare `user_prefs.quiet` in `internal/sync/ops.go` `Schema`; `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema` then `go test ./...`
- [ ] 1.2 The switch in Settings → Appearance, with Undo; `npm test` in `web/` covers it toggling offline and converging

## 2. Screens

- [ ] 2.1 Rows, list headers, sidebar, tab bar and Today read the flag (D1); `npm test` covers each scenario of the spec
- [ ] 2.2 App icon badge and native Today follow it through the bridge; checked on an Android and an iPhone build
- [ ] 2.3 Quiet budgets in `web/src/app/budget.json`; the layout check measures them at 390 and 1280 px; `make shots` light and dark

## 3. Docs

- [ ] 3.1 `docs/quiet-mode.md` and a changelog fragment `changelog.d/Added/quiet-mode.md`; `make docs` and `make docs-check`
