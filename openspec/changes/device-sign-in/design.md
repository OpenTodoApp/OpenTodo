# Design: device sign-in

## Context

App sign-in (`internal/httpapi/app_sign_in.go`, `internal/mcpoauth/app.go`) already has a confirmation in the browser, grants with rotating refresh tokens, reuse detection and a list to end them. What it lacks is a way for the result to reach another device than the one with the browser. RFC 8628 solves that by having the device poll.

## Decisions

### D1. Routes of its own

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/v1/device/sign-in` | none | `{device, scope}` → `{device_code, user_code, verification_uri, verification_uri_complete, expires_in, interval}` |
| POST | `/api/v1/device/token` | none | `{grant_type, device_code}` or `{grant_type: "refresh_token", refresh_token}` → a token pair |
| POST | `/api/v1/device/sign-out` | none | `{refresh_token}` → 204: the device ends its own grant |
| GET | `/device` | session, sign-in first | browser navigation, `?code=` optional; 302 to the web app's confirmation |
| POST | `/api/v1/me/device-sign-in/lookup` | session only | `{code}` → `{device, scope, expires_in}` |
| POST | `/api/v1/me/device-sign-in` | session only | `{code, allow, workspaces?}` → 204 |

`grant_type` for polling is `urn:ietf:params:oauth:grant-type:device_code`. Bodies are JSON and errors use the usual `{"error":{"code","message"}}` envelope, like app sign-in; the field names and error codes are the RFC's.

- *Rejected: more grant types on `POST /api/v1/app/token`.* Its limit of 20 exchanges a minute per address is right for an app, but one polling device makes 12, so two displays in one household would block each other and the phones.
  `docs/build-a-client.md` also reserves that route and the `app` scope for the OpenTodo app itself.
- *Rejected: form bodies and the RFC 6749 error shape.* A stock OAuth library would then work, but the API would have two error shapes outside the MCP endpoints, where a third party dictates the format. See the open questions.
- The three device routes are public in the route policy: a device has no credential before it is signed in, and afterwards the code or refresh token it sends is the credential, as on `POST /api/v1/app/token`.
- Sign-out takes the refresh token because a `read` access token is refused on every write, so it could not sign itself out.

### D2. Pending requests live in memory

A pending request holds the SHA-256 of the device code, the user code, the device's name, the scope, the expiry, the polling state and, once answered, the person and their choice. It lives at most 10 minutes, in memory like the challenges of the second factor and of passkeys (`SECURITY.md`), in a map with a fixed upper bound. On a server with several tenants each has its own.

- Polling every 5 seconds then writes nothing to the database, which matters on an SD card.
- A restart forgets pending requests. The device's next poll gets `invalid_grant` and it starts again with a new code.
- *Rejected: a table, as for app sign-in codes.* Those are written once and read once; this state changes with every poll.

The grant is created when the device collects its tokens, not when the person approves. An approval that is never collected leaves nothing behind.

### D3. Grants in tables of their own

`device_sign_in_grant` has the columns of `app_sign_in_grant` plus `scope`. `device_sign_in_refresh_used` and `device_sign_in_grant_workspaces` complete it. `rotate` already takes its table names as a parameter, so rotation and reuse detection are shared code.

- *Rejected: a `scope` column on `app_sign_in_grant`.* A server downgraded to a version without this change would refresh such a grant as an app's and turn a `read` device, or one limited to a workspace, into full access. With separate tables the older server does not know the refresh token and refuses it.

### D4. Scope `read` or `full`, optionally limited to workspaces

The device asks for `read` or `full`; nothing else is accepted, and a missing scope is `read`. The person cannot widen it and can limit it to 1 to 50 of their own workspaces, with the choice the MCP consent already has. Access tokens are ordinary tokens of that scope, so every existing rule applies to them, including the refusal of `full` on credential and administration routes.

- *Rejected: the `app` scope.* It acts as `full` and cannot be read-only.
- *Rejected: `agent`.* It depends on the owner's and the person's switches for AI assistants, which have nothing to do with a display.
- *Rejected: a long-lived API token.* It would be simpler for the device, but it never expires, and a copy of it would go unnoticed. With rotation, a copied refresh token is found out on its second use.

The cost: a device that loses power between a refresh and saving the new refresh token has to be signed in again. `docs/build-a-client.md` says to save the new token before using it.

### D5. Ending device grants with everything else

`endAppSessionsTx` finds access tokens by their `api_token_app` marker, which device tokens do not have. It therefore also deletes the tokens named by the person's device grants, then the grants. Deactivation in `internal/auth/users.go` already deletes every access token of the account, but names the app grants in a statement of its own, so the device grants need one too. Both stay in the transaction they are in today.

### D6. Codes and limits

| Value | Choice |
| --- | --- |
| Device code | 256 random bits, stored as SHA-256, used once |
| User code | 8 characters of `BCDFGHJKLMNPQRSTVWXZ`, shown as `WDJB-MJHT`: about 34 bits, no vowels and no digits, as RFC 8628 §6.1 suggests. Case, spaces and hyphens are ignored on entry |
| Lifetime | 10 minutes |
| Polling interval | 5 seconds; a poll that comes too early answers `slow_down` and adds 5 seconds |
| Starting | 10 a minute per address, at most 20 pending per address and 500 on the server |
| Polling and refreshing | 120 a minute per address |
| Wrong user codes | 10 in 15 minutes per account, 20 a minute per address |

With 500 pending requests, ten guesses hit one of them with a probability of about 1 in 5 million, and a hit only shows the guesser a confirmation for a device that would then be signed in to the guesser's own account.

### D7. The confirmation

The real risk is RFC 8628 §5.4: someone starts a sign-in and sends the link to another person, who approves it and hands over their account.

- The link never approves anything. Approval is a same-origin POST from a session, never from a token.
- The confirmation shows the user code and asks whether the device shows the same one, also when the QR code filled it in.
- It says to continue only for a device the person started signing in just now and has in front of them.
- The device's name is shown as what the device calls itself, as plain text, at most 100 bytes (`CleanDevice`).
- The access is written out: "can see your tasks" or "can see and change your tasks".

The screen uses the dialog of app sign-in and the workspace choice of the MCP consent; the page that asks for a code is the same dialog with one field. It adds no chrome, sidebar destination, scroll region or shortcut, so the interface budget is unchanged. It uses the patterns of `docs/design-patterns.md` for words on screen (a title of at most four words, no helper text to explain a layout) and Close or Done (the buttons say what they do); it adds no new pattern. Two alternatives are drawn as `Proposals/device-sign-in` before anything is built, and the maintainer chooses:

- **A: one step.** Device, access, code and workspaces on one dialog.
- **B: two steps.** First "Does the device show WDJB-MJHT?", then the access and workspaces.

### D8. The link

`verification_uri` is `publicOrigin(r)` + `/device`: `OPENTODO_BASE_URL` when it is set, else the address the device called. The answer goes only to the caller, so a forged `Host` header affects nobody else.

Without `OPENTODO_BASE_URL` a device that reaches the server by a local address shows a link the phone may not be able to open. The docs say to set it; the server cannot detect the case.

### D9. Availability

Always available, as app sign-in is, and refused on a demo instance. It does not depend on the MCP switch. Nobody gains access without a signed-in person's approval, and what they can approve is less than what they can already create in Settings.

### D10. Audit events

The events of app sign-in: `mcp_oauth.granted` on approval (`token_scope` `read` or `full`), `mcp_oauth.revoked` when the grant is ended and `mcp_oauth.refresh_reused`, each with `oauth_client_id` `opentodo-device`.

- *Rejected: event names of their own.* They would grow the catalogue for the same facts; the client id already tells devices apart.

## Data model

One additive migration with the three tables of D3. Nothing enters the op log, the sync protocol or the export. Refresh tokens are stored as SHA-256 only.

## Size

No dependency. The confirmation is a lazily loaded chunk, so the first load grows only by its host. Pending requests take at most about 200 KB of memory (500 entries).

## Risks

- **A person approves a stranger's device.** Reduced by D7, not removed; the threat model says so under "Not defended". The grant is listed in Settings and recorded in the audit log.
- **A stolen display.** It keeps its access until it is signed out in Settings, like a phone with the app. A `read` or workspace limit keeps that small.

## Open questions

These wait for an answer in #3215; the choices above are the proposal.

1. Is the direction wanted, given the decision in #1418?
2. A rotating pair (D4) or an ordinary API token?
3. Always available (D9), or behind a switch (an owner switch, or a feature switch off for new accounts)?
4. Is falling back to the address the device called right (D8), or should the route refuse without `OPENTODO_BASE_URL`?
5. Should approving a `full` device need a recently confirmed session, as creating an API token does? App sign-in does not ask for it, and this follows app sign-in.
6. JSON and the usual error envelope (D1), or the RFC's wire format so that stock OAuth libraries work?
7. May a device also name the workspaces it asks for, which the person could not widen? A client that accepts only a token of exactly one workspace needs it ([OpenTodoFamily#17](https://github.com/OpenTodoApp/OpenTodoFamily/issues/17)). D4 leaves the choice to the person.
