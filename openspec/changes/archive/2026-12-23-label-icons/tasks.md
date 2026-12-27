## 1. Data and API

- [x] 1.1 Add `label.icon` to the op schema and regenerate (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`).
- [x] 1.2 Validate `icon` on `/api/v1/labels` create and patch (catalogue name or null), with tests in `internal/httpapi`.
- [x] 1.3 Accept `icon` in `create_label` and `update_labels` and in the agent REST label patch; tests in `internal/agenttools` and `internal/httpapi`. Run `go test ./...`.

## 2. Web app

- [x] 2.1 Add `icon` to the client `Label` type and the label update path; the label menu's Appearance… offers the icon picker. Test in `web/src/app`.
- [x] 2.2 Sidebar row, Labels page and label header show the marker; chips show the icon (D3). Tests and stories; `npm test`, `npm run build`.
- [x] 2.3 Shots at 1280 and 390 px, light and dark; ui baselines for changed stories.

## 3. Wrap up

- [x] 3.1 Docs (labels guide), changelog fragment, `make docs`, `make docs-check`, `make openspec-validate`, `make check`.
