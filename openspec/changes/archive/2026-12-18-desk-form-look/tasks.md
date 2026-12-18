## 0. Design

- [x] 0.1 Clickable prototype with three layouts; the maintainer chose A "Sobria"
- [x] 0.2 Proposal stories `Proposals/desk-form-look` (form page, embedded, builder section); `make proposal-shots NAME=desk-form-look`; decision row in `docs/design-decisions.md`

## 1. Server

- [x] 1.1 `internal/sync/ops.go`: `form.logo`, `form.brand`, `form.intro`, `form.accent` (owner and admins only, validation of lengths and colours); `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; `CanWrite` tests for an editor
- [x] 1.2 `PUT` and `DELETE /api/v1/forms/{id}/logo`: type by first bytes, 1 MB, 4,096 px checked before decoding, re-encoded PNG of at most 512 px; tests for 401, 403, 404, a disguised file, an SVG, a bomb, metadata dropped
- [x] 1.3 `GET /api/v1/forms/{token}/logo` and `logo`, `brand`, `intro`, `accent` in the form definition; 404 after revocation; headers; tests; `go test ./...`

## 2. App

- [x] 2.1 The form page draws the look (A), embedded without logo and brand; happy-dom tests; story `Screens/Request form` gains "With a look"; `npm test`, `npm run build` in web/
- [x] 2.2 The builder's "Look" section with the lazy accent picker, read-only for editors; strings in every catalog (`make i18n-check`)
- [x] 2.3 Shots of the form page (stories `Screens/Request form` Form and With a look) at 1280 and 390 px, light and dark, before and after; `make check`

## 3. Docs

- [x] 3.1 `docs/api.md` (the logo routes and the new fields), the Service desk guide with its screenshot (`request-form`); `make docs-check`; changelog fragment
- [x] 3.2 Archive after `desk-forms`
