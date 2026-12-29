# Tasks

- [x] 1.1 App passwords for contacts. Verify: `go test ./internal/auth ./internal/store`.
- [x] 1.2 The card in both directions, with a fuzz test of the round trip. Verify: `go test ./internal/persons`.
- [x] 1.3 The address book. Verify: `go test ./internal/httpapi -run Contacts`, and vdirsyncer against a running server.
- [x] 1.4 Sync with phone. Verify: `npx vitest run src/app/people`.
- [x] 1.5 Docs, API description, translations, changelog. Verify: `make docs-check i18n-check`.
