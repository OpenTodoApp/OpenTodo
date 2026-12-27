## 1. Build

- [x] 1.1 Split a checklist into description and items (D1, D2) (`go test ./internal/importer -run TickTickChecklist`)
- [x] 1.2 Items of a closed task are completed at its time (D3) (same test)
- [x] 1.3 Fixture `testdata/ticktick-csv/checklists.csv` with its golden preview (`go test ./internal/importer -run NamedFormat`)
- [x] 1.4 `docs/import.md`, `docs/switch/ticktick.md`, changelog
