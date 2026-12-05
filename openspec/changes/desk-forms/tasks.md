## 1. Data and switch

- [ ] 1.1 `internal/sync/ops.go`: `project.desk`, `task.request_status`, `task.requester` (kind and validation), `comment.visibility` (set once), entity `form`; `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; scope and `CanWrite` tests for forms and desk; `go test ./internal/sync/... ./internal/e2ee/...`
- [ ] 1.2 Migration: `form_links`, `form_pending`; reserved `form:` devices; `go test ./internal/store/...`
- [ ] 1.3 Owner switch `desks.enabled` (`settings.Switch`) and `409 desk_unavailable` for encrypted accounts and the switch off; demo deny list; `go test ./internal/httpapi/...`

## 2. Server routes

- [ ] 2.1 Form link create and revoke (owner and admins), with tests for 401, 403 and revocation at use time
- [ ] 2.2 `GET /api/v1/forms/{token}` and the `/f/<token>` page, `?embed=1` with `frame-ancestors` from the form; tests for headers, noindex and no referrer
- [ ] 2.3 `POST /api/v1/forms/{token}/submit`: validation, attachments, `ApplyStrict` with `form:<id>`, origin, requester, status, presets, request page; tests for success, 400, attachments refused, rate limits, honeypot, minimum fill time
- [ ] 2.4 Email confirmation (`form_pending`, 24 hours, one request per confirmation); tests
- [ ] 2.5 Request pages: status, public comments only, the requester as guest name, replies public; status transitions on guest replies; tests on every requester path that internal comments never appear
- [ ] 2.6 Email kinds `request_received`, `request_reply`, `request_resolved`, limits, templates in every mail language; tests with `smtptest`

## 3. App

- [ ] 3.1 Project menu "Desk…": desk mode, forms list, form builder with preview, presets; refusal reasons; happy-dom tests
- [ ] 3.2 Share dialog: link, embed snippet, QR code (lazy), revoke; tests
- [ ] 3.3 Request status property, menu and board column choice; composer Internal note / Reply to requester and the thread marks; tests
- [ ] 3.4 Filter terms `request` and `request: <status>` in web and Go with shared vectors
- [ ] 3.5 The public form page (own entry chunk): 360 px, keyboard, light and dark, languages; layout check
- [ ] 3.6 Strings in every catalog; `make i18n-check`

## 4. API, agents, docs

- [ ] 4.1 REST shapes and agent tools: `request_status`, `requester` (untrusted text), comment `visibility`, read-only forms; tests and goldens
- [ ] 4.2 Docs: a "Service desk" guide with screenshots, `docs/api.md`, `docs/filters.md`, the security docs (new public routes); `make docs-check`
- [ ] 4.3 Security review of the change before archiving; changelog fragment; `make check`, `make openspec-validate`
