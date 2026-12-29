# Tasks

- [x] 1.1 Who is the same and what changed, in the app and in Go, with shared cases. Verify: `npx vitest run src/lib/contactChanges.test.ts`, `go test ./internal/persons`.
- [x] 1.2 Choosing the changes in the import, one step of undo. Verify: `npx vitest run src/app/people`.
- [x] 1.3 `ot people contacts --update`. Verify: `go test ./internal/cli -run 'PeopleContacts|Schema'`.
- [x] 1.4 Docs, translations, changelog, shots at 1280 and 390 px. Verify: `make docs-check i18n-check`.
