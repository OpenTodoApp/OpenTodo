# Tasks

## 1. Server

- [x] 1.1 `options.content` (`""` or `"device"`) in `internal/importer`: own format only, content values dropped and titles cleared before planning, routines, attachments and guest replies skipped, unchanged overwrite rows recorded as updated (D2); verify `go test ./internal/importer -run 'TestDeviceContent'` (no stored op of the job carries plaintext content; wrong format refused)
- [x] 1.2 `Service.Items` and `GET /api/v1/import/jobs/{id}/items` (D3), signed in, 404 for another account; verify `go test ./internal/httpapi -run TestImportItems`
- [x] 1.3 OpenAPI and v1 surface; verify `UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription`, `go test ./internal/httpapi -run TestV1SurfaceIsAdditive -update`, then `go test ./internal/importer/... ./internal/httpapi/... ./internal/sync/...`

## 2. Web

- [x] 2.1 `web/src/lib/importContent.ts`: `splitOwnExport` allow-list (D1); verify `npm test -- importContent` (the upload body holds none of the file's texts; envelopes, numbers and structure kept; routines, attachments and guest replies counted)
- [x] 2.2 `writeImportContent` and the pending record (D4, D5, D6); verify `npm test -- importContent` (content uploaded sealed through `prepareOutgoing`; items that do not qualify not written; waiting for rows; resume after an interruption; undone job discarded; failed job writes what was written)
- [x] 2.3 `api.importJobItems`, `ImportOptions.content`, the Import screen (split before preview and import on an encrypted account, titles from the file, status line, resume on open) (D7); verify `npm test -- importScreen importContent uiCorrectness` and `npx tsc --noEmit`
- [x] 2.4 Strings in all catalogs; verify `make i18n-check`

## 3. Docs and checks

- [x] 3.1 `docs/e2ee.md` (exports and the import row), the import docs, `docs/api.md`; verify `make docs` and `make docs-check`
- [x] 3.2 Changelog fragment `changelog.d/Security/encrypted-reimport.md`; verify `make repo-check`
- [x] 3.3 `npm run lint`, `make openspec-validate`
