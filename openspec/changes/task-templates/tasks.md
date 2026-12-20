## 1. Rule and data

- [ ] 1.1 `task.template` in `internal/sync/ops.go`; schema and contract fixture regenerated (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, then `go test ./internal/sync` and `npm test` in web/)
- [ ] 1.2 The templated rule in Go beside `internal/kept` and in `web/src/lib/subtasks.ts`, with shared vectors and their row in `docs/contracts.md` (`go test ./internal/kept`, `npm test` in web/, `make repo-check`)
- [ ] 1.3 The `task-templates` workspace feature id, stored as off for new accounts and read as on where the key is missing (`go test ./internal/sync ./internal/store ./internal/httpapi`)
- [ ] 1.4 Blocked state ignores templated blockers, in Go and TypeScript with their vectors (`go test ./...`, `npm test` in web/)

## 2. Server

- [ ] 2.1 Agent tools, `ot` lists, digest and push leave templated tasks out, completed ones included; `get_task` still reads them (`go test ./internal/agenttools ./internal/cli ./internal/digest ./internal/push`)
- [ ] 2.2 REST: `template` on the task, on `POST` and `PATCH`, the `template` list parameter, the default list, `completed_after` and a view's tasks; the surface snapshot `internal/httpapi/testdata/v1_surface.json` (`go test ./internal/httpapi`)
- [ ] 2.3 The CalDAV view gives templated tasks no calendar (`calendarOf`, whole and partial views): listing, GET, DELETE, PUT with and without `If-Match`, `RELATED-TO`; `taskByUID` leaves them out for `DEPENDS-ON`, and a templated blocker is not served and is kept on a write; event mode (`go test ./internal/httpapi`)
- [ ] 2.3a sync-collection and CalDAV push: for a task whose `template`, `parent_id` or `deleted_at` changed since the token, the subtasks join the candidates, and a live task that is templated now is reported as removed; a stopped tree is reported as changed (`go test ./internal/httpapi`)
- [ ] 2.4 The task feed and calendar sync follow the view: the feed's `ETag` changes, the written event is removed without touching the due date and written again (`go test ./internal/calfeed ./internal/calsync ./internal/httpapi`)
- [ ] 2.5 Public links: `PublicProject` leaves templated tasks out, so read and tick follow; a published task page of a template answers `page_invalid` on every route (`go test ./internal/sync ./internal/httpapi`)
- [ ] 2.6 Routines: Find tasks, scheduled triggers, a step that names a templated task; scope vectors in Go and TypeScript (`go test ./...`, `npm test` in web/)
- [ ] 2.7 The vault engine: `fileTasks` leaves templated tasks out and `Printed` drops them; an edited line goes to the conflict file as for a trashed task; `placeTasks` turns a line with a templated id into text; a later change of the file trashes nothing; TaskNotes notes; lines written again after stop; sync vectors (`go test ./internal/vault`)
- [ ] 2.8 A shared project: members' lists, push reminders, assignees kept, the change in the activity routes (`go test ./internal/httpapi ./internal/activity ./internal/push`)

## 3. Web

- [ ] 3.1 Proposal stories `Proposals/task-templates` for the page (with templates, empty, feature off), an open template and the picker; one alternative chosen by the maintainer and recorded in `design.md` (`make proposal-shots`)
- [ ] 3.2 Snapshot, Completed, statistics, reminders, widgets and geofences leave templated tasks out (`npm test` and `npm run build` in web/)
- [ ] 3.3 Menu entries, the Task templates page without checkboxes, completed steps shown as steps, the palette commands, pickers, no timer or Focus start; catalogs for every shipped language (`npm test` and `npm run build` in web/, `node scripts/i18n-check.mjs`)
- [ ] 3.4 New task from template as one undoable batch, offline, with the limit (`npm test` in web/)
- [ ] 3.5 Duplicate project keeps templates; Save as template leaves them out (`npm test` in web/)
- [ ] 3.6 The feature everywhere the eight are listed: setup tile and Help page, "more features" count, Settings → Features row with the templates link, Settings → Workspaces → Features, sidebar More, palette (`npm test` and `npm run build` in web/)
- [ ] 3.7 The page while the feature is off: the line, the templates, Stop using as template only (`npm test` in web/)
- [ ] 3.8 Activity: a label for the `template` field in `FIELD_LABELS`, in every shipped language (`npm test` in web/, `node scripts/i18n-check.mjs`)
- [ ] 3.9 Screen inventory and accessibility gate (`make build && A11Y_ONLY=1 node scripts/ux-audit/tour.mjs`), bundle budget (`make bundle-budget`), shots at 1280 and 390 px in light and dark (`make shots`)

## 4. Obsidian plugin

- [ ] 4.1 The rule and the vault behaviour in the plugin's engine, with the shared vectors (`npm test` in obsidian/)

## 5. Docs

- [ ] 5.1 `docs/task-templates.md`; `docs/workspace-features.md`, `docs/api.md`, and the CalDAV, calendar feeds, calendar sync, vault, public links, routines and sharing pages (`make docs`, `make docs-check`)
- [ ] 5.2 `changelog.d/Added/task-templates.md`, `make check`
