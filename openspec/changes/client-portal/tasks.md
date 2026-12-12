## 0. Before starting

- [ ] 0.1 The maintainer answers the open questions in design.md (at least 1, 2, 3, 5, 6, 9 and 10) and the artifacts are updated to match; `openspec validate --all --strict`
- [ ] 0.2 `desk-forms` is archived (this change modifies `outgoing-email` on top of its kinds and builds on `service-desks` and `request-forms`); `make openspec-validate`

## 1. Identity and data

- [ ] 1.1 Migration: `clients`, `client_sessions`, `client_invitations`, `client_resets`, `client_desks`, `client_requests`; `go test ./internal/store/...`
- [ ] 1.2 `internal/auth` client service: create, invite, accept, sign-in with uniform timing, sessions (`otc_` secrets, hash only), password change and reset, deactivate, delete, erase, reusing the account password policy, hashing and lockout windows; tests for each, including that `POST /api/v1/auth/login`, app passwords, MCP OAuth and the app sign-in exchange never accept a client's credentials; `go test ./internal/auth/...`
- [ ] 1.3 Op schema: `form.portal`, `project.portal_signup` (owner and admins only in `CanWrite`), `attachment.visibility` (set once); `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; scope and `CanWrite` tests; `go test ./internal/sync/... ./internal/e2ee/...`
- [ ] 1.4 Reserved device prefix `portal:` (refused on `/api/v1/sync`); history label; `go test ./internal/sync/...`
- [ ] 1.5 Owner switch `portal.enabled` with its prerequisites and `409 portal_unavailable`; `go test ./internal/httpapi/ -run Portal`

## 2. Policy and separation (the security core)

- [ ] 2.1 `httpx.KindPortal`, `requirePortal` (only `opentodo_portal`, no `Authorization` header, switch, active client, same-origin writes; no `*auth.User` on the context); registration rules in `policy_test.go` (prefix, demo, public reasons); `go test ./internal/httpapi/ -run Policy`
- [ ] 2.2 `TestPortalCredentialRefusedOutsidePortal`: every non-portal, non-public route in the table, plus WebSocket and SSE, CalDAV and `.well-known`, MCP and OAuth, attachments, avatars and the app sign-in exchange, with the portal cookie, the secret as a bearer token and as the session cookie: 401 and nothing changed
- [ ] 2.3 `TestAccountCredentialRefusedOnPortal`: every portal route with a session and with full, admin, app, read and agent tokens: 401; public routes answer the same with and without a portal cookie
- [ ] 2.4 Demo: one deny-list entry "Client portal" for `/api/v1/portal`, `/api/v1/clients`, `/api/v1/client-invitations`; switch fixed off; `TestDemoDenyListMatchesPolicy`
- [ ] 2.5 Refuse `PUT /api/v1/encryption/keys` with `409 desk_owned` for an account owning a desk; tests; `go test ./internal/httpapi/ -run Encryption`

## 3. Portal routes

- [ ] 3.1 Sign-in, sign-out, password change, reset request and use, invitation preview and acceptance; tests for 401, the lockout, expired and reused links
- [ ] 3.2 `GET /api/v1/portal/requests` and `/{id}`: the D3 visibility checks and the D4 allow-list view (`portalRequestView`), last update from public changes only; tests per rule (other client, revoked grant, moved task, desk off, encrypted account) and for each leak (internal note, internal file, label, custom field, timing)
- [ ] 3.3 `GET /api/v1/portal/requests/{id}/files/{fileId}`: visibility on every call, download headers; tests for 404 on an internal file
- [ ] 3.4 `GET /api/v1/portal/forms` and `POST /api/v1/portal/requests`: forms with `portal` in granted desks, validation as the form route, requester from the client, files, daily cap shared with the public form, link with `how = portal`; tests for 400, 404 and the cap
- [ ] 3.5 Replies (public comment and public attachments) and close; status transitions as desk-forms D2; convergence test with a concurrent member op; limits
- [ ] 3.6 Preferences and the client's own export; tests
- [ ] 3.7 `POST /api/v1/portal/signup` and the sign-up link (D7); claim of earlier requests on a proven address; tests that an unconfirmed form submission is never linked and that editing `requester` changes no link

## 4. Client administration routes

- [ ] 4.1 `/api/v1/clients` and `/api/v1/client-invitations` (owner and admins, `admin` tokens, recent re-authentication for writes and export): list, invite one or a list, resend, revoke, grants, deactivate, reactivate, reset, delete, erase (ops through `ApplyStrict`), export, link and unlink; tests for 401, 403 `forbidden`, 403 `insufficient_scope`, 400 and 429
- [ ] 4.2 Audit events of D10 in the transaction of each change; tests that no secret, name or content is recorded; `go test ./internal/audit/... ./internal/httpapi/...`
- [ ] 4.3 Clients never appear in `/api/v1/users`, pickers, membership or counts; tests

## 5. Email

- [ ] 5.1 Kinds `client_invitation`, `client_password_reset`, `client_signup` in every mail language; tests with `smtptest`
- [ ] 5.2 Request kinds for linked requests: the client's address, the portal link, the client's preferences; a test that an edited requester gets nothing; `go test ./internal/mail/... ./internal/httpapi/...`

## 6. App and portal

- [ ] 6.1 Settings → Clients: list, invite (single and pasted list), invitation links when email is off, grants, actions with confirmations, export and erase with the history caveat; happy-dom tests; `npm test` and `npm run build` in web/
- [ ] 6.2 Desk dialog: "In the portal" per form and "Offer portal accounts" per desk (owner and admins); the "Portal" mark on a linked requester; the "Visible to the requester" label on a request's description (if open question 6 says so); tests
- [ ] 6.3 `/portal` as its own entry chunk: sign-in, accept, reset, sign-up, list, request view, new request, reply with files, close, settings; 360 px, keyboard, light and dark, languages; `make bundle-budget`, layout check, shots at 1280 and 390 px light and dark
- [ ] 6.4 The request page's "Get a portal account" offer; test
- [ ] 6.5 Strings in every catalog; `make i18n-check`

## 7. Docs and review

- [ ] 7.1 Docs: a "Client portal" guide (inviting, grants, what clients see, erasure and the history caveat), `docs/api.md` (portal and client routes, the portal policy), the security docs (the new credential and its separation); `make docs` and `make docs-check`
- [ ] 7.2 A dedicated security review of the change before it ships (#2501 rule), covering D2 to D5; findings fixed with tests
- [ ] 7.3 Changelog fragment `changelog.d/Added/client-portal.md`; `make check`; `make openspec-validate`
