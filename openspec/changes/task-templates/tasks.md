## 1. Rule and data

- [ ] 1.1 `task.template` and `user_prefs.task_templates` in `internal/sync/ops.go`; schema and contract fixture regenerated (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, then `go test ./internal/sync` and `npm test` in web/)
- [ ] 1.2 The templated rule in Go beside `internal/kept` and in `web/src/lib/subtasks.ts`, with shared vectors and their row in `docs/contracts.md` (`go test ./internal/kept`, `npm test` in web/, `make repo-check`)

## 2. Server

- [ ] 2.1 Agent tools, `ot` lists, digest and push leave templated tasks out where they leave kept ones out, completed ones included; `get_task` still reads them (`go test ./internal/agenttools ./internal/cli ./internal/digest ./internal/push`)
- [ ] 2.2 REST: `template` on the task, on `POST` and `PATCH`, the lists unchanged; the surface snapshot `internal/httpapi/testdata/v1_surface.json` (`go test ./internal/httpapi`)
- [ ] 2.3 A shared project: a member without the switch, push reminders, assignees kept, the change in the activity routes (`go test ./internal/httpapi ./internal/activity ./internal/push`)

## 3. Web

- [ ] 3.1 Proposal stories `Proposals/task-templates` for the page (with templates, empty), an open template and the picker; one alternative chosen by the maintainer and recorded in `design.md` (`make proposal-shots`)
- [ ] 3.2 The task snapshot leaves templated tasks out and derives its sets again when `template` changes on a parent; Completed, statistics, reminders, widgets and geofences follow (`npm test` and `npm run build` in web/)
- [ ] 3.3 The switch: Settings → Features row, off when missing, the "more features" button and sheet (`PERSONAL_FEATURES`, `NEW_FEATURES`), the row in More, the palette commands, the page's line while off (`npm test` and `npm run build` in web/)
- [ ] 3.4 Menu entries, Stop using as template with the switch off too, the Task templates page without checkboxes, completed steps shown as steps; catalogs for every shipped language (`npm test` and `npm run build` in web/, `node scripts/i18n-check.mjs`)
- [ ] 3.5 New task from template as one undoable batch, offline, with the limit; Duplicate project carries `template` (`npm test` in web/)
- [ ] 3.6 Activity: a label for the `template` field in `FIELD_LABELS`, in every shipped language (`npm test` in web/, `node scripts/i18n-check.mjs`)
- [ ] 3.7 Screen inventory and accessibility gate (`make build && A11Y_ONLY=1 node scripts/ux-audit/tour.mjs`), bundle budget (`make bundle-budget`), shots at 1280 and 390 px in light and dark (`make shots`)

## 4. Docs

- [ ] 4.1 `docs/task-templates.md`, with what calendar apps, the vault, public links and routines still see; `docs/settings-features.md`, `docs/api.md` (`make docs`, `make docs-check`)
- [ ] 4.2 `changelog.d/Added/task-templates.md`, `make check`
