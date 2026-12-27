## 1. Importer

- [x] 1.1 `omnifocus-backup` profile: transactions read from a package ZIP or a bare `contents.xml`, replayed in name order (`go test ./internal/importer -run OmniFocusBackup`)
- [x] 1.2 Mapping of folders, projects, actions, tags, dates, repeats, notes and rank order (`TestOmniFocusBackupMapping`, golden preview of `testdata/omnifocus-backup/`)
- [x] 1.3 Limits: inner archive budget, entry names, DOCTYPE, depth, encrypted package (`TestOmniFocusBackupLimits`)
- [x] 1.4 Sibling formats: `omnifocus-csv` chosen for a backup and the reverse (`TestOmniFocusSiblingFormats`)

## 2. Surfaces

- [x] 2.1 Format label "OmniFocus (backup)" and `.xml` accepted on the import screen; CLI format list (`npm test`, `npm run build` in web/)
- [x] 2.2 Docs: `docs/import.md` section and table row, `docs/switch/omnifocus.md` export steps for the backup; changelog fragment (`make docs-check`)
- [x] 2.3 `make check` passes
