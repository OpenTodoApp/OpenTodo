# Tasks

## 1. Setup token from a file

- [x] 1.1 Config and first registration read `OPENTODO_SETUP_TOKEN_FILE` (D1). Verify: `go test ./internal/config ./internal/auth ./internal/httpapi` with a file written after start, a wrong token, no file, both set.
- [x] 1.2 Docs: `docs/self-hosting/` lists the setting. Verify: `make docs` and `make docs-check`.

## 2. A code to connect an app

- [x] 2.1 Proposal story `Proposals/companion-setup`, chosen by the maintainer. Verify: `make proposal-shots`.
- [x] 2.2 The row and the sheet (D2). Verify: `npm test` and `npm run build` in web/; shots at 1280 and 390 px, light and dark.

## 3. Release

- [ ] 3.1 `changelog.d/Added/companion-setup.md`; `make check`. Verify: CI green.
