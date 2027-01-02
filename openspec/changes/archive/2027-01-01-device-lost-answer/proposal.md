# Proposal

## Why

A device refreshes about once an hour, so a display on weak Wi-Fi or a watch sooner or later loses an answer with its new tokens. Today that ends its sign-in (OpenTodoApp/OpenTodo#4254):

1. **A lost answer to a refresh.** The server has rotated the refresh token, the device never received the new one and sends the old one again. The server reads that as a theft and revokes the grant. The device is signed out and the person signs it in again.
2. **A lost answer to the first poll.** The server has created the grant and forgotten the device code. The device polls again, gets `invalid_grant` and starts over. The grant it never received stays in the person's list of devices, and nobody holds its tokens.

Both were reproduced on `main`, 40 of 40 times each, with a connection that closes 1, 3 or 20 ms after the request.

## What Changes

- An answer with tokens counts as **received** when its access token is first used, when its refresh token is exchanged, or five minutes (`LostAnswerTTL`) after the exchange or collection it belongs to.
- Until then, the old refresh token, or the device code while the server still holds it, gets a **new pair for the same grant**. The pair from the lost answer stops working, and its refresh token counts as reused if it comes back.
- From then on everything is as strict as today: an old refresh token ends the sign-in.
- Of two polls at the same moment still only one gets tokens. The other gets `slow_down` instead of `invalid_grant`.
- A request whose device hung up is finished or changes nothing. It never replaces the answer to the request the device sent instead.
- The refresh-token table of device grants gets one column (`successor`), which names the refresh token given in exchange for a used one. Rows from before it have none and are answered as today.

Not **BREAKING**: no new route, setting, environment variable or dependency, and the response shapes are unchanged. A device that handled the old `invalid_grant` by signing in again keeps working. App sign-in and MCP OAuth keep their rotation, and `internal/auth` and `internal/audit` are unchanged.

## Out of scope

- App sign-in and MCP OAuth clients. Their refresh tokens stay strictly single use.
- What Recent activity shows for a replaced answer.
- A device that loses an answer and never comes back: for up to five minutes a copy of its old refresh token works unnoticed (design, "The weaker case").
- Changing the lifetime of access or refresh tokens.

## Roadmap

No `ROADMAP.md` item covers it. It changes a decision of the archived change `device-sign-in` (D4, strict reuse detection).

## Capabilities

### Modified Capabilities

- `account-access`: the requirement "Device sign-in" says when an answer counts as received, what a lost answer gets, and when `slow_down` is answered. The scenarios "Tokens are handed out once", "Two polls at the same time" and "Reused refresh token" change; new ones cover a lost answer to a refresh and to the first poll, the end after five minutes, a copied token and a device signed out meanwhile.

## Impact

- `internal/mcpoauth` (device grants: answering again, the successor), `internal/httpapi` (`device_sign_in.go`, `device_pending.go`), `internal/store/columns.go` (one column).
- `docs/api.md`, `docs/build-a-client.md`, `SECURITY.md`, `docs/security/threat-model.md`, one changelog fragment.
- No new environment variable, no dependency, no route, no op.
