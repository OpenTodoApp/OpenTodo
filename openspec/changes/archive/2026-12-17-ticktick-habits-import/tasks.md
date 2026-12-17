# Tasks

## 1. Server

- [x] 1.1 Read `.xlsx` workbooks with the standard library under the archive limits (`internal/importer/xlsx.go`). Verify: `go test ./internal/importer -run TestTickTickHabitsUntrusted` and `FuzzParse`.
- [x] 1.2 The `ticktick-habits` profile and its synthetic fixture. Verify: `go test ./internal/importer -run 'TestTickTickHabitsParse|TestTickTickHabitsFixture|TestDetectEveryFixture'`.
- [x] 1.3 Plan habits, records and tallies through the op log; undo removes tallies. Verify: `go test ./internal/importer -run TestTickTickHabitsImport`.
- [x] 1.4 `ot import --format ticktick-habits`. Verify: `go test ./internal/cli -run Import`.

## 2. Web

- [x] 2.1 The format label and `.xlsx` in the file picker, translated. Verify: `npm test` in `web/` and `make i18n-check`.

## 3. Docs

- [x] 3.1 `docs/import.md` and `docs/switch/ticktick.md`. Verify: `make docs-check`.
