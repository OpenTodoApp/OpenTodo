## 1. Server

- [x] 1.1 `ICalToAppPriority` reads 1–4, 5 and 6–9 as p1, p2 and p3. Verify: `go test ./internal/caldav ./internal/importer` (every value from -1 to 10, the round trip of the four levels)

## 2. Docs

- [x] 2.1 `docs/caldav.md`, `docs/import.md` and the changelog fragment `changelog.d/Fixed/caldav-priority-bands.md`. Verify: `make docs-check`
