## 1. Data and switch

- [x] 1.1 `internal/sync/ops.go`: `project.desk`, `task.request_status`, `task.requester` (kind and validation), `comment.visibility` (set once), entity `form`; `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; scope and `CanWrite` tests for forms and desk; `go test ./internal/sync/... ./internal/e2ee/...`
- [x] 1.2 Migration: `form_links` and `request_pages` (a request's page is outside the 100-page limit); reserved `form:` devices; `go test ./internal/store/...`
- [x] 1.3 Owner switch `desks.enabled` (`settings.Switch`) and `409 desk_unavailable` for encrypted accounts and the switch off; demo deny list; `go test ./internal/httpapi/...`

## 2. Server routes

- [x] 2.1 Form link create and revoke (owner and admins), with tests for 401, 403 and revocation at use time
- [x] 2.2 `GET /api/v1/forms/{token}`: the form as a visitor sees it, with a signed load time; tests for headers, noindex and no referrer
- [x] 2.2b The `/f/<token>` page route (the task page document, `t.html`; the form page itself is 3.5), `?embed=1` with `frame-ancestors` from the form's origins (strict origin parsing, never framable when unusable), redacted in the request log; tests
- [x] 2.3 `POST /api/v1/forms/{token}/submit`: validation, `ApplyStrict` with `form:<id>`, origin, requester, status, presets, request page; tests for success, 400, files refused, rate limits, honeypot, minimum fill time
- [x] 2.3b Attachments on submissions (at most 3 of 10 MB, the type allow-list checked by the first bytes, through `internal/blobs`, the link creator's quota); tests for too many, too large, disguised and disallowed files, nothing left behind
- [x] 2.4 Email confirmation (`form_pending`, 24 hours, one request per confirmation, `POST /api/v1/forms/confirm` (2.8), the secret in the link's fragment); tests for replayed, concurrent and expired confirmations, the mail limit per form, encryption turned on meanwhile. Without outgoing email a form with `confirm_email` answers `409 confirmation_unavailable`
- [x] 2.5 Request pages: status, public comments only, the requester as guest name, replies public; status transitions on guest replies; the team's subtasks, files, links and place stay off the page; tests on every requester path that internal comments never appear
- [x] 2.5b Review fixes: a request page is keyed on `request_pages` (fails closed when the requester is cleared); the per-link limit far above the per-address one and the daily cap charged only for created requests; `form_link.created` and `form_link.revoked` audit events; requester names of at most 40 characters; reserved field keys `website` and `stamp`; only owners and admins write a form's `redirect_url`, `origins` and `presets`; tests for each
- [x] 2.5c Security re-review: the daily cap reserves a slot before a submission is checked and gives it back when no request is made (a concurrent test); `attachments` joins the fields only owners and admins write; `docs/api.md` names the page a request loses to an ordinary one and the limits' reliance on `OPENTODO_TRUSTED_PROXIES`
- [x] 2.6 Email kinds `request_confirm`, `request_received`, `request_reply`, `request_resolved`, limits, templates in every mail language; `request_page_mail` keeps the proven address; tests with `smtptest`
- [x] 2.7 Security review of the server part: request emails only to the address confirmed by its requester, while the request still has it (no mail for forms without confirmation; repointing a request revokes its page); request kinds in their own mail windows (server and desk owner); agent tools refuse a request's status, title and description; a separate budget for unconfirmed files; the sweep keeps claimed submissions' files and account deletion removes pending ones; the sign-in limit checked before a confirmation or an embed lookup; the confirmation link from the canonical secret; at most fields + 13 multipart parts; minted page links stored as hashes; reply mail only when a comment becomes public; a regression test for each
- [x] 2.8 Second security review: visitor-caused and team-caused request mail in separate windows, at most 5 confirmations an hour per client address across forms, refused mail audited; `request_received` with a fixed subject; files read only after the stamp, honeypot and daily cap, at most 8 uploads at once; format and bidirectional characters stripped from file names; imports mail nothing; the confirmation link `/f/confirm#<secret>` without the form's token or the address, `POST /api/v1/forms/confirm` finding the form from the secret, the language the listed entry; a regression test for each

## 3. App

- [x] 3.1 Project menu "Desk…": desk mode, forms list, form builder with preview, presets; refusal reasons; happy-dom tests
- [x] 3.2 Share dialog: link, embed snippet, QR code (lazy), revoke; tests
- [x] 3.3 Request status property, menu and board column choice; composer Internal note / Reply to requester and the thread marks; tests
- [x] 3.4 Filter terms `request` and `request: <status>` in web and Go with shared vectors
- [x] 3.5 The public form page (own entry chunk): 360 px, keyboard, light and dark, languages; layout check. It also serves `/f/confirm#<secret>`: a "Confirm" button that posts `{secret}` to `POST /api/v1/forms/confirm` only when pressed, never on load (link scanners), and sends a submission's values before its files; the builder's "Email confirmation" switch (on for new forms when the server reports outgoing email) and "Allow files" (owner and admins); happy-dom tests (`web/src/page/formPage.test.tsx`, `web/src/app/desk/desk.test.tsx`)
- [x] 3.6 Strings in every catalog; `make i18n-check` (the server's new error codes)
- [x] 3.7 The web client stores the `form` entity, seals `task.requester` and `form.fields` as object content on an encrypted account, and reads a `form` origin by its title

## 4. API, agents, docs

- [x] 4.1 REST shapes and agent tools: `request_status`, `requester` (untrusted text), comment `visibility` (REST at creation; agents write internal notes only), read-only forms (`GET /api/v1/projects/{id}/forms`); tests and goldens
- [ ] 4.2 Docs: a "Service desk" guide with screenshots, `docs/filters.md`, the security docs (new public routes); `make docs-check` (`docs/api.md` "Service desks" is done)
- [ ] 4.3 Security review of the change before archiving; changelog fragment; `make check`, `make openspec-validate`
