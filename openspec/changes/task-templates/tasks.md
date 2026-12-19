## 1. Rule and data

- [ ] 1.1 `task.template` in `internal/sync/ops.go`, schema and contract fixture regenerated (`go test ./internal/sync`)
- [ ] 1.2 The templated rule in Go and TypeScript with shared vectors (`go test ./internal/kept`, `npm test` in web/)

## 2. Server

- [ ] 2.1 Agent tools, `ot` lists, digest and push leave templated tasks out; `get_task` still reads them (`go test ./internal/agenttools ./internal/httpapi`)
- [ ] 2.2 REST: `template` on the task, the `template` list parameter; API surface snapshot (`go test ./internal/httpapi`)
- [ ] 2.3 CalDAV, calendar feeds, vault, public links and routines leave templated tasks out (`go test ./...`)
- [ ] 2.4 The `task-templates` workspace feature (`go test ./...`)

## 3. Web

- [ ] 3.1 Proposal stories for the page and the picker, one chosen by the maintainer
- [ ] 3.2 Snapshot, reminders, widgets and geofences leave templated tasks out (`npm test`)
- [ ] 3.3 Menu entries, the Task templates page without checkboxes, the palette command, the feature switch; catalogs (`npm test`, `node scripts/i18n-check.mjs`)
- [ ] 3.4 New task from template as one undoable batch, offline (`npm test`)
- [ ] 3.5 Duplicate project keeps templates; Save as template leaves them out (`npm test`)
- [ ] 3.6 Screen inventory and accessibility gate (`make build && A11Y_ONLY=1 node scripts/ux-audit/tour.mjs`), bundle budget (`make bundle-budget`)

## 4. Docs

- [ ] 4.1 `docs/task-templates.md`, `docs/workspace-features.md`, `docs/api.md` (`make docs-check`)
- [ ] 4.2 `changelog.d/Added/task-templates.md`, `make check`
