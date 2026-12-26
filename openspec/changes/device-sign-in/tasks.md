# Tasks

## 1. Agree on the direction

- [x] 1.1 The answers of the maintainer on #3215 and in the review of the draft spec are in the design, and the proposal, design and spec say the same. Verify: `make openspec-validate`.
- [ ] 1.2 Proposal stories `Proposals/device-sign-in` (A one step, B two steps, and the page that asks for a code), chosen by the maintainer (D7). Verify: `make proposal-shots NAME=device-sign-in`.

## 2. Server

- [ ] 2.1 Migration with the four tables, and the device grants in `internal/mcpoauth` on the shared rotation (D3). Verify: `go test ./internal/store ./internal/mcpoauth` with rotation, reuse, expiry after 180 days, a workspace limit kept across a refresh, a deactivated account, and a grant refused when the ending counter moved (D5).
- [ ] 2.2 Pending sign-ins in memory: codes, expiry, removal, interval, bounds (D2, D6). Verify: `go test -race ./internal/httpapi` with a fake clock: pending, `slow_down` up to 60 seconds, expired, denied, `invalid_grant` once forgotten, collected once under concurrent polls, a full map refusing with 429 and keeping every pending entry.
- [ ] 2.3 `POST /api/v1/device/sign-in` (with the requested workspaces, checked for form only), `/token` (answering with `scope` and `workspaces`) and `/sign-out` with their limits, and no CORS headers on them with `OPENTODO_CORS_ORIGINS` set (D1, D4). Verify: `go test ./internal/httpapi`, one test for each row of the spec's two error tables (the start's `invalid_request` also for an empty list and for 51 workspaces) and one for a preflight from a listed origin.
- [ ] 2.4 `GET /device`, lookup, approve and cancel, session only, approve with a recently confirmed session, with the limits on wrong codes, the stricter name cleaning and the audit event with its two fields (D7, D10). Verify: `go test ./internal/httpapi ./internal/audit`: no session, each token scope, cross-site, a session not confirmed recently (approve refused, cancel accepted), a session that must enrol a second factor, a second answer, a foreign workspace, a narrower and a wider scope, the eleventh wrong code, a name with a direction override, an empty name, a request that names workspaces (lookup names only the person's, approve narrows and refuses widening, a request with none of the person's), a narrowed approval visible in the token response, and lookup, approve, cancel and `GET /device` on a demo instance.
- [ ] 2.5 Sign out everywhere, password change, reset and deactivation end device grants and their access tokens and move the ending counter (D5). Verify: `go test -race ./internal/auth ./internal/httpapi`, for each of the four: a signed-in device, an approval not yet collected (`access_denied`, no grant), and an ending between creating the grant and attaching the token, and between a rotation and attaching (no accepted token afterwards).
- [ ] 2.6 `GET` and `DELETE /api/v1/me/apps` include devices, with `kind`, `scope` and `workspaces` as new fields; `GET /api/v1/tokens` leaves device tokens out; `/healthz` and `/api/v1/health` say `device_sign_in`, `false` on a demo instance. Verify: `go test ./internal/httpapi`; the recorded v1 surface shows additions only.
- [ ] 2.7 The new routes are in the route matrix, the demo deny list (`internal/httpapi/demo.go`, `GET /device` and the approve route included) and the pinned security policies. Verify: `go test ./internal/httpapi -run 'Policy|RouteMatrix|Demo'`, then `go test ./...`.

## 3. Web

- [ ] 3.1 The chosen confirmation and the page that asks for a code, loaded lazily. Verify: `npm test` and `npm run build` in web/; `make bundle-budget`.
- [ ] 3.2 Sign-in returns to `/device` with its code, also after the page left for a provider and came back (D7), and the service worker leaves `/device` to the server. Verify: `npm test` in web/ (`swRoutes`, the sign-in return from the address and from session storage, an address of another origin or another path dropped, a stored address older than ten minutes dropped). Before building, try `/app/sign-in` with a provider on `main` and note in the pull request whether today's return survives.
- [ ] 3.3 Devices in Settings → Account with their access and Sign out; the confirmation's sentences for `read`, `full`, a workspace limit and an encrypted account; the device's name marked as the device's own, the code in large type above the name, the requested workspaces that are the person's own, all selected, with narrowing only, `read` in place of a requested `full`, and Cancel alone when none is; the re-authentication dialog on `reauth_required`. Verify: `npm test` in web/; before and after shots at 1280 and 390 px, light and dark.
- [ ] 3.4 Texts through `t()`. Catalogs of languages without a speaker at hand follow `docs/translating.md`; none is machine-translated. Verify: `make i18n-check`.
- [ ] 3.5 The new screens are in the screen inventory and the accessibility statement. Verify: the accessibility gate at 360 and 1280 px, then `npm test` and `npm run build` in web/.

## 4. Docs and release

- [ ] 4.1 `docs/api.md`, `docs/openapi.json`, `docs/build-a-client.md` (a worked example with `curl`; save the new refresh token before using it; what a lost answer costs; the limits per address are shared by everything behind one address, so a server that polls for many people refreshes only near expiry), the self-hosting page (set `OPENTODO_BASE_URL` so the link opens on a phone), and the sessions help page. Verify: `make docs` and `make docs-check`.
- [ ] 4.2 `docs/security/threat-model.md`: controls, tests, and what is not defended (an approved stranger's device, the bound held full); `SECURITY.md`: the pending sign-ins kept in memory and the recorded events. Verify: `make docs-check`; every test it names exists.
- [ ] 4.3 End to end against a built server: start with `curl`, approve in a browser with a password and with single sign-on (signed out first, so the return after the provider is covered), poll, complete a task, refresh, sign out in Settings, 401. Verify: the run is written up in the pull request.
- [ ] 4.4 `changelog.d/Added/device-sign-in.md`, the `ROADMAP.md` row, and the change archived. Verify: `make docs`, then `make check`.
