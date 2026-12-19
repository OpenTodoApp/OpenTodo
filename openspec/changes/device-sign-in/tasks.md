# Tasks

## 1. Agree on the direction

- [ ] 1.1 The open questions of `design.md` are answered in #3215, and the proposal, design and spec say the same. Verify: `make openspec-validate`.
- [ ] 1.2 Proposal stories `Proposals/device-sign-in` (A one step, B two steps, and the page that asks for a code), chosen by the maintainer (D7). Verify: `make proposal-shots NAME=device-sign-in`.

## 2. Server

- [ ] 2.1 Migration with the three tables, and the device grants in `internal/mcpoauth` on the shared rotation (D3). Verify: `go test ./internal/store ./internal/mcpoauth` with rotation, reuse, expiry, a workspace limit kept across a refresh, and a deactivated account.
- [ ] 2.2 Pending sign-ins in memory: codes, expiry, interval, bounds (D2, D6). Verify: `go test -race ./internal/httpapi` with a fake clock: pending, `slow_down`, expired, denied, collected once under concurrent polls, full map.
- [ ] 2.3 `POST /api/v1/device/sign-in`, `/token` and `/sign-out` with their limits (D1). Verify: `go test ./internal/httpapi`, one test for each row of the spec's error table.
- [ ] 2.4 `GET /device`, lookup and answer, session only, with the limits on wrong codes and the audit event (D7). Verify: `go test ./internal/httpapi`: no session, each token scope, cross-site, a foreign workspace, the eleventh wrong code.
- [ ] 2.5 Sign out everywhere, password change, reset and deactivation end device grants and their access tokens (D5). Verify: `go test ./internal/auth ./internal/httpapi`, one test for each of the four.
- [ ] 2.6 `GET` and `DELETE /api/v1/me/apps` include devices, with `kind`, `scope` and `workspaces` as new fields; `/healthz` says `device_sign_in`. Verify: `go test ./internal/httpapi`; the recorded v1 surface shows additions only.
- [ ] 2.7 The new routes are in the route matrix, the demo deny list and the pinned security policies. Verify: `go test ./internal/httpapi -run 'Policy|RouteMatrix|Demo'`.

## 3. Web

- [ ] 3.1 The chosen confirmation and the page that asks for a code, loaded lazily. Verify: `npm test` and `npm run build` in web/; `make bundle-budget`.
- [ ] 3.2 Sign-in returns to `/device` with its code, and the service worker leaves `/device` to the server. Verify: `npm test` in web/ (`swRoutes`, the sign-in return, an address of another origin dropped).
- [ ] 3.3 Devices in Settings → Account with their access and Sign out. Verify: `npm test` in web/; before and after shots at 1280 and 390 px, light and dark.
- [ ] 3.4 Texts through `t()`. Catalogs of languages without a speaker at hand follow `docs/translating.md`; none is machine-translated. Verify: `make i18n-check`.
- [ ] 3.5 The new screens are in the screen inventory and the accessibility statement. Verify: the accessibility gate at 360 and 1280 px.

## 4. Docs and release

- [ ] 4.1 `docs/api.md`, `docs/openapi.json`, `docs/build-a-client.md` (a worked example with `curl`; save the new refresh token before using it), and the sessions help page. Verify: `make docs` and `make docs-check`.
- [ ] 4.2 `docs/security/threat-model.md`: controls, tests, and what is not defended. Verify: `make docs-check`; every test it names exists.
- [ ] 4.3 End to end against a built server: start with `curl`, approve in a browser with a password and with single sign-on, poll, complete a task, refresh, sign out in Settings, 401. Verify: the run is written up in the pull request.
- [ ] 4.4 `changelog.d/Added/device-sign-in.md`, the `ROADMAP.md` row, and the change archived. Verify: `make check`.
