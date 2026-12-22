# Device sign-in: connect a display without a keyboard

## Why

A device without a browser or a keyboard (a smart display, an e-ink panel, a script on a machine reached over SSH) can only use OpenTodo with an API token that a person creates in Settings and carries over by hand. [App sign-in](../../specs/account-access/spec.md) does not help: it returns its code to `opentodo://signed-in` on the device that runs the browser. Asked for in [#3215](https://github.com/OpenTodoApp/OpenTodo/issues/3215), with a concrete add-on that needs it.

## What Changes

- **A device can ask to be signed in.** It gets a secret device code, a short user code and a link, and shows the link as a QR code with the user code beside it. The flow is modelled on the OAuth device authorization grant ([RFC 8628](https://www.rfc-editor.org/rfc/rfc8628)).
- **A person approves it on their phone.** The link opens OpenTodo, which runs its own sign-in first when there is no session, so every sign-in method works. A confirmation names the device (as the device's own claim), says plainly what the access it asks for reaches, shows the code to compare in large type, and shows the workspaces the device asks for. The person can narrow the access and the workspaces, never widen them. Approving needs a session confirmed within the last ten minutes, as creating an API token does, and is refused on a demo instance.
- **The device receives its own tokens.** A one-hour access token with the scope `read` or `full`, and a refresh token that rotates on every use. The device names the scope and, if it wants, the workspaces it asks for.
- **It is listed and can be ended.** The device appears with the signed-in apps in Settings. Signing it out there, Sign out everywhere, a password change or reset and deactivation all end it, also when it was approved but has not collected its tokens yet.
- **A code can be typed.** `/device` without a code asks for it, for a device that cannot draw a QR code.
- `GET /healthz` and `GET /api/v1/health` say `"device_sign_in": true` (`false` on a demo instance), so a device knows whether to offer it.
- The device routes send no CORS headers, like `/api/v1/app/*`: a device calls them from its own program.

Not **BREAKING**: no new environment variable, no op or sync change. Routes and response fields are added only.

## Out of scope

- Third-party OAuth with registered clients, redirect addresses and client secrets ([#1418](https://github.com/OpenTodoApp/OpenTodo/issues/1418), not planned).
- A loopback redirect for apps on a computer with a browser, as suggested in a comment on #1418.
- The `agent` and `admin` scopes, and access to the MCP endpoint's write tools.
- Passing the encryption key to a device. On an end-to-end encrypted account a device reads what any API token reads: ciphertext.
- Finding the server: the device already knows its address, for example from "Connect an app" (`companion-setup`).
- Shared "whole home" screens for OpenTodoFamily: a second change, as agreed on [OpenTodoFamily#17](https://github.com/OpenTodoApp/OpenTodoFamily/issues/17).

## Roadmap

No `ROADMAP.md` item covers it. A row is added with the implementation; the direction was agreed in #3215.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `account-access`: device sign-in; devices in the list of signed-in apps. The modified requirement also says "a password change or reset" where it said "a password change": a reset already ends app grants (`internal/auth/users.go`, `docs/api.md`), so this only catches the spec up.
- `http-api`: `/api/v1/device/*` joins the paths that never get CORS headers.

## Impact

- Server: `internal/mcpoauth` (device grants), `internal/httpapi` (routes, limits, pending requests, the CORS path list), `internal/auth` (ending device grants with the other sessions, the ending counter), `internal/audit` (two fields), one additive migration.
- Web: a lazily loaded confirmation and code page, the sign-in return, the service worker's route list, the rows in Settings → Account.
- Docs: `docs/api.md`, `docs/build-a-client.md`, `docs/security/threat-model.md`, `SECURITY.md`, the self-hosting page for `OPENTODO_BASE_URL`, the sessions help page, `docs/openapi.json` and the recorded v1 surface.
- Other open changes: `credential-lifecycle` rewrites what a password change and a reset end; whichever lands second says that devices are signed-in apps there too. The per-address limits rest on the client address, which `client-ip-trust` hardens.
- No new dependency. The device draws the QR code, so the server and the web app need no encoder for this.
