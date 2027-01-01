# Design: device sign-in

## Context

App sign-in (`internal/httpapi/app_sign_in.go`, `internal/mcpoauth/app.go`) already has a confirmation in the browser, grants with rotating refresh tokens, reuse detection and a list to end them. What it lacks is a way for the result to reach another device than the one with the browser. RFC 8628 solves that by having the device poll.

The difference that matters for security: app sign-in returns its code to `opentodo://` on the device with the browser and binds it with PKCE, so a link sent to someone else delivers nothing to the sender. A device flow has no such binding. D7 and D9 follow from that.

## Decisions

### D1. Routes of its own

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/v1/device/sign-in` | none | `{device, scope, workspaces?}` → `{device_code, user_code, verification_uri, verification_uri_complete, expires_in, interval}` |
| POST | `/api/v1/device/token` | none | `{grant_type, device_code}` or `{grant_type: "refresh_token", refresh_token}` → a token pair with `scope` and `workspaces` (`null` for every workspace) |
| POST | `/api/v1/device/sign-out` | none | `{refresh_token}` → 204, also for an unknown token: the device ends its own grant |
| GET | `/device` | session, sign-in first | browser navigation, `?code=` optional; 302 to the web app's confirmation |
| POST | `/api/v1/me/device-sign-in/lookup` | session only | `{code}` → `{device, scope, workspaces?, expires_in}`, `workspaces` being the requested ones that are the person's, with their names |
| POST | `/api/v1/me/device-sign-in` | session only, confirmed recently | `{code, scope?, workspaces?}` → 204: approve, `scope` and `workspaces` narrowing the request |
| POST | `/api/v1/me/device-sign-in/cancel` | session only | `{code}` → 204: cancel |

`grant_type` for polling is `urn:ietf:params:oauth:grant-type:device_code`. Bodies are JSON and errors use the usual `{"error":{"code","message"}}` envelope, like app sign-in; the field names and error codes are the RFC's.

- *Rejected: more grant types on `POST /api/v1/app/token`.* Its limit of 20 exchanges a minute per address is right for an app, but one polling device makes 12, so two displays in one household would block each other and the phones.
  `docs/build-a-client.md` also reserves that route and the `app` scope for the OpenTodo app itself.
- *Rejected: form bodies and the RFC 6749 error shape.* A stock OAuth library would then work, but the API would have two error shapes outside the MCP endpoints, where a third party dictates the format. The maintainer agreed to JSON and the usual envelope.
- *Rejected: one route for approve and cancel.* A route's policy says whether it needs a recently confirmed session (D7). Cancelling must not ask for a password, so it has a route of its own.
- The three device routes are public in the route policy: a device has no credential before it is signed in, and afterwards the code or refresh token it sends is the credential, as on `POST /api/v1/app/token`. The scenario of "Authentication required by default" names only three public routes and is already out of date for `app/token`; this change does not rewrite it.
- The device routes send no CORS headers and join `/api/v1/app/*` in the paths the `OPENTODO_CORS_ORIGINS` rule leaves out (delta in `http-api`). A device calls them from a program of its own, as the add-on of #3215 does. A page of another origin cannot use them, and should not: it would hold a refresh token in a browser.
- Sign-out takes the refresh token because a `read` access token is refused on every write, so it could not sign itself out.
  It answers 204 for every token, as RFC 7009 §2.2 does for a revocation, so nobody learns from it whether a token exists. A token that was already exchanged ends its grant too: a device that lost the answer to a refresh holds no other one, and the token route would end the grant for it as well. Such a sign-out is recorded as `mcp_oauth.refresh_reused`, because the server cannot tell this device from someone with a copied token.

How this differs from RFC 8628, on purpose:

- No `client_id`. Any program may ask; the name it sends is all the person sees, and D7 treats it as a claim.
- JSON bodies and OpenTodo's error envelope (above).
- TLS is not required (§3.1 requires it). A server on plain HTTP in a home network sends the device code and the tokens in clear, like API tokens and session cookies there today. `SECURITY.md` and the threat model say so.
- Refreshing is on the same route, and refresh tokens rotate.
- `slow_down` adds 5 seconds each time, up to 60.

### D2. Pending requests live in memory

A pending request holds the SHA-256 of the device code, the user code, the device's name, the scope, the requested workspaces, the expiry, the polling state and, once answered, the person, their choice and their ending counter (D5). It lives in memory like the challenges of the second factor and of passkeys (`SECURITY.md`), in a map with a fixed upper bound. On a server with several tenants each has its own. Every deployment runs one server process, so a poll always finds the map that holds its request.

The poll that finds an approval takes the entry out of the map in the same locked step, before it creates the grant. A second poll at the same moment finds nothing and is answered `invalid_grant`, so one approval never becomes two grants. If creating the grant fails, the device starts again.

An entry is removed when the device collects its tokens, when its `access_denied` or `expired_token` was answered once, and at the latest two minutes after its lifetime. The two minutes let a device that polls slowly still collect an approval given in the last seconds, or learn that it expired. After removal, and after a restart, the answer is `invalid_grant`; a device treats `access_denied`, `expired_token` and `invalid_grant` alike and starts again. Every entry counts toward the bounds of D6 until it is removed.

- The request itself is never written to the database. Polling writes only what every limited route writes: the address's rate-limit window, which the limits job flushes at most once a second (`internal/ratelimit`).
- A restart forgets pending requests, and nothing is lost: the device starts again with a new code.
- *Rejected: a table, as for app sign-in codes.* Those are written once and read once; this state changes with every poll, so it would add a write per poll on top of the limiter's, for state that is worthless after twelve minutes.

The grant is created when the device collects its tokens, not when the person approves. An approval that is never collected leaves nothing behind.

### D3. Grants in tables of their own

`device_sign_in_grant` has the columns of `app_sign_in_grant` plus `scope`. `device_sign_in_refresh_used` and `device_sign_in_grant_workspaces` complete it, and `device_sign_in_ended` holds the ending counter of D5. `rotate` already takes its table names as a parameter, so rotation and reuse detection are shared code.

- *Rejected: a `scope` column on `app_sign_in_grant`.* A server downgraded to a version without this change would refresh such a grant as an app's and turn a `read` device, or one limited to a workspace, into full access. With separate tables the older server does not know the refresh token and refuses it.

### D4. Scope `read` or `full`, workspaces the device asks for

The device asks for `read` or `full`; nothing else is accepted (never `admin`), and a missing scope is `read`. It may also name the workspaces it asks for, 1 to 50 workspace ids, as it names the scope; with none named it asks for every workspace. More than 50, an empty list or a malformed id is `invalid_request`. The person can narrow both and widen neither: `full` to `read`, and the workspaces to some of the requested ones. When the device names none, the person can limit it to 1 to 50 of their own workspaces, with the choice the MCP consent already has. The maintainer asked for this in #3215 and [OpenTodoFamily#17](https://github.com/OpenTodoApp/OpenTodoFamily/issues/17) needs it: a client that accepts only a token of exactly one workspace can ask for exactly that. Access tokens are ordinary tokens of that scope, so every existing rule applies to them, including the refusal of `full` on credential and administration routes. They are named "Device · Kitchen", which is what `GET /api/v1/me` and the audit log show.

The requested ids are a claim of the device. The start route checks them for form only (1 to 50 ids, each well-formed) and never against the database, because the device does not know whose account it will reach and the route has no session. Whether the ids are the person's is decided at the person's answer.

- The lookup names only the requested workspaces that are the person's own, so a device cannot use the confirmation to find out which ids exist. The confirmation shows them all selected; the person can clear some and cannot add any.
- When none of the requested workspaces is the person's, the confirmation says that the device asks for a workspace the person is not in, offers only Cancel and names no workspace. Approving then is refused (`invalid_input`) and the device stays pending.
- An approval that names a workspace outside the request, or outside the person's own, is refused with `invalid_input` and the device stays pending. An approval that names none grants every requested workspace that is the person's own.
- An approval may name the scope `read` for a request of `full`; without one it grants the requested scope. `full` for a request of `read`, or any other scope, is refused with `invalid_input` and the device stays pending.
- The token response carries `scope` and `workspaces` (`null` for every workspace), so a client sees at once whether it got what it asked for, and can refuse a partial grant itself.

The limits live in one place, the pending request, and the grant keeps the narrowed result.

`full` is what `docs/api.md` says it is: everything the account can do except the credential routes. It stays available because a display that marks a task done needs to write and there is no narrower scope that can. The confirmation says so in plain words (D7), and a workspace limit is the way to make it smaller.

- *Rejected: the `app` scope.* It acts as `full` and cannot be read-only.
- *Rejected: `agent`.* It depends on the owner's and the person's switches for AI assistants, which have nothing to do with a display.
- *Rejected: a long-lived API token.* It would be simpler for the device, but it never expires, and a copy of it would go unnoticed. With rotation, a copied refresh token is found out on its second use.

The refresh token stops working 180 days after its last use (`RefreshTTL`), as an app's does.

The cost of rotation: reuse detection is strict, as for the app. A device that does not receive the answer to a refresh, because the power or the network failed, and tries again with the old token ends its own grant and has to be signed in again. A display refreshes 24 times a day, so on weak Wi-Fi this will happen. `docs/build-a-client.md` says to save the new token before using it, to refresh only when the access token is about to expire, and what a lost answer costs. The maintainer agreed to keep reuse detection strict, as for the app; a grace period for a just-exchanged token is not part of this change.

The token list leaves device tokens out by their grant (`NOT EXISTS` on `device_sign_in_grant.token_id`), since they do not have the `api_token_app` marker. A server downgraded below this change lists such a token as an ordinary one for at most an hour and cannot refresh it.

The list of apps (`your-apps`) ties an entry to the id of the token that added it. A device's access token is replaced every hour, so its entry is tied to the grant instead: `PUT` and `DELETE /api/v1/apps/self` use the grant's id for a device's token, and ending the grant drops the entry. Otherwise a device whose address changes would leave the old entry behind and could not remove it. OpenTodoFamily adds itself to that list.

### D5. Ending device grants with everything else

`endAppSessionsTx` finds access tokens by their `api_token_app` marker, which device tokens do not have. It therefore also deletes the tokens named by the person's device grants, then the grants. Deactivation in `internal/auth/users.go` already deletes every access token of the account, but names the app grants in a statement of its own, so the device grants need one too. Both stay in the transaction they are in today.

Requirements elsewhere say "API tokens are kept" on a password change or reset, and the open change `credential-lifecycle` rewrites them to "end the signed-in apps". The spec therefore says once that a signed-in device is a signed-in app and that its access tokens are not the API tokens those sentences mean.

**An approval that is not collected yet.** It exists only in memory (D2), where a transaction in `internal/auth` cannot reach it. Without more, a person who sees they approved the wrong device and chooses Sign out everywhere would stop nothing: the next poll would create a fresh grant after the clean-up. Two rules close that, both in the database, where the endings already are:

1. *An ending counter per account.* The same transactions (sign out everywhere, password change, password reset, deactivation) add one to `device_sign_in_ended.n` for the account. Approving reads the counter and keeps it with the approval; it reads it in the statement that checks its own session is still there, so an approval cannot slip in behind an ending that removed that session. Collection creates the grant with one statement, `INSERT … SELECT … WHERE` the account is not deactivated and the counter still has that value; no row means `access_denied`. SQLite runs one writer at a time, so the insert comes either before the ending, which then deletes the grant, or after it, and is refused. A counter, not a time, so a clock that steps back cannot open a gap. Reactivating an account does not bring an approval back, because deactivation counted.
2. *The access token is attached to a grant that still exists.* Collection and refresh mint the token and then attach it with the `swapAccess` step app sign-in uses, which drops the token when the grant is gone. An ending that lands between the insert and the attach, or between a rotation and the attach, therefore leaves the device with a refresh token nobody knows and an access token that was deleted.

- *Rejected: a hook that clears the map when sessions end.* It would cross from `internal/auth` into `internal/httpapi`, run after the commit, and still leave the poll that is already past the map lookup.
- *Rejected: comparing times.* The same idea as the counter, but it depends on the clock.
- Not covered, on purpose: revoking only the browser session that approved. That ends one session, not the account's access, and does not end app grants either.

### D6. Codes and limits

Settled by the maintainer's answer on #3215: the pair of D4 and no setting (D9). The values below are the proposal's and have not been questioned.

| Value | Choice |
| --- | --- |
| Device code | 256 random bits, stored as SHA-256, used once |
| User code | 8 letters of `BCDFGHJKLMNPQRSTVWXZ`, shown as `WDJB-MJHT`: about 34 bits, no vowels and no digits, as RFC 8628 §6.1 suggests. Case, spaces and hyphens are ignored on entry |
| Lifetime | 10 minutes to approve or cancel; an approval can be collected for two minutes more (D2) |
| Polling interval | 5 seconds; a poll that comes too early answers `slow_down` and adds 5 seconds, up to 60 |
| Starting | 10 a minute per address, at most 20 pending per address and 500 on the server |
| Polling and refreshing | 120 a minute per address |
| Signing out | 10 a minute per address, in a window of its own, so displays that poll from the same address cannot keep one from signing out |
| Wrong user codes | 10 in 15 minutes per account, 20 a minute per address, over looking up, approving and cancelling together |

"Per address" is what the rate limiters count: the client address of `clientIP`, an IPv6 address by its /64. Everything behind one address shares the limits: a server that polls for ten people (OpenTodoFamily is one) uses the 120 polls a minute for all of them, so such a client refreshes only when an access token is about to expire. `docs/build-a-client.md` says so.

When a bound is reached, starting answers 429 `rate_limited`. A new sign-in never pushes out a pending one: that would let anyone cancel other people's sign-ins. The price is that the server-wide bound can be held full, see Risks.

A wrong code is one that names no pending sign-in: unknown, expired or already answered. With 500 pending requests, ten guesses hit one of them with a probability of about 1 in 5 million, and a hit only shows the guesser a confirmation for a device that would then be signed in to the guesser's own account.

### D7. The confirmation

The real risk is RFC 8628 §5.4: someone starts a sign-in and sends the link to another person, who approves it and hands over their account.

- The link never approves anything. Approval is a same-origin POST from a session, never from a token.
- Approving needs a session confirmed within the last ten minutes (`Recent()`), whatever the scope. Creating an API token in Settings needs the same (`Sensitive()`), and this must not be the easier way to a credential. A person who was just sent to sign in is recent already; anyone else is asked for the password, a code or the provider by the dialog the web app already shows on `reauth_required`, and the approval is repeated once. A link that arrives out of nowhere then asks for a password before it can do harm. App sign-in does not ask, and can afford to: its code cannot reach the sender of a link (Context).
- Cancelling and looking up need no confirmation.
- The user code is the most prominent element of the confirmation: large, above the device's name. The confirmation asks whether the device shows the same one, also when the QR code filled it in. That is where skipping the comparison is most tempting, and a link sent by someone else arrives filled in the same way.
- The confirmation shows the workspaces the device asked for that are the person's own, by name and all selected, and lets the person narrow them (D4). For a request of `full` it lets the person choose `read` instead. When none is the person's it says so and offers only Cancel.
- All seven routes of D1 are refused on a demo instance, the three public ones included, and are in the deny list of `internal/httpapi/demo.go`. The list runs before routing, so a demo keeps no pending sign-in.
- It says to continue only for a device the person started signing in just now and has in front of them.
- The device's name is shown as plain text, as what the device calls itself, with a note that the device chose it ("named by the device"), so a name like "OpenTodo support" does not pass for the server's own words. It comes from a caller nobody knows, so it is cleaned more strictly than an app's name: `CleanDevice` (trimmed, at most 100 bytes) and, for this flow, without the Unicode categories Cc and Cf, which hold the direction overrides and the invisible characters. `CleanDevice` itself and app sign-in stay as they are. It is cleaned when the sign-in starts, so the confirmation, the sessions list and the audit log only ever see the cleaned name. An empty name is shown as "Unnamed device".
- The access is written out as what it is: `read` "can see everything in your account", `full` "can see and change everything in your account, except your sign-in settings". With a workspace limit the sentence names the workspaces instead of the account.
- On an end-to-end encrypted account it says that the device cannot read the content, so nobody approves a display that will then show nothing useful.
- A session that must set up a second factor first is refused like everywhere else (`mfa_enrolment_required`).

The screen uses the dialog of app sign-in and the workspace choice of the MCP consent; the page that asks for a code is the same dialog with one field. It adds no chrome, sidebar destination, scroll region or shortcut, so the interface budget is unchanged. It uses the patterns of `docs/design-patterns.md` for words on screen (a title of at most four words, no helper text to explain a layout) and Close or Done (the buttons say what they do); it adds no new pattern. Two alternatives are drawn as `Proposals/device-sign-in` before anything is built. The maintainer leans to A; the stories show both:

- **A: one step.** The code large at the top, the device's name, the access sentence, the workspaces, Approve and Cancel on one dialog.
- **B: two steps.** First "Does the device show this code?" with the code large, then the name, the access and the workspaces.

The stories are `A: One step`, `B: First the code` and `B: Then the access`. `Both: A workspace the person is not in` and `Both: The page that asks for a code` look the same in either.

**Returning after sign-in.** `GET /device` without a session goes through `signInFirst`, which sends the browser to `/?oauth=` with the address to return to; the web app follows it after sign-in when it is one of two addresses of this server (`web/src/app/oauthReturn.ts`). `/device` becomes the third. The web app holds that address in memory only. From reading the code, a sign-in that leaves the page for a provider and comes back through `internal/httpapi/oidc.go` arrives without it; I have not run this against a provider. So for `/device` the web app also keeps the address in the tab's session storage: only a same-origin `/device` address, for at most ten minutes, removed when it is followed. The other two addresses keep today's behaviour. If it is lost anyway, the person lands in OpenTodo and scans again or types the code at `/device`.

### D8. The link

`verification_uri` is `publicOrigin(r)` + `/device`: `OPENTODO_BASE_URL` when it is set, else the address the device called. The answer goes only to the caller, so a forged `Host` header affects nobody else.

Without `OPENTODO_BASE_URL` a device that reaches the server by a local address shows a link the phone may not be able to open. The docs say to set it; the server cannot detect the case. The maintainer agreed to this fallback on #3215.

### D9. Availability

Always available, as app sign-in is, and refused on a demo instance, where `/healthz` says `"device_sign_in": false` so a device does not offer it. It does not depend on the MCP switch. Nobody gains access without the approval of a person who has just confirmed who they are, and what they can approve is no more than what they can create in Settings under the same condition.

`CONTRIBUTING.md` wants a feature that a plain to-do list does not need behind a feature switch. The maintainer decided on #3215 that device sign-in is always on, like app sign-in, with no setting: it is part of signing in, adds nothing to a core screen, its confirmation opens only from a device's link, and the sessions list shows a device only once one exists.

### D10. Audit events

The events of app sign-in: `mcp_oauth.granted` on approval (`token_scope` `read` or `full`), `mcp_oauth.revoked` when one grant is ended in Settings or by the device, and `mcp_oauth.refresh_reused`, each with `oauth_client_id` `opentodo-device`. For devices they carry two more fields, `device_name` (the cleaned name) and, on approval, `workspace_count` (how many, 0 for all; the audit log allows no field named like one of a synced entity, so not `device`): after a wrong approval these are what an owner wants to know.

As for the app, the approval is what is recorded, also when the device never collects. Sign out everywhere, a password change or reset and deactivation end devices inside their own event, as they end apps; they record no event per device.

- *Rejected: event names of their own.* They would grow the catalogue for the same facts; the client id already tells devices apart.

## Data model

One additive migration with the four tables of D3. Nothing enters the op log, the sync protocol or the export. Refresh tokens are stored as SHA-256 only. The grant tables go with their account when it is deleted.

## Size

No dependency. The confirmation is a lazily loaded chunk, so the first load grows only by its host. Pending requests take at most about 200 KB of memory (500 entries).

## Risks

- **A person approves a stranger's device.** Reduced by D7, not removed; the threat model says so under "Not defended". The approval is recorded with the device's name, the device is listed in Settings, and Sign out everywhere stops it even before it has collected (D5).
- **A stolen display.** It keeps its access until it is signed out in Settings, like a phone with the app. A `read` or workspace limit keeps that small.
- **Tokens in clear text without TLS.** On a server on plain HTTP, whoever can read the traffic can copy the device code or the tokens and take over the device's access. API tokens and session cookies have the same exposure there today. `SECURITY.md` and the threat model say so, the latter under "Not defended".
- **The feature can be blocked.** About 25 addresses, or 25 IPv6 /64 networks, can hold 500 sign-ins pending and keep everyone else from starting one. Nothing else is affected. On a server reached directly from a private network, a client can write its own `X-Forwarded-For` under the default trusted proxies, so one machine there is enough; that holds for every per-address limit today and is what the open change `client-ip-trust` is about. `SECURITY.md` names the bound, and the threat model lists it under "Not defended".
- **A display is signed out by a lost answer** (D4).

## Settled by the maintainer

On [#3215](https://github.com/OpenTodoApp/OpenTodo/issues/3215), 2026-12-21: the direction is narrow enough (no client registration, no redirects, no secrets); the tokens are app sign-in's pair, scope `read` or `full`, never `admin` (D4); the feature is always on, with no setting (D9); the link uses `OPENTODO_BASE_URL` and else the address the device called (D8). New requirements: the device names the workspaces it asks for and the person can only narrow them (D4); the confirmation says the name comes from the device and shows the code large, and approval is refused on a demo instance (D7).

In the review of the draft spec, same day: approving needs a recently confirmed session for every scope (D7); JSON and the usual error envelope (D1); the device names the workspaces it asks for, and the person can narrow the scope and the workspaces (D4); refresh-token reuse detection stays strict, and `docs/build-a-client.md` says what a lost answer costs and to save the new token before using it (D4).

On the reworked draft, 2026-12-28: the design is accepted once the spec itself says that the person compares the code, also when the QR code filled it in (D7); how the name is cleaned and shown (D7); that sign-out is rate limited and answers an unknown token like a valid one (D1, D6); that every route is in the demo deny list (D7); that exactly one of several concurrent polls gets tokens (D2); and what `SECURITY.md` and the threat model record (D1, Risks).

Not part of this change: shared "whole home" screens for OpenTodoFamily, a second change ([OpenTodoFamily#17](https://github.com/OpenTodoApp/OpenTodoFamily/issues/17)).