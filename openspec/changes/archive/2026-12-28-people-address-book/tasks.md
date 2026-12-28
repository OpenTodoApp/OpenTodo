# Tasks

## 1. Server

- [x] 1.1 The vCard reader in `internal/persons` over the vectors shared with `vcard.ts` (D4). Verify: `go test ./internal/persons`, `npx vitest run src/lib/vcard.test.ts`.
- [x] 1.2 Finding and reading address books (D3) with a fake CardDAV server. Verify: `go test ./internal/calsync -run Contacts`.
- [x] 1.3 The route (D1, D2) with 401, token, foreign connection, private target, switch and audit tests. Verify: `go test ./internal/httpapi -run Contacts`.
- [x] 1.4 `ot people contacts`. Verify: `go test ./internal/cli -run People`.

## 2. Client

- [x] 2.1 Accounts in the import dialog (D5). Verify: `npx vitest run src/app/people`, `make shots`.

## 3. Close

- [x] 3.1 `docs/people.md`, `api.md`, `cli.md`, `caldav.md`; translations; changelog. Verify: `make docs-check`, `make i18n-check`.
- [x] 3.2 Security review of the diff, findings fixed; `make check`, `make bundle-budget`. Verify: both pass.
