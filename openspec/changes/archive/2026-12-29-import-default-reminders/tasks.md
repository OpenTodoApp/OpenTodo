# Tasks

Backend tasks run `go test ./...`; web tasks run `npm test` and `npm run build` in `web/`.

## 1. Server

- [x] 1.1 `planner.defaultReminder` in `internal/importer/default_reminder.go`, called from `foreignPlan.resolve`; past times dismissed. Verify: `TestImportAddsDefaultReminder`, `TestImportDefaultReminderPastIsQuiet`, `TestImportWithoutDefaultsAddsNone`.
- [x] 1.2 `Service.AddDefaultReminders` and `PlanDefaultReminders`: open, dated tasks of the job with no reminder row; recorded as created items. Verify: `TestAddDefaultRemindersToPastImport` (deleted reminder left alone, second run adds none, undo removes them), `TestAddDefaultRemindersOtherUsersJob`.
- [x] 1.3 Route `POST /api/v1/import/jobs/{id}/reminders` (signed-in, demo-denied), surface and OpenAPI. Verify: `TestImportRemindersRoute`, `TestImportRoutesRequireAuth`, `TestUndoForeignJob404`, `TestV1SurfaceIsAdditive`, `TestOpenAPIDescription`.
- [x] 1.4 `TestWritersThatNeverApplyIt` no longer lists the importer. Verify: `go test ./internal/defaultreminder`.

## 2. Web app

- [x] 2.1 **Add reminders** on a finished past import while a default is set, confirmation and result line; `api.addImportReminders`; catalogs. Verify: `importScreen.test.tsx`, `make i18n-check`, `npm run build`.

## 3. Docs and checks

- [x] 3.1 `docs/import.md`, `docs/reminders.md`, `docs/api.md`. Verify: `make docs-check`.
- [x] 3.2 `changelog.d/Fixed/import-default-reminders.md`. Verify: `make repo-check`.
