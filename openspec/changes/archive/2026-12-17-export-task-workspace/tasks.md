## 1. The tasks CSV

- [x] 1.1 `workspace` and `workspace_id` columns, placed as the app places a task (`npx vitest run src/lib/readableExport.test.ts`)
- [x] 1.2 The importer fixture and its round trip (`UPDATE_READABLE_FIXTURE=1`, `go test ./internal/importer -run TestReadableExportImports`)
- [x] 1.3 `docs/import-export.md` (`make docs-check`)

## 2. Check

- [x] 2.1 `npm test` and `npm run build` in web/, `make openspec-validate`, `make docs-check`
