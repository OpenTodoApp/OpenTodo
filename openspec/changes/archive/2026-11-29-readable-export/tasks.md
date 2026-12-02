# Tasks

## 1. Readable document and CSV

- [x] 1.1 `web/src/lib/readableExport.ts`: overlay of local plaintext on the export document (D1, D2), `encryption: null`, the count of values left out; verify `npm test -- readableExport` (an encrypted account's export gives plaintext titles and note bodies, undecryptable values are left out and counted)
- [x] 1.2 CSV writer and the tasks and notes files (D3): quoting, CRLF, BOM, importer column names, tombstones left out; verify `npm test -- readableExport` (CSV escaping cases)
- [x] 1.3 The device sends nothing: the only request is `GET /api/v1/export` without a body, the outbox is unchanged; verify `npm test -- readableExport`
- [x] 1.4 Round trip: the web test writes `internal/importer/testdata/readable-export.json` (`UPDATE_READABLE_FIXTURE=1`) and checks it is current; `TestReadableExportImports` imports it and the CSV into an empty account; verify `go test ./internal/importer -run 'TestReadableExport'`

## 2. Settings → Data

- [x] 2.1 The **Readable copy** row (D4): JSON for encrypted accounts, Tasks and Notes CSV for all, disabled offline or locked, the warning dialog on encrypted accounts, lazy module, `saveFile`; verify `npm test -- dataSettings`
- [x] 2.2 Strings in all catalogs; verify `make i18n-check`

## 3. Docs and checks

- [x] 3.1 `docs/import-export.md`, `docs/settings-data.md` (guide pages under 600 words), `docs/e2ee.md` (export row, re-import note); verify `make docs` and `make docs-check`
- [x] 3.2 Changelog fragment `changelog.d/Added/readable-export.md`; verify `make repo-check`
- [x] 3.3 `npx tsc`, `npm run lint`, `make ui-lint`, `make openspec-validate`
