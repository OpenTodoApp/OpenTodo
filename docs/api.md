---
title: HTTP API
summary: Authentication, every route, entity fields, error codes and examples for scripts and integrations.
audience: developer
section: Integrations
specs: [http-api, api-description]
screens: []
order: 10
---
# HTTP API

Base path: `/api/v1`. All requests and responses are JSON. Within 1.x the API only grows: routes, fields and error codes are added, never removed or changed ([stability and compatibility](stability.md)); ignore fields you do not know. How the routes are protected, and how that is tested, is in [How we verify security](security/how-we-verify.md). Errors look like:

```json
{ "error": { "code": "invalid_input", "message": "task.priority must be an integer from 1 (highest) to 4 (lowest)" } }
```

A path under `/api/` that exists, asked with a method it doesn't serve, answers 405 `method_not_allowed` with an `Allow` header listing the methods it does, for example `GET is not allowed on /api/v1/settings/assistant/test; use POST`. A path no route serves answers 404 `not_found` with `unknown API route: <method> <path>`; the query string is never repeated. A switched-off feature's routes are absent, so they answer 404, not 405.

## OpenAPI description

The whole API is also described as **OpenAPI 3.1**, generated from the server's code so it can't drift from it:

- **On your server:** `GET /api/v1/openapi.json` (no sign-in; it describes routes, not your data; its `info.version` is the server's version when you send a token or session, `1` otherwise).
- **In each release:** `openapi.json` is attached to the [GitHub release](https://github.com/OpenTodoApp/OpenTodo/releases), and the latest is in the repository as [`docs/openapi.json`](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/openapi.json).

It lists every `/api/v1` route with its parameters, request and response bodies, the [authentication](#authentication) it accepts, and the error envelope shown above. The synced entities (`Task`, `Project`, `Label`, `Note`, …) are shared schemas whose field descriptions come from the op schema. Each operation links to the section of this page that explains it, and `x-opentodo-policy` names its [route policy](#endpoints). Every request and response body has an example: for tasks, projects, sections, labels, notes, comments and sync what a test server answered, elsewhere one built from the schema.

Use it to:

```sh
# Browse it: any OpenAPI viewer reads it, for example Swagger Editor, Scalar, Redoc or Stoplight
curl -s https://todo.example.com/api/v1/openapi.json -o openapi.json

# Generate a client
npx openapi-typescript openapi.json -o opentodo.d.ts                        # TypeScript types
openapi-generator-cli generate -i openapi.json -g python -o opentodo-client # Python, Kotlin, Swift, …
oapi-codegen -generate types,client -package opentodo openapi.json > opentodo.go

# Try it: import openapi.json into Postman, Insomnia, Bruno or Hoppscotch
```

The server allows any site to read the description (`Access-Control-Allow-Origin: *`), so a browser-based viewer can load it straight from your server; the API itself still needs a token, and other sites only if the owner [allows them](#calling-the-api-from-another-site).

What it does not cover: the op payloads of [`/api/v1/sync`](sync.md) beyond their envelope, [CalDAV](caldav.md), [MCP](mcp.md) and [webhook payloads](webhooks.md). A response field marked `required` is in every answer of this server's version; a client may still meet an older 1.x server that does not send fields added since. A map is an object with `additionalProperties`. A few fields the generator can't type are left open (`{}`); this page has their shapes. Within 1.x the description only grows, like the API ([stability](stability.md)).

## Authentication

Two options:

- **Session cookie** (the web app). Obtained from `auth/register` or `auth/login`. State-changing requests must come from the app's own origin.
- **Bearer token** (scripts, CLI, AI assistants). Create one in **Settings → Integrations → API tokens** (**New token**, then a name and the access) or via `POST /tokens`, then send `Authorization: Bearer ot_…`.

A token has a **scope**: `full` (the default), `read`, `agent` or `admin`; the OpenTodo app's tokens have the `app` scope, which acts as `full` (see [App sign-in](#app-sign-in)). A `read` token reads everything its account can read, except the lists of the account's API tokens and connected apps, and is refused with 403 `insufficient_scope` on every request that can change something: writes and `/api/v1/sync` whatever the method. A read token cannot create another token. The read-only POSTs for Quick Add parsing and [task queries](#task-queries) accept read tokens. Tokens created before scopes existed are `full`. Give read tokens to anything that only needs to look, such as an AI assistant connected to the [MCP endpoint](mcp.md).

An `agent` token is for an AI assistant that may make changes. It is the only scope that may call the MCP write tools, and only while the owner's `writes_enabled` and the user's `allow_writes` are both on ([mcp.md](mcp.md#letting-an-assistant-make-changes)). On the REST API it may write only on the [agent content routes](#agent-tokens) (create and edit tasks, projects, sections, labels, comments, reminders and time entries, and log habits) under the same switches and limits; every other write is refused like a `read` token's, including `/api/v1/sync`, `/api/v1/tokens`, every settings route and `/api/v1/me/agent-access` (even `GET`). It is stored as a `read` scope plus a marker, so a server downgraded to a version without `agent` treats it as read-only.

### Token scopes

A `full` token can do everything its account can **except** the *credential* routes (marked **credential** in the tables below): turning the second factor on or off, recovery codes, passkeys, creating API tokens and app passwords, unlinking a single sign-on identity, the own password, invitations, user administration (roles, deactivation, deletion, reset links, ownership transfer, second-factor resets), the two-factor policy, single sign-on settings, the encryption key record, and the server settings that hold secrets (outgoing email, backups, the assistant's provider key). There a `full` token gets 403 `insufficient_scope`; a session (recently confirmed where the route is also *fresh*) or an **`admin`** token is accepted. Reading those settings and lists, revoking tokens and app passwords, and forgetting remembered browsers stay open to `full` tokens. An `admin` token can do everything a `full` token can plus the credential routes, and is never challenged for freshness. It can only be created from a signed-in session that confirmed the password or a code in the last ten minutes (Settings → Integrations → API tokens → **New token**, access **Admin**, or `POST /api/v1/tokens` with `{"scope":"admin"}` from that session); a token, even an `admin` one, cannot create an `admin` token (403 `session_required`). Like `agent`, it is stored as a `read` scope plus a marker, so a downgraded server treats it as read-only. Tokens created before this rule keep their scope: a `full` script that changed credentials or administered users needs an `admin` token now.

`GET /api/v1/me` tells a client which credential it is using: see [Credential introspection](#credential-introspection).

```bash
export OT=https://todo.example.com
export TOKEN=ot_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

If you would rather not hand-write requests, the [`ot` command-line client](cli.md) wraps this API and prints the same entity shapes with `--json`.

### How a non-browser client signs in

Bearer tokens are minted by a signed-in user, so a client that only has an email and a password goes through a short session, which is what `ot login` does:

1. `POST /api/v1/auth/login` with `{email, password}` → the `opentodo_session` cookie.
2. `POST /api/v1/tokens` with that cookie and `{"name":"cli@<hostname>"}` → `{token, secret}`. Send **no `Origin` header** and `Content-Type: application/json`: cookie-authenticated writes are refused when `Origin` is present and does not match the server. Without `Origin`, a cookie write is accepted only when its `Sec-Fetch-Site` is `same-origin` or, when it has no `Sec-Fetch-Site` either, when it declares a JSON body; a form, multipart or bodiless cookie write naming neither is refused with 403 `bad_origin`.
3. `POST /api/v1/auth/logout` with the cookie, then keep only the `secret` and use it as a bearer token. Bearer requests are not subject to the Origin check.

Login is rate limited (10 attempts per minute per address); a token created in Settings and passed to `ot auth set-token` skips the session entirely.

If the account has two-factor authentication, step 1 answers `{"mfaRequired":true,"challenge":"…"}` without a cookie. Post the challenge and a code to `POST /api/v1/auth/mfa` to get the cookie, then continue with step 2 (see [Two-factor authentication](#two-factor-authentication)). The fresh session can create the token without re-authenticating. Bearer tokens are never asked for a code.

### App sign-in

The OpenTodo app signs in through the system's authentication sheet (`ASWebAuthenticationSession` on iOS, a Custom Tab on Android) with an authorization code and PKCE ([RFC 7636](https://www.rfc-editor.org/rfc/rfc7636), S256 only). The sheet shares the browser's cookies and passkeys, so every sign-in method of the web app works, and a browser that is already signed in only confirms. It does not depend on the owner's AI assistants (MCP) switch. A server that has it says so in `GET /api/v1/health` with `"app_sign_in": true`.

1. The app makes a random verifier (43 to 128 characters of `A–Z a–z 0–9 - . _ ~`), its challenge `base64url(SHA-256(verifier))` and a random `state`, and opens `/app/sign-in?code_challenge=…&code_challenge_method=S256&state=…&device=iPhone`.
2. Without a session, the server's sign-in page runs first and returns to the confirmation. The confirmation asks "Sign in to the OpenTodo app on iPhone?".
3. Confirm sends the sheet to `opentodo://signed-in?code=…&state=…`; Cancel to `opentodo://signed-in?error=access_denied&state=…`. The code is single-use, expires after 60 seconds and is bound to the challenge and the state.
4. The app posts the code, the verifier and the state to `POST /api/v1/app/token` and gets an access token (one hour) and a refresh token. Before the access token expires, or on a 401, it posts the refresh token for a new pair.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/app/sign-in` | cookie | `?code_challenge, code_challenge_method=S256, state, device?`: browser navigation; 302 to the confirmation, or to sign-in first when there is no session; 400 `invalid_request` without an S256 challenge or a `state` (at most 512 bytes); a token gets 403 `session_required`; demo instances → 403 `demo_restricted` |
| POST | `/api/v1/me/app-sign-in` | cookie | `{query, allow}` (the confirmation's answer; `query` is the sign-in request) → `{redirect}`: `opentodo://signed-in` with `code` and `state` on allow, with `error=access_denied` and `state` otherwise; recorded as `mcp_oauth.granted` with `oauth_client_id` `opentodo-app` |
| POST | `/api/v1/app/token` | none | `{grant_type: "authorization_code", code, code_verifier, state}` or `{grant_type: "refresh_token", refresh_token}` → `{access_token, token_type: "Bearer", expires_in: 3600, refresh_token, scope: "app"}` with `Cache-Control: no-store`; the errors below |
| POST | `/api/v1/app/sign-out` | `app` token | → 204: ends the grant of the app token sent (signing out in the app); any other credential → 400 `invalid_request` |
| GET | `/api/v1/me/apps` | yes | `{apps:[{id, kind, device, createdAt, lastUsedAt}]}`: the signed-in apps and [devices](#device-sign-in), most recently used first, shown with the sessions in Settings → Account; `kind` is `app` or `device`, and a device also has `scope` (`read` or `full`) and `workspaces` (`null` for every workspace) |
| DELETE | `/api/v1/me/apps/{id}` | yes | 204: signs that app or device out; its next request gets 401; another person's or an unknown id → 404 `not_found`; recorded as `mcp_oauth.revoked` |

Errors of `POST /api/v1/app/token`, in the usual `{error:{code,message}}` envelope:

| Status and code | When |
| --- | --- |
| 400 `invalid_grant` | the code is unknown, used, expired, or does not match the verifier or the state; or the refresh token is unknown, revoked or reused. A code is used up by the first attempt, right or wrong |
| 400 `invalid_request` | the body is not a JSON object of these fields, `grant_type` is missing or another, or `code` or `refresh_token` is missing |
| 403 `demo_restricted` | the server is a [demo instance](self-hosting/demo.md) |
| 429 `rate_limited` | more than 20 exchanges a minute from this address |

Every refresh returns a new refresh token and retires the one sent. A refresh token that was already exchanged revokes the whole grant: every token of it stops working, and `mcp_oauth.refresh_reused` is recorded. The app then signs in again.

```bash
curl -s -X POST "$OT/api/v1/app/token" -H 'Content-Type: application/json' \
  -d '{"grant_type":"authorization_code","code":"Xb4…","code_verifier":"dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk","state":"af0ifjsldkj"}'
# {"access_token":"ot_…","token_type":"Bearer","expires_in":3600,"refresh_token":"N2c…","scope":"app"}

curl -s -X POST "$OT/api/v1/app/token" -H 'Content-Type: application/json' \
  -d '{"grant_type":"refresh_token","refresh_token":"N2c…"}'
# {"access_token":"ot_…","token_type":"Bearer","expires_in":3600,"refresh_token":"q8Z…","scope":"app"}
```

**Tokens limited to workspaces** (OpenSpec change `token-workspaces`). `POST /api/v1/tokens` takes an optional `"workspaces": ["<workspace id>", …]` (1 to 50 of your own workspaces; another id is 400 `invalid_input`); without it a token covers every workspace. The list is fixed for the token's life and returned as `workspaces` on the token. Such a token's secret starts with `otw_`. It reads and changes only those workspaces: the collection routes (`GET`, `POST`, `PATCH`, `DELETE /api/v1/{collection}…`) list and return only items inside them (projects, tasks, sections, custom fields, notes, labels, views, rules, and the reminders, comments, attachments and time entries of their tasks), anything else answers 404 `not_found`, a new item without a workspace or project goes to the first listed workspace, and a create or move into another workspace is 403 `token_restricted`. `GET /api/v1/workspaces` lists only those, and `GET /api/v1/me` answers with only `user`, `auth`, `encryption`, `minClientVersion` and your preferences except `favourites`. It may read the person's [apps](#your-apps) and keep its own entry there. [Task queries](#task-queries) and [saved list results](#a-views-tasks) also respect this limit. Every other route, `/api/v1/sync`, the export, history and activity included, answers 403 `token_restricted`. Over [MCP](mcp.md#a-token-for-some-workspaces) the same holds for every tool and resource.

An `app` token is accepted wherever a `full` token is, and refused like one on the [credential routes](#token-scopes) (403 `insufficient_scope`): the app links to the web for them. It is not listed with the API tokens. Revoking the app in the sessions list, signing out in the app, Sign out everywhere, a password change or reset and deactivation end the grant, and its tokens get 401 from the next request.

### Device sign-in

A device without a browser or a keyboard (a smart display, an e-ink panel, a script on a machine reached over SSH) is signed in by a person on their phone, as in the OAuth device authorization grant ([RFC 8628](https://www.rfc-editor.org/rfc/rfc8628)). It does not depend on the owner's AI assistants (MCP) switch. `GET /api/v1/health` says in `device_sign_in` whether a device may offer it: `false` on a demo instance. The device routes send no CORS headers. Set `OPENTODO_BASE_URL`: the link the device shows uses it, and without it the address the device called, which a phone may not reach.

1. The device posts its name, the scope it needs, `read` (the default) or `full`, and optionally the workspaces it asks for, to `POST /api/v1/device/sign-in`. It shows `verification_uri_complete` as a QR code and `user_code` beside it.
2. A person opens the link on their phone. Without a session the server's sign-in runs first. The confirmation shows the code to compare with the device's, the name the device gave itself (without control and format characters, at most 100 bytes), what the access reaches and the workspaces it asks for. The person can give less than the device asked for, never more: `read` instead of `full`, and only some of the workspaces. Approving needs a session confirmed within the last ten minutes, as creating an API token does. Opening the link approves nothing; only the answer does. Without a code in the link, `/device` asks for it.
3. The device posts its `device_code` to `POST /api/v1/device/token` every `interval` seconds until it gets tokens or an error other than `authorization_pending`, `slow_down` and `rate_limited`. It gets an access token (one hour) and a refresh token, with the `scope` and the `workspaces` it was given, so it can tell a narrowed approval.
4. Before the access token expires, or on a 401, the device posts the refresh token for a new pair. Every refresh returns a new refresh token and retires the one sent, so **save the new refresh token before using the new access token**. A retired refresh token that comes back revokes the whole grant, unless its answer got lost.

When an answer with tokens gets lost, the device sends the same request again, with the old refresh token or the device code. It gets a new pair of the same grant, and the pair that got lost stops working. This works until the device uses the new access token or exchanges the new refresh token, and for five minutes at most; with the device code only while the server remembers it (two minutes after its lifetime, or until a restart). After that the old refresh token revokes the grant, and the device code answers `invalid_grant`.

The access token is an ordinary token of the scope the person gave, limited to the workspaces they gave. A `read` device sees and never changes; a `full` device is refused on the [credential routes](#token-scopes) like a `full` token, and, unlike one, never signs out the person's other access: deleting an API token, signing out an app or device, disconnecting an app, revoking an app password, forgetting trusted devices or revoking, disabling or deleting an agent answers 403 `device_refused`. It can still sign itself out. On an end-to-end encrypted account a device reads ciphertext, like any API token. An entry a device adds to the person's [list of apps](#your-apps) belongs to the device: later access tokens change and remove it, and it goes when the device is signed out.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/device/sign-in` | none | `{device?, scope?, workspaces?}` → `{device_code, user_code, verification_uri, verification_uri_complete, expires_in: 600, interval: 5}`; `workspaces` is 1 to 50 workspace ids, checked for their form only, and every workspace of the person without it; `user_code` is shown as `WDJB-MJHT` and typed in any case, with or without the hyphen; 400 `invalid_request` for another scope, or for an empty list, more than 50 or malformed ids; at most 10 a minute and 20 waiting per address, 500 on the server → 429 `rate_limited`; demo instances → 403 `demo_restricted` |
| POST | `/api/v1/device/token` | none | `{grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code}` or `{grant_type: "refresh_token", refresh_token}` → `{access_token, token_type: "Bearer", expires_in: 3600, refresh_token, scope, workspaces}` with `Cache-Control: no-store`; `workspaces` is `null` for every workspace; the errors below |
| POST | `/api/v1/device/sign-out` | none | `{refresh_token}` → 204: the device ends its own grant (a `read` access token cannot), also with a refresh token it already exchanged; an unknown token gets the same 204 and ends nothing; 400 `invalid_request` without a token; more than 10 a minute per address → 429 `rate_limited` |
| GET | `/device` | cookie | `?code=` optional: browser navigation; 302 to the confirmation, or to sign-in first when there is no session; a token gets 403 `session_required` |
| POST | `/api/v1/me/device-sign-in/lookup` | cookie | `{code}` → `{code, device, scope, workspaces?, expires_in}`; `workspaces` is the requested ones that are your own, as `{id, name}`: empty when none is, absent when the device named none; an unknown, expired or answered code → 404 `not_found`; 10 wrong codes in 15 minutes per account or 20 a minute per address → 429 `rate_limited`, also for a correct code |
| POST | `/api/v1/me/device-sign-in` | cookie, confirmed within ten minutes | `{code, scope?, workspaces?}` → 204: approves the device; an older session gets 403 `reauth_required` and the device stays pending; the first answer decides; `scope` is `read` or the requested one (the default); `workspaces` is 1 to 50 of your own workspaces, only requested ones when the device named any, and by default what it asked for that is yours; a wider scope, another workspace, or a request with none of yours → 400 `invalid_input` and the device stays pending; a token gets 403 (`insufficient_scope` for `read` and `agent`, else `session_required`); recorded as `mcp_oauth.granted` with `oauth_client_id` `opentodo-device`, `device_name` and `workspace_count` (0 for all) |
| POST | `/api/v1/me/device-sign-in/cancel` | cookie | `{code}` → 204: refuses the device; asks for no confirmation; an unknown or answered code → 404 `not_found` |

Errors of `POST /api/v1/device/token`, in the usual `{error:{code,message}}` envelope with the RFC's codes:

| Status and code | When |
| --- | --- |
| 400 `authorization_pending` | nobody has answered yet |
| 400 `slow_down` | the device polled before its interval was over, and the interval grows by 5 seconds, up to 60; or another poll with the same device code is still being answered |
| 400 `access_denied` | the person cancelled, or ended their sessions (sign out everywhere, a password change or reset, deactivation) before the device collected |
| 400 `expired_token` | the sign-in was not approved within 10 minutes |
| 400 `invalid_grant` | the device code is unknown, used (the device has its tokens, or was signed out since) or forgotten (two minutes after its lifetime, once its refusal was answered, or after a restart); or the refresh token is unknown, expired, revoked or reused |
| 400 `invalid_request` | the body is not a JSON object of these fields, or `grant_type`, `device_code` or `refresh_token` is missing or another |
| 403 `demo_restricted` | the server is a [demo instance](self-hosting/demo.md) |
| 429 `rate_limited` | more than 120 polls and refreshes a minute from this address; ask again after the seconds in `Retry-After` |

Pending sign-ins are kept in memory: after a restart the device's next poll gets `invalid_grant` and it starts again. Signed-in devices are listed with the apps by `GET /api/v1/me/apps` (`kind: "device"`) and ended by `DELETE /api/v1/me/apps/{id}`, Sign out everywhere, a password change or reset and deactivation.

```bash
curl -s -X POST "$OT/api/v1/device/sign-in" -H 'Content-Type: application/json' -d '{"device":"Kitchen","scope":"full"}'
# {"device_code":"Xb4…","user_code":"WDJB-MJHT","verification_uri":"https://todo.example.com/device","verification_uri_complete":"https://todo.example.com/device?code=WDJB-MJHT","expires_in":600,"interval":5}

curl -s -X POST "$OT/api/v1/device/token" -H 'Content-Type: application/json' \
  -d '{"grant_type":"urn:ietf:params:oauth:grant-type:device_code","device_code":"Xb4…"}'
# {"error":{"code":"authorization_pending","message":"…"}}   (poll again after 5 seconds)
# {"access_token":"ot_…","token_type":"Bearer","expires_in":3600,"refresh_token":"N2c…","scope":"full","workspaces":null}
```

### Endpoints

Auth column: **none** = public; **yes** = any session or token (a `read` token on reads, including Quick Add parsing and task queries); **owner**, **admin** = that account role; **member** = a member of the project; **fresh** = a step-up route for sessions (see [Two-factor authentication](#two-factor-authentication)); **credential** = a session or an `admin` token, never a `full` one (see [token scopes](#token-scopes)); **cookie** = a browser session; **deprecated** = still served, answers with the `Deprecation` and `Sunset` headers, and the row names its replacement ([deprecation](stability.md#deprecation); no route is deprecated in 1.0). Every route's policy is declared where it is registered (`internal/httpapi/policy.go`) and checked by a test. Every `/api/v1` route not listed as public requires authentication.

#### Health and authentication

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/healthz` | none | `{"status":"ok","version":"…","app_sign_in":true,"app_sso":true,"device_sign_in":true}` (`version` is empty without a valid token or session; `app_sign_in`: the server has [app sign-in](#app-sign-in); `app_sso`: the Android and iPhone apps can run [single sign-on in the system browser](#single-sign-on-in-the-apps); `device_sign_in`: a device without a keyboard can offer [device sign-in](#device-sign-in)); 503 `unhealthy` when the database is unreachable |
| GET | `/api/v1/health` | none | The same answer as `/healthz`, under the API path, for reverse proxies and platforms that answer `/healthz` themselves (Pomerium, Google Cloud Run). The mobile apps check a server here first, then at `/healthz` |
| GET | `/api/v1/openapi.json` | none | The [OpenAPI 3.1 description](#openapi-description) of this server's API: `application/json`, gzip when accepted, `ETag` and `Cache-Control: public, max-age=3600`, readable from any site |
| GET | `/.well-known/security.txt` | none | [RFC 9116](https://www.rfc-editor.org/rfc/rfc9116) text: the OpenTodo project's reporting channels (`Contact`), `Expires` 180 days ahead, `Policy` (SECURITY.md), `Canonical` when `OPENTODO_BASE_URL` is set; see [Security](security/README.md) |
| GET | `/api/v1/auth/status` | none | `{setupRequired, setupTokenRequired, setupCodeRequired, setupCodeForHost, signupAllowed, authenticated, user, version, passkeysAvailable, oidc, outgoingEmail, mfa?, encryption?, minClientVersion?, demo?}`; `outgoingEmail` is `{enabled}`, true when [outgoing email](#outgoing-email) is configured (never on a demo instance); `version` is empty until signed in; `mfa`, `encryption` and `minClientVersion` only when signed in; `setupCodeRequired` is true while no account exists and no setup token is configured, when either `OPENTODO_SETUP_CODE=required` and the request does not come over a direct loopback connection without forwarding headers, or no `OPENTODO_BASE_URL` is set and the request is addressed to a domain name (not an IP address, a name without a dot or a local-only name such as `*.local`, `*.lan` or `*.home.arpa`); `setupCodeForHost` is true when the second reason alone asks for the code; `demo` (`{token, sandboxHours: {idle, max}, resetsAt}`: a fresh single-use sandbox-creation token valid for 10 minutes, the sandbox lifetimes in hours and the next nightly reset; no credentials) only on a [demo instance](self-hosting/demo.md); `wipeKey` for a signed-in browser session, and `revoked: {proof}` for the cookie of a session ended by sign out everywhere, deactivation or deletion, where `proof` is base64url(HMAC-SHA256(wipe key, `opentodo device revoked v1`)): the web app removes its local copy when it matches the key it stored (see [Two-factor authentication](#two-factor-authentication), [Single sign-on](#single-sign-on), [End-to-end encryption](#end-to-end-encryption)) |
| POST | `/api/v1/auth/register` | none | `{email, name?, password, invitation?, projectInvite?, setupToken?}` → 201 `{user}` + cookie. The first account becomes owner; when `OPENTODO_SETUP_TOKEN` is set (`setupTokenRequired` in the status), it needs `setupToken` with that value, otherwise 403 `setup_token_invalid`; without a token, a client the status asks for the code (`setupCodeRequired`: from another machine with `OPENTODO_SETUP_CODE=required`, or under a domain name while no `OPENTODO_BASE_URL` is set) sends the one-time setup code from the server log as `setupToken` (case and dashes ignored), otherwise 403 `setup_code_invalid`; afterwards an `invitation` secret admits one member while sign-up is closed, and a `projectInvite` secret creates a member who joins that project (201 `{user, projectId, role}`, see [Project invite links](#project-invite-links)). With open sign-up and [outgoing email](#outgoing-email), a registration without an invitation answers 202 `{verificationRequired: true}` and mails a link instead of creating the account |
| POST | `/api/v1/auth/login` | none | `{email, password}` → `{user}` + cookie, or `{mfaRequired:true, challenge, expiresAt}` and no cookie when the account has a second factor. A password over 1,024 bytes is refused with 401 `invalid_credentials` without being checked |
| POST | `/api/v1/auth/mfa` | none | `{challenge, code}` or `{challenge, recoveryCode}`, optional `remember` → `{user}` + cookie (+ `ot_trust` cookie when `remember`) |
| POST | `/api/v1/auth/reauth` | cookie | `{password}` or `{code}` → `{reauthAt, validForMs}`; unlocks *fresh* routes for 10 minutes |
| POST | `/api/v1/auth/passkey/options` | none | → `{publicKey}` sign-in options, see [Passkeys](#passkeys) |
| POST | `/api/v1/auth/passkey` | none | `{credential}` → `{user}` + cookie |
| POST | `/api/v1/auth/logout` | cookie | 204, or 200 `{redirect}` (provider sign-out, see [Single sign-on](#single-sign-on)); 403 `bad_origin` when `Origin` is another site's or `Sec-Fetch-Site` is not `same-origin` (a request naming neither, such as `ot logout`, is accepted) |
| POST | `/api/v1/demo/sandbox` | none | [demo instance](self-hosting/demo.md) only (absent otherwise): `{token}` from `auth/status` → 201 `{user}` + cookie for a new private sandbox. Requires a same-origin `Origin` header; 403 `demo_token` (missing, forged, expired or used token), 403 `bad_origin`, 429 `rate_limited` (5 per address per hour), 503 `demo_busy` |
| GET | `/api/v1/auth/oidc/start` | none | browser navigation: 302 to the provider (links the identity instead when signed in; linking a new identity needs a fresh session) |
| GET | `/api/v1/auth/oidc/callback` | none | provider return: 303 to `/` + cookie, or to `/?error=…` |
| POST | `/api/v1/auth/oidc/app-continue` | none | The confirmation page's form (`ticket`, `action` = `continue` or `cancel`) in the system browser, during [single sign-on in the apps](#single-sign-on-in-the-apps): 303 to `opentodo://sso?code=…&state=…`, or with `cancel` to `opentodo://sso?state=…`; 303 to `/?error=oidc_state_invalid` for an unknown, spent or expired ticket; 403 `bad_origin` from another site |
| POST | `/api/v1/auth/oidc/app-session` | none | `{code, code_verifier}` from the OpenTodo app's web view, after [single sign-on in the system browser](#single-sign-on-in-the-apps): 303 to `/` + cookie, or the link answers of the callback when the web view is signed in; 400 `oidc_state_invalid` for an unknown, spent, expired or mismatched code; 403 `bad_origin` from another site |
| GET | `/api/v1/invitations/{token}` | none | preview `{inviterName, email, expiresAt}` or 404 `invitation_invalid`, see [Invitations](#invitations) |
| GET | `/api/v1/project-invites/{token}` | none | preview `{inviterName, projectName, role, email, expiresAt, canCreateAccount, alreadyMember?}` or 404 `invitation_invalid`, see [Project invite links](#project-invite-links) |
| POST | `/api/v1/auth/password-reset` | none | `{email}` → always 202 `{ok: true}`; mails a reset link to an active account's address, see [Outgoing email](#outgoing-email); 404 `smtp_disabled` without outgoing email, 409 `base_url_required` without `OPENTODO_BASE_URL` |
| GET | `/api/v1/auth/verify/{token}` | none | pending sign-up `{email, expiresAt}` or 404 `verification_invalid` |
| POST | `/api/v1/auth/verify/{token}` | none | creates the account of a pending sign-up → 201 `{user}` + cookie; 404 `verification_invalid`, 403 `signup_closed`, 409 `email_taken` |
| GET | `/api/v1/password-resets/{token}` | none | preview `{email, expiresAt}` or 404 `reset_invalid` |
| POST | `/api/v1/password-resets/{token}` | none | `{password}` → 204 or 404 `reset_invalid` |

#### Your account and credentials

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/me` | yes | `{user, mfa, encryption: {enabled, keyVersion}, minClientVersion, auth, agent_excluded_projects}`; `auth` describes the credential, see [Credential introspection](#credential-introspection); `agent_excluded_projects` lists the projects [kept away from assistants](#keeping-a-project-away-from-assistants); `day_parts` is the account's [Day parts](day-parts.md) preference, `energy_levels` its Energy levels switch and `time_sectors` its [Time sectors](time-sectors.md) switch, so a client can read quick-add lines like the app; `time_format` is the account's [time format](settings-app.md#date-and-time), `"12h"`, `"24h"` or `"system"` (follow the language; also when never chosen), so a client shows times like the app; `favourites` is the account's stored favourites preference: `kind:id` entries in order (`project`, `label`, `view`, `note` or `list`, a built-in view such as `list:waiting`), empty when there are none. To show them like the sidebar, skip an entry of an unknown kind, for a missing, archived or deleted item, or for a saved view whose `pinned` is false, then add the saved views with `pinned` true that it does not name, by `position`; a built-in view added to the sidebar in an older version and never pinned since is not in it; `keep_open_subtasks` is true when the account [keeps open subtasks](keep-open-subtasks.md), so a client completes a task's open subtasks with it otherwise, like the app; `closed_list` is `{limit, focus_date, focus, slots_date, slots}`, the account's [Today limit](today-limit.md) (0 = off) and the dates and task ids of today's focus and taken slots as stored, so a client can fill Today's slots like the app (ids and dates only). The owner's session also gets `config_warnings: [{variable, message, ignored?}]`, configuration problems the server started despite (an invalid `OPENTODO_TRUSTED_PROXIES` entry, outgoing email without `OPENTODO_BASE_URL`), empty when there are none; admins, members and tokens never get the field |
| POST | `/api/v1/me/password` | credential, fresh | `{currentPassword, newPassword}` → 204; signs out your other sessions |
| GET | `/api/v1/me/activity` | yes | `{events:[…]}`: your own access events, last 90 days, at most 100 |
| GET | `/api/v1/me/agent-access` | session or `full` token | `{allow_writes, allow_people, instructions, owner_allows_writes, mcp_enabled}`: your "Let AI apps and agents change my tasks" and "Let AI apps see my people" switches and your [instructions for AI apps](mcp.md#your-own-instructions); `read` and `agent` tokens → 403 `insufficient_scope` |
| PUT | `/api/v1/me/agent-access` | session or `full` token | `{allow_writes?: boolean, allow_people?: boolean, instructions?: string}`, at least one → same shape; what is not given stays; `instructions` holds at most 1,000 characters after trimming, `""` clears it; each change is recorded as `settings.changed` (`agent.writes`, `agent.people`, `agent.instructions` without the text); anything else → 400 `invalid_input`; demo instances → 403 `demo_restricted` |
| GET | `/api/v1/agents` | session or `full` token | `{agents: [{id, name, kind, ownerId, createdAt, disabledAt?}]}`: your human-owned agent accounts (`read` and `agent` tokens → 403 `insufficient_scope`) |
| POST | `/api/v1/agents` | session or `full` token | `{name}` → 201 agent account; empty or >60 chars → 400 `invalid_input`; hosted member limit → 403 `member_limit`; demo → 403 `demo_restricted` |
| PATCH | `/api/v1/agents/{id}` | session or `full` token | `{name}` → updated agent account; unknown or not owned → 404 `not_found`; demo → 403 `demo_restricted` |
| POST | `/api/v1/agents/{id}/disable` | session or `full` token | Disables the owned agent account and immediately revokes its active token access; demo → 403 `demo_restricted` |
| POST | `/api/v1/agents/{id}/reactivate` | session or `full` token | Reactivates a disabled owned agent account (re-checks hosted member limit → 403 `member_limit`); demo → 403 `demo_restricted` |
| DELETE | `/api/v1/agents/{id}` | session or `full` token | Permanently deletes the owned agent account, its tokens and memberships, and unassigns its tasks (204); demo → 403 `demo_restricted` |
| GET | `/api/v1/agents/{id}/projects` | session or `full` token | `{projects: [{id, role}]}`: the projects the owned agent account is a member of. Add it with `POST /api/v1/projects/{id}/members` `{userId, role}` (at once, no invitation), remove it with `DELETE /api/v1/projects/{id}/members/{userId}`; unknown or not owned → 404 `not_found` |
| GET | `/api/v1/agents/{id}/tokens` | session or `full` token | `{tokens: [...]}`: API tokens belonging to the owned agent account |
| POST | `/api/v1/agents/{id}/tokens` | session or `full` token | `{name, scope?, workspaces?}` → 201 `{token, secret}` (`scope` must be `"agent"` or omitted); demo → 403 `demo_restricted` |
| DELETE | `/api/v1/agents/{id}/tokens/{tokenId}` | session or `full` token | Revokes a token belonging to the owned agent account (204); demo → 403 `demo_restricted` |
| GET | `/api/v1/agents/{id}/workspaces/{workspaceId}/access` | session or `full` token | `{workspaceId, allProjects, leftOut: [projectId]}`: whether the owned agent account works in all your projects of that workspace (off by default), and the projects of that workspace it is left out of; an agent you do not own, or a workspace you are not in → 404 `not_found` |
| PUT | `/api/v1/agents/{id}/workspaces/{workspaceId}/access` | session or `full` token | `{allProjects: bool, leftOut?: [projectId]}` → 200 as GET. On, the agent becomes a member (`editor`, listed with `via: [{id: "workspace-access"}]`) of every live project of the workspace you own or administer, now and later, except projects kept away from AI assistants, left-out projects, and archived projects you have not shared; a project you have not shared yet is shared, and the agent joins a created workspace's directory. Off removes only those memberships: projects you added it to by hand stay. `leftOut` replaces the left-out list and names only your projects of that workspace, else 400 `invalid_input`; audited as `agent.workspace_access` and `agent.left_out`; demo → 403 `demo_restricted` |
| PUT | `/api/v1/projects/{id}/agents/{agentId}/left-out` | session or `full` token | `{leftOut: bool}` → `{leftOut}`: leaves an agent that works in the project through workspace access out of it, or lets it back in. The project's owner and admins may, and so may the agent's owner (another member → 403 `forbidden`); an agent that does not reach the project that way → 404 `not_found`; audited as `agent.left_out`; demo → 403 `demo_restricted` |
| GET | `/api/v1/settings/a2a` | session | `{enabled}`: the owner switch for A2A delegation (`integrations.a2a`), off by default |
| PUT | `/api/v1/settings/a2a` | owner | `{enabled}` → the same shape, recorded as `settings.changed`; demo → 403 `demo_restricted` |
| GET | `/api/v1/agents/{id}/a2a` | session or `full` token | `{connected, card_url?, endpoint_url?, enabled, credential_set, last_ok_at?, last_error?, open_delegations}` for an owned agent account; the credential is never returned; unknown or not owned → 404 `not_found` |
| PUT | `/api/v1/agents/{id}/a2a` | session or `full` token | `{card_url, token?}` → the same shape. `card_url` must serve an Agent Card that offers HTTP+JSON at A2A 1.0; a bad card or address → 400 `invalid_input`; `token` is write-only (omitted keeps the stored credential, `""` is refused; a card whose endpoint is at another origin than the stored one needs a `token`, 400 `invalid_input`); while the owner switch is off → 404 `a2a_disabled`; demo → 403 `demo_restricted` |
| DELETE | `/api/v1/agents/{id}/a2a` | session or `full` token | 204: cancels the account's open delegations, then removes the connection and its credential; no connection → 404 `not_found`; demo → 403 `demo_restricted` |
| GET | `/api/v1/me/email-digest` | session or `full` token | your weekly email digest settings, see [Weekly digest](#weekly-digest); `read` and `agent` tokens → 403 `insufficient_scope` |
| PUT | `/api/v1/me/email-digest` | session or `full` token | any of `{enabled, weekday, hour, timeZone, language}` → the same shape; demo instances → 403 `demo_restricted` |
| GET | `/api/v1/me/identities` | yes | `{identities:[…], provider}` |
| DELETE | `/api/v1/me/identities/{id}` | credential | 204, or 409 `last_credential` |
| GET | `/api/v1/tokens` | session or `full` token | `{tokens:[{id,name,scope,createdAt,lastUsedAt}]}`; `lastUsedAt` is updated at most once a minute; `read` and `agent` tokens → 403 `insufficient_scope` |
| POST | `/api/v1/tokens` | credential, fresh | `{name, scope?}` (`full` default, `read`, `agent` or `admin`) → 201 `{token, secret}` (secret shown once); another scope → 400 `invalid_input`; `admin` only from a session (a token gets 403 `session_required`) |
| DELETE | `/api/v1/tokens/{id}` | yes | 204; deleting a connected AI app's access token also disconnects the app (its refresh token stops working, recorded as `mcp_oauth.disconnected`) |
| POST | `/api/v1/me/sign-out-everywhere` | cookie, fresh | → 204 and the session cookie cleared: ends every session of the account (this one too), forgets its remembered browsers and revokes its API tokens and app passwords; recorded as `sessions.revoked`; the other devices remove their local copy on their next `auth/status` (`revoked`); a token gets 403 `session_required` |
| POST | `/api/v1/passkeys/register/options` | credential, fresh | → `{publicKey}` creation options |
| POST | `/api/v1/passkeys/register` | credential, fresh | `{name, credential}` → 201 `{passkey}` |
| GET | `/api/v1/passkeys` | yes | `{passkeys:[{id,name,createdAt,lastUsedAt,suspiciousAt,backedUp}]}` |
| PATCH | `/api/v1/passkeys/{id}` | credential | `{name}` → `{passkey}` |
| DELETE | `/api/v1/passkeys/{id}` | credential | 204 |
| GET | `/api/v1/mfa` | yes | `{mfa}`, see [Two-factor authentication](#two-factor-authentication) |
| POST | `/api/v1/mfa/totp/enroll` | credential, fresh | → `{secret, uri, expiresAt}` (pending for 10 minutes; the only time the secret is returned) |
| POST | `/api/v1/mfa/totp/confirm` | credential, fresh | `{code}` → `{recoveryCodes:[10], mfa}` (codes shown once) |
| DELETE | `/api/v1/mfa/totp` | credential, fresh | turn the second factor off → 204 |
| POST | `/api/v1/mfa/recovery-codes/regenerate` | credential, fresh | → `{recoveryCodes:[10]}`; every earlier code stops working |
| GET | `/api/v1/mfa/trusted-devices` | yes | `{devices:[{id,userAgent,createdAt,expiresAt,lastUsedAt}]}` |
| DELETE | `/api/v1/mfa/trusted-devices` | yes | forget every remembered browser → 204 |
| DELETE | `/api/v1/mfa/trusted-devices/{id}` | yes | forget one → 204 |
| GET | `/api/v1/encryption/keys` | yes | `{keys}`: the wrapped key record, or 404 `encryption_disabled`; see [End-to-end encryption](#end-to-end-encryption) |
| PUT | `/api/v1/encryption/keys` | credential (fresh when replacing) | create (`version: 1`) or replace (`version` = stored + 1) the key record → 201/200 `{keys}`; 409 `encryption_conflict` |
| DELETE | `/api/v1/encryption/keys` | credential, fresh | 204; turns encryption off for the account (404 `encryption_disabled` without a record) |
| POST | `/api/v1/encryption/purge-history` | yes | → `{purged, notice}`; deletes superseded content operations; 409 `encryption_disabled` |
| GET | `/api/v1/notifications` | yes | your in-app notifications and the unread count, see [Assignment and notifications](#assignment-and-notifications) |
| POST | `/api/v1/notifications/{id}/read` | yes | mark one read → 204 |
| GET | `/api/v1/push/vapid-key` | yes | `{publicKey}`; with `?device={id}` also `subscription` (that device's status or `null`), see [Reminders and push](#reminders-and-push) |
| POST | `/api/v1/push/subscriptions` | yes | `{deviceId, endpoint, keys:{p256dh, auth}, includeContent?, notify?}` → 201 `{subscription}` (200 when the device's subscription was replaced) |
| DELETE | `/api/v1/push/subscriptions/{id}` | yes | 204, or 404 `not_found` |
| POST | `/api/v1/push/test` | yes | `{deviceId}` → 200 `{outcome, testId?, subscription, status?, error?}`: sends one real test push to that device; 5 per account per 10 minutes, see [Reminders and push](#reminders-and-push) |
| POST | `/api/v1/push/apple` | session | `{deviceId, token, environment, dueToken?, includeContent}` → 201 `{registration:{id, deviceId, includeContent, notify, expiresAt, createdAt}}` (`notify`: the kinds this iPhone gets, as a push subscription's; a renewal keeps them): registers this iPhone with the push relay; without `dueToken` it renews the registration this session made and keeps its due token, 404 when there is none; 403 `relay-off` while the owner's switch is off, 502 `relay-unreachable`, 400 `invalid_input`, 429 `rate_limited` with `Retry-After` after 5 an hour per account or while the relay is busy |
| PUT | `/api/v1/push/apple/{id}/schedule` | session | `{cursor, until}` → `{renew}`: the phone's schedule reflects the op log up to `cursor`, through `until` (ms); 404 `not_found` when the registration is gone |
| DELETE | `/api/v1/push/apple/{id}` | session | 204, or 404 `not_found`; works with the owner's switch off too, and contacts no relay |
| GET | `/api/v1/push/apple/status` | session | `{relay:{reached, protocol, error}, registration?}`: the relay's part of the delivery check; with `?device={id}` also that device's `{id, expiresAt, failures, relayUnreachable}` or `null`. The relay is asked only while the owner's switch is on (403 `relay-off` otherwise) |
| GET | `/api/v1/push/apple/due` | the device's due token (`Authorization: Bearer`) | `{reminders:[{id, taskId, fireAt, title?}]}`: reminders firing from 5 minutes ago to 1 minute ahead, a plain-text title (at most 120 characters) only when the device includes titles and the account is not encrypted; 401 for an unknown token, 429 after 30 an hour per device |
| PUT | `/api/v1/push/apple/{id}/notify` | session | `{assigned, status, reminder?, mentioned?, unblocked?, page?, routine?}` → `{registration}`: the kinds of notice this iPhone gets besides reminders (a kind left out keeps its value), with the app closed; contacts no relay; 404 `not_found` |
| GET | `/api/v1/push/apple/notices` | the device's due token (`Authorization: Bearer`) | `{notices:[{type, taskId?, projectId?, actorName, completed?, ruleId?, runId?, others?, count?, taskIds?, title?, text?, titles?, at}], more}`: what the last notice wakes stood for, newest first, at most 5 and how many `more`, each gone once answered; the payloads of a push subscription, with titles and texts only when the device includes titles and the account is not encrypted, and none about a task or list the user can no longer see. Kept a day, 20 at most per device; 401 for an unknown token, 429 after 60 an hour per device |
| DELETE | `/api/v1/push/apple/due` | the device's due token (`Authorization: Bearer`) | 204: removes the registration the token belongs to, when the iPhone app drops it (another server, a wiped session); works with the owner's switch off too, and contacts no relay |

#### Tasks, projects and other synced data

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/tasks/query` | yes | preview an unsaved filter with `{query, workspace_id?, show_completed?}` → `{tasks, warnings}`, see [Task queries](#task-queries) |
| GET | `/api/v1/tasks` | yes | optional `workspace_id` and `include_state=true` (see [Task queries](#task-queries)). `{tasks:[…]}` (yours and those of projects shared with you); `?include_deleted=true` to include tombstones; `?completed_after=…&completed_before=…` for [tasks completed in a range](#tasks-completed-in-a-range) |
| POST | `/api/v1/tasks` | yes | create → 201 task, see [Task fields](#task-fields); optional `Idempotency-Key` header, see [Idempotency keys](#idempotency-keys) (every collection below accepts it on create); `?default_reminder=true` adds your [default reminder](#default-reminders); `"reuse": true` in a reusable list reopens a matching item instead, see [Reusable lists](#reusable-lists) |
| POST | `/api/v1/quick-add/parse` | yes, every scope | read a quick-add line with the account's languages, projects and labels; writes nothing, so a `read` token may call it; see [Quick-add parse](#quick-add-parse) |
| GET | `/api/v1/tasks/{id}` | yes | task or 404 |
| PATCH | `/api/v1/tasks/{id}` | yes | partial update → task; `?default_reminder=true` adds your [default reminder](#default-reminders) when the task gets a due date |
| DELETE | `/api/v1/tasks/{id}` | yes | soft delete (to the Trash) → 204 |
| GET/POST/GET/PATCH/DELETE | `/api/v1/projects…` | yes | same shape for projects, see [Project fields](#project-fields) |
| PATCH | `/api/v1/projects/{id}` | yes | partial update → project, see [Project fields](#project-fields); `position` moves it among its siblings, as the app's drag does |
| GET/POST/GET/PATCH/DELETE | `/api/v1/sections…` | yes | same shape for sections, see [Sections](#sections) |
| GET/POST/GET/PATCH/DELETE | `/api/v1/fields…` | yes | same shape for custom field definitions, see [Custom fields](#custom-fields) |
| GET/POST/GET/PATCH/DELETE | `/api/v1/labels…` | yes | same shape for labels, see [Label fields](#label-fields) |
| GET/POST/GET/PATCH/DELETE | `/api/v1/views…` | yes | same shape for saved views, see [View fields](#view-fields) |
| GET | `/api/v1/views/{id}/tasks` | yes | the tasks a saved list view matches now, in its sort: `{tasks:[…], warnings:[…]}`, the task shape of `GET /api/v1/tasks`; see [A view's tasks](#a-views-tasks) |
| GET/POST/GET/PATCH/DELETE | `/api/v1/reminders…` | yes | same shape for reminders, see [Reminders and push](#reminders-and-push) |
| GET/POST/GET/PATCH/DELETE | `/api/v1/notes…` | yes | same shape for [standalone notes](#standalone-notes): `{title, description, project_id, labels}`; a read carries `body_version`, `appends` and `pinned` |
| POST | `/api/v1/notes/{id}/append`, `/api/v1/tasks/{id}/note/append` | yes | `{id?, text}` adds Markdown at the end of the note without replacing it → 201 `{entity, entity_id, append_id, body_version}`; see [Appending to a note](#appending-to-a-note); 409 `too_many_appends` past 100 waiting; `read` and `agent` tokens get 403 `insufficient_scope` |
| PUT/DELETE | `/api/v1/notes/{id}/pin` | yes | [pin or unpin](#pinning-a-note) a standalone note, for yourself only → 200 the note |
| PUT/DELETE | `/api/v1/notes/{id}/presence` | no | who has the note open, in memory only (notes-presence): PUT `{client, device?, state?}` every few seconds and when the caret moves (`client` 8 to 64 letters, digits, `-` or `_`; `state` your own JSON, at most 1 KB) → `{clients: [{client, user_id, name, state}]}`, the others in the note; `DELETE ?client=&device=` leaves → `{clients}`. The others get a `presence` event `{note, clients}` on the [live stream](sync.md#live-updates); a device silent for 40 s leaves. 409 `limit_reached` past 24 devices, 429 `rate_limited` past 600 a minute |
| GET/POST/GET/PATCH/DELETE | `/api/v1/objectives…` | yes | same shape for your quarterly and weekly [objectives](#objectives): `{title, period, position, done_at}`; the list takes `?period=<YYYY-Qn or YYYY-Www>` and `?open=true`; 409 `too_many_objectives` past 5 open in a period |
| PUT | `/api/v1/daily-notes/{day}` | yes | your daily note of `day` (`YYYY-MM-DD`), the same note the apps open for that day → 200 the note, 200 when it came back from the Trash, 201 when it was created from your Daily notes settings (project, template); see [Daily notes](#daily-notes) |
| POST | `/api/v1/notes/{id}/to-task` | yes | turn the note into a task in one batch (the note goes to the Trash) → 201 task; on an encrypted account the body carries `{task_id, title, description, notes_doc?}` sealed for that id, else 409 `encryption_enabled` |
| GET/POST | `/api/v1/{collection}` | yes | the shape the rows above share, for `tasks`, `projects`, `sections`, `fields`, `labels`, `views`, `reminders`, `notes`, `objectives` ([Objectives](#objectives)), `people` and `circles` ([People](#people)) and `rules` ([Automation rules](#automation-rules)): list, create; any other name is 404 `not_found` |
| GET/PATCH/DELETE | `/api/v1/{collection}/{id}` | yes | read, partial update, soft delete one item of those collections |
| GET | `/api/v1/tasks/{id}/history`, `/api/v1/projects/{id}/history`, `/api/v1/notes/{id}/history` | yes | change sets from the operation log, oldest first; `?before=<ts>&limit=<1-200>` pages backwards; see [Trash and history](#trash-and-history) |
| DELETE | `/api/v1/tasks/{id}/purge`, `/api/v1/projects/{id}/purge`, `/api/v1/notes/{id}/purge` | yes | permanently delete an item that is in the Trash → `{purged:{tasks,projects,notes,reminders,sections,comments}}`; 409 `not_deleted` otherwise |
| POST | `/api/v1/trash/purge` | yes | empty the Trash (every deleted task, project and note you may delete) → `{purged:{…}}` |
| GET | `/api/v1/tasks/{id}/comments` | yes | `{comments}`: the task's live comments in thread order; see [Comments and activity](#comments-and-activity) |
| POST | `/api/v1/tasks/{id}/comments` | yes | `{body, parent_id?, mentions?, visibility?}` → 201 comment; `visibility` `""` or `public` (a reply a desk request's requester sees, written once); 429 `rate_limited` past 60 new comments a minute |
| PATCH | `/api/v1/comments/{id}` | yes | `{body?, mentions?}` → 200 comment with `edited_at` set; 403 `forbidden` unless you wrote it |
| DELETE | `/api/v1/comments/{id}` | yes | 204; allowed for the author, project admins and the owner |
| PUT | `/api/v1/comments/{id}/reactions` | yes | `{reactions: [names]}` replaces your own reactions → 200 comment; 400 `invalid_input` naming an unknown name or a duplicate; 404 for an unreadable or deleted comment; `read` and `agent` tokens get 403 `insufficient_scope` |
| GET | `/api/v1/tasks/{id}/activity`, `/api/v1/projects/{id}/activity` | yes | `{events, more, cursor?}` newest first, derived from the operation log; `?before=<cursor>&limit=<1-200>` (default 50) |
| GET | `/api/v1/activity` | yes | the activity feed across every shared project you are a member of; `?cursor=&limit=&project=&actor=&kind=`; see [Activity feed](#activity-feed) |
| GET | `/api/v1/workspaces/{id}/activity` | yes | every actor's events in the workspace's projects and Inbox that you can read; `?cursor=&limit=&from=&to=&project=&actor=&kind=`; see [Workspace activity](#workspace-activity) |
| GET | `/api/v1/projects/{id}/members` | member | `{projectId, role, ownerId, members:[{userId,name,email,role}], pending?}`; `pending` (owners and admins only) lists the open [invitations](#membership-invitations) `[{id,email,role,invitedBy,createdAt,expiresAt}]`, see [Sharing](#sharing) |
| POST | `/api/v1/projects/{id}/members` | owner, admin of the project | `{email, role, subprojects?}` → 201 membership (shares the project on first use) when the account already shares a project or workspace with you, otherwise **202 `{pending: true}`**, also for an address without an account: the person is invited and becomes a member when they accept (see [Membership invitations](#membership-invitations)); 400 `invalid_input` for anything but one address; recorded as `project.member_added` or `member_invitation.created`; adding by email is limited to 30 attempts per account per hour, together with workspace members (429 `rate_limited`); `subprojects: true` also adds the person to the project's sub-projects and the answer adds `subprojects`, see [Sub-projects](#including-sub-projects); `{userId, role}` instead of `email` adds one of your agent accounts at once, or in a created workspace a member of its directory |
| DELETE | `/api/v1/projects/{id}/member-invitations/{invitationId}` | owner, admin of the project | cancel an open invitation → 204; 404 `not_found` |
| GET | `/api/v1/me/member-invitations` | session, `full` or `admin` token | your open invitations `{invitations:[{id,kind,targetId,targetName,role,inviterId,inviterName,createdAt,expiresAt}]}`, see [Membership invitations](#membership-invitations) |
| POST | `/api/v1/me/member-invitations/{id}/accept` | session, `full` or `admin` token | join → 200 `{kind, targetId, role}`; 410 `invitation_stale` when the inviter can no longer add you; 404 `not_found` |
| POST | `/api/v1/me/member-invitations/{id}/decline` | session, `full` or `admin` token | decline → 204; you are not asked again for this project or workspace until it would have expired |
| PATCH | `/api/v1/projects/{id}/members/{userId}` | owner, admin of the project | `{role}` → membership |
| DELETE | `/api/v1/projects/{id}/members/{userId}` | member | remove a member, or leave with your own id or `me` → 204; with `?subprojects=true` also from the sub-projects → 200 `{subprojects}`, see [Sub-projects](#including-sub-projects) |
| POST | `/api/v1/projects/{id}/transfer` | owner of the project | `{userId}` → membership; the previous owner becomes an admin |
| GET | `/api/v1/projects/{id}/invites` | owner, admin of the project | pending invite links `{invites:[…]}`, see [Project invite links](#project-invite-links) |
| POST | `/api/v1/projects/{id}/invites` | owner, admin of the project, fresh | `{role, email?, expiresInHours?, send?}` → 201 `{invite, link, newAccounts, sent?}` (link shown once; `send` mails it to `email`) |
| DELETE | `/api/v1/projects/{id}/invites/{inviteId}` | owner, admin of the project | revoke a pending link → 204 |
| POST | `/api/v1/project-invites/{token}/accept` | yes | join the project as the signed-in account → `{projectId, role}` |
| GET | `/api/v1/projects/{id}/public-links` | owner, admin of the project | active public links `{links:[…]}`, see [Public links](#public-links) |
| POST | `/api/v1/projects/{id}/public-links` | owner, admin of the project, fresh | `{rights, name?, layout?, expiresInDays?}` → 201 the link with `link` (shown once) |
| DELETE | `/api/v1/projects/{id}/public-links/{linkId}` | owner, admin of the project | revoke → 204 |
| GET | `/api/v1/public/{token}` | none | a public list `{projectName, projectColor, rights, sections, tasks, serverTime}` |
| POST | `/api/v1/public/{token}/tick` | none (a `tick` link) | `{taskId, completed}` → `{taskId, completed_at}` |
| POST | `/api/v1/tasks/{id}/page` | the task's owner, owner or admin of its project; fresh; full token | `{rights, label?, expiresInDays?, includeMap?, snapshot?, wrappedKey?}` → 201 the page with `link` (shown once), see [Task pages](#task-pages) |
| GET | `/api/v1/tasks/{id}/page` | the same | the active page's status (never the secret or a key) |
| DELETE | `/api/v1/tasks/{id}/page` | the same | revoke → 204 |
| GET | `/api/v1/task-pages` | signed in, full token | the caller's own active pages, with the wrapped share key of encrypted ones |
| PUT | `/api/v1/tasks/{id}/page/snapshot` | the publisher, full token | `{ciphertext, version, wrappedKey?}` → 200; an older `version` changes nothing |
| GET | `/api/v1/tasks/{id}/page/replies` | the publisher, full token | pending encrypted replies `{replies:[{id, ciphertext, createdAt}]}` |
| DELETE | `/api/v1/tasks/{id}/page/replies/{replyId}` | the publisher, full token | confirm an imported reply → 204 |
| POST | `/api/v1/notes/{id}/page` | the note's author, owner or admin of its project; fresh; full token | `{label?, expiresInDays?, snapshot?, wrappedKey?}` → 201 the page with `link` (shown once), see [Note pages](#note-pages) |
| GET | `/api/v1/notes/{id}/page` | the same | the active page's status (never the secret or a key) |
| DELETE | `/api/v1/notes/{id}/page` | the same | revoke → 204 |
| PUT | `/api/v1/notes/{id}/page/snapshot` | the publisher, full token | `{ciphertext, version, wrappedKey?}` → 200; an older `version` changes nothing |
| GET | `/api/v1/pages/{secret}` | none | the page: `kind` `task` or `note`, `mode` `live` (the shown fields) or `encrypted` (`snapshot`) |
| POST | `/api/v1/pages/{secret}/replies` | none (`reply` or `tick` page) | `{name, body}`, or `{ciphertext}` on an encrypted page → 201 |
| POST | `/api/v1/pages/{secret}/tick` | none (a `tick` page) | `{taskId, completed, name}` → `{taskId, completed_at}` |
| GET | `/api/v1/pages/{secret}/files/{fileId}` | none | a file of the task, as a download; of a note page, a raster image inline |
| GET | `/api/v1/pages/{secret}/maps/…` | none | the page's map style, tiles, fonts and sprites, see [Maps](#maps) |
| GET | `/api/v1/settings/desks` | yes | `{enabled}`, the owner switch `desks.enabled`, see [Service desks](#service-desks) |
| PUT | `/api/v1/settings/desks` | owner | `{enabled: true\|false}` → the same shape |
| POST | `/api/v1/forms/{id}/link` | owner or admin of the form's desk; fresh; full token | → 201 the form's link (shown once); replaces an active one |
| GET | `/api/v1/forms/{id}/link` | the same | the active link's status (never the secret) |
| DELETE | `/api/v1/forms/{id}/link` | the same | revoke → 204 |
| PUT | `/api/v1/forms/{id}/logo` | the same | a PNG or JPEG of at most 1 MB as the body → `{logo}`, the logo's new version; see [The form's look](#service-desks) |
| DELETE | `/api/v1/forms/{id}/logo` | the same | remove the logo → 204 |
| GET | `/api/v1/form-logos/{id}` | a member of the form's desk | the form's logo, `image/png` (for the builder) |
| GET | `/api/v1/projects/{id}/forms` | yes, a member of the project | `{forms}`: the desk's live forms in their order, read-only (forms are written as ops) |
| GET | `/api/v1/forms/{token}` | none | the form as a visitor sees it, with a signed `stamp` |
| GET | `/api/v1/forms/{token}/logo` | none | the form's logo, `image/png`, while the link is live |
| POST | `/api/v1/forms/{token}/submit` | none | the visitor's values (and files) as a form body → 201 `{confirmation, redirectUrl, pageLink, emailed, confirmEmail}`, or 202 when the form needs email confirmation |
| POST | `/api/v1/forms/confirm` | none | `{secret}` from the mailed confirmation link, which finds its form → 201 as `submit`; the request is created once |
| GET | `/api/v1/settings/project-invites` | yes | `{membersCanInviteNewPeople}` (the owner switch) |
| PUT | `/api/v1/settings/project-invites` | owner | `{membersCanInviteNewPeople: true\|false}` → the same shape |
| POST | `/api/v1/sync` | yes (not `read`) | device sync, see [sync.md](sync.md#exchange); the response carries the log `generation`; with `"features": ["push_only"]` the ops are applied and nothing is pulled (for devices that only write) |
| GET | `/api/v1/sync/events?device={id}` | yes | server-sent event stream; wakes the device when other devices or the API record operations, see [sync.md](sync.md#live-updates) |
| GET | `/api/v1/time-entries` | yes | time entries you can read, newest first; `task`, `from`, `to`, `tz`, `running`, `limit`, `cursor`, `format=csv`, see [Time entries](#time-entries) |
| GET | `/api/v1/time-entries/running` | yes | your own running entry with its Focus details, or `null`: `{entry, serverTime}`, see [The running entry](#the-running-entry) |
| GET | `/api/v1/tasks/{id}/time-entries` | yes | one task's live time entries, newest first |
| GET | `/api/v1/tasks/{id}/occurrences` | yes | a recurring task's current, projected and recorded occurrence dates; `from`, `to` (at most 366 days), see [A series' dates ahead](#a-series-dates-ahead) |
| POST | `/api/v1/tasks/{id}/occurrences/{date}/complete` | yes (not `read`, not `agent`) | complete one occurrence alone, `{completed_at?}` → its record; see [One occurrence alone](#one-occurrence-alone) |
| POST | `/api/v1/tasks/{id}/occurrences/{date}/skip` | yes (not `read`, not `agent`) | skip one occurrence → its record (the series for a plain series' current occurrence) |
| PATCH | `/api/v1/tasks/{id}/occurrences/{date}` | yes (not `read`, not `agent`) | move or edit one occurrence alone, with task fields (`due`, `title`, `priority`, `labels`, `estimate_minutes`, `description`, …) → its record |
| POST | `/api/v1/away` | yes (not `read`, not `agent`) | set an away period, `{from, to, projects?, labels?, workspaces?, pauseReminders?}` → `{away, skipped}`; see [Away](#away) |
| DELETE | `/api/v1/away` | yes (not `read`, not `agent`) | end the away period now; its skips stay → 204 |
| GET | `/api/v1/apps` | yes | the person's apps of the OpenTodo family → `{apps: [{app, url}]}`; see [Your apps](#your-apps) |
| PUT | `/api/v1/apps/self` | token (not `read`, not `agent`) | the calling app adds its own address, or updates it, `{app, url}` → `{apps}` |
| DELETE | `/api/v1/apps/self` | token (not `read`, not `agent`) | the calling app leaves the list → 204 |
| POST | `/api/v1/tasks/{id}/split` | yes (not `read`, not `agent`) | change a recurring task from a later occurrence on, `{from, changes}` → the new series; see [This and following](#this-and-following) |
| POST | `/api/v1/time-entries` | yes (not `read`; `agent` through the [agent routes](#agent-tokens)) | `{taskId}` starts an entry (the running one ends at its start), or `{taskId, startedAt, endedAt, note?}` logs a closed one → 201 |
| POST | `/api/v1/time-entries/stop` | yes (not `read`; `agent` through the [agent routes](#agent-tokens)) | stop your running entry → the entry; 404 when none runs |
| PATCH | `/api/v1/time-entries/{id}` | yes (not `read`; `agent` only its own entries), author only | `{startedAt?, endedAt?, note?}` → the entry |
| DELETE | `/api/v1/time-entries/{id}` | yes (not `read`, not `agent`) | tombstone an entry (author, project admin or owner) → 204 |
| POST | `/api/v1/people/contacts` | session confirmed in the last 10 minutes, or `full` token | `{server_url, username, password}` or `{connection_id}` → the contacts of a CardDAV address book, none of them saved; see [People](#people) |
| GET | `/api/v1/people/{id}/tasks` | session or `full` token | the open tasks with a person by group; `timezone`; see [People](#people) |
| PUT | `/api/v1/people/{id}/tasks/{task}` | session or `full` token | `{group}`, one of `waiting`, `talk` or `about`: puts a task in that group → the person's open tasks |
| DELETE | `/api/v1/people/{id}/tasks/{task}` | session or `full` token | takes a task off the person → their open tasks |
| GET | `/api/v1/people/same` | session or `full` token | `{pairs: [{people: [{id, name}, {id, name}]}], server_time}`: who may be the same person, the one saved first at the start; 409 `encryption_enabled`; see [People](#people) |
| POST | `/api/v1/people/{id}/merge` | session or `full` token | `{other}`: makes `other` part of the person, with their tasks, ties and links in notes → the person; 400 when the two hold more than one person can, 409 `encryption_enabled` |
| GET | `/api/v1/people/{id}/reminders` | session or `full` token | `{reminders: [{label, days_before, task_id}]}`: the reminders of a person's dates; see [People](#people) |
| PUT | `/api/v1/people/{id}/reminders` | session or `full` token | `{label?, days_before}`: sets the reminder of a date, a task that repeats every year → the reminders |
| DELETE | `/api/v1/people/{id}/reminders` | session or `full` token | `label`: takes the reminder off and moves its task to the Trash → the reminders |
| GET | `/api/v1/people/{id}/ties` | session or `full` token | `{ties: [{person_id, name, kind}], server_time}`: what other people you keep are to this one; see [People](#people) |
| PUT | `/api/v1/people/{id}/ties/{other}` | session or `full` token | `{kind}`: makes `other` the kind of the person → the person's ties |
| DELETE | `/api/v1/people/{id}/ties/{other}` | session or `full` token | takes the tie away → the person's ties |
| GET | `/api/v1/people/{id}/history` | session or `full` token | `{history: [{id, on, how, what}], server_time}`: the days you were in touch, the newest first; see [People](#people) |
| POST | `/api/v1/people/{id}/history` | session or `full` token | `{on?, how?, what?}`: adds a day → `201` with it, or `200` with the line that already says the same |
| PATCH | `/api/v1/people/{id}/history/{line}` | session or `full` token | any of `on`, `how`, `what` → the line |
| DELETE | `/api/v1/people/{id}/history/{line}` | session or `full` token | takes the line away → the line |
| GET | `/api/v1/habits` | yes | your open habits with their numbers (`list_habits`' shape); `graduated=true`, `timezone`; see [Habits](#habits) |
| GET | `/api/v1/habits/{id}` | yes | one habit and its scheduled days with their states and notes (`get_habit`'s shape); `from`, `to` (at most 400 days apart, the last 31 by default), `timezone` |
| POST | `/api/v1/habits/{id}/log` | yes (not `read`; `agent` through the [agent routes](#agent-tokens)) | `{state, date?, note?, timezone?}` logs a day as the app does, or `{amount}` / `{set_amount}` for an amount habit → the habit with its days |
| POST | `/api/v1/habits/{id}/partners` | session | `{email, mode}` invites a partner to your habit, `mode` `watch` or `together` → 202 `{pending: true}` whether or not the address has an account; 409 `habit_shared`, `encryption_enabled`, `limit_reached`, `already_member`; see [Habit partners](#habit-partners) |
| GET | `/api/v1/habit-partners` | session | your invitations and partners with what each shares: `{partners: […]}` |
| POST | `/api/v1/habit-partners/{id}/accept` | session | accept an invitation, `{habit_id?}` for `together` → 200 `{partners: […]}`; 410 `invitation_stale` when the habit is gone |
| DELETE | `/api/v1/habit-partners/{id}` | session | decline, withdraw or stop, either person → 200 `{partners: […]}` |
| POST | `/api/v1/habit-partners/{id}/cheers` | session | `{kind, text?, after_days?}` sends a `cheer`, a `wave` or a `sealed` note → 201 `{partners: […]}`; 409 `nothing_to_do`, `already_waved` |
| POST | `/api/v1/habit-partners/{id}/cheers/{cheerId}/thanks` | session | thank for a message you received → 200 `{partners: […]}` |
| GET | `/api/v1/export` | yes | full JSON export (`projects`, `tasks`, `labels`, `views`, `reminders`, `sections`, `comments`, `time_entries`, `places`, `themes` (your custom themes, [Themes](themes.md)), `objectives` (your quarterly and weekly [objectives](objectives.md), deleted ones included), `memory` (what the [assistant remembers](assistant-memory.md), deleted items included; only for a session or a `full` or `admin` token), `user_prefs`, `workspaces` (each with your role; for those you own, the members' ids and roles and the groups), `encryption`, and `userId`, the exporting account), every task with its `origin` (`null` when unset), including deleted items and the projects shared with you (with `role` and `owner_id`); never contains audit events or push subscriptions; reminders are personal, so only your own |
| POST | `/api/v1/import/preview` | yes | multipart `file` + options → dry run `{format, totals, rows, …}`, see [Import](#import) |
| POST | `/api/v1/import` | yes | multipart `file` + options → 202 `{job}`; the import runs in the background |
| POST | `/api/v1/import/todoist` | session or `full` token | `{token}`, a Todoist API token → Todoist's sync answer (projects, sections, labels, tasks, comments) as JSON, which `/api/v1/import/preview` and `/api/v1/import` read like an uploaded file (format `json-items`); one request to Todoist through the outbound policy, the token never stored; 400 `invalid_token` when Todoist refuses it, 413 `too_large` over `OPENTODO_IMPORT_MAX_MB`, 502 `upstream_failed` when Todoist cannot be reached, 429 `rate_limited` (10 an hour); demo instances → 403 `demo_restricted` |
| GET | `/api/v1/import/jobs` | yes | `{jobs:[…]}`, newest first (last 50) |
| GET | `/api/v1/import/jobs/{id}` | yes | `{job}` with status, counts and row errors |
| GET | `/api/v1/import/jobs/{id}/items` | yes | `{items:[{sourceId, entity, entityId, action}]}`, what the job wrote (ids and kinds only), see [Import](#import) |
| POST | `/api/v1/import/jobs/{id}/undo` | yes | tombstone everything the job created → `{job}` (status `undone`); idempotent |
| POST | `/api/v1/import/jobs/{id}/reminders` | yes | give the tasks the job created your default reminder, where they never had a reminder → `{tasks}` (how many got one); idempotent |

#### Integrations

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/webhooks` | yes | `{webhooks:[…], events:[…]}`, see [Webhooks](#webhooks) |
| POST | `/api/v1/webhooks` | yes | `{url, events, projectId?, enabled?}` → 201 `{webhook}` (includes `secret`, shown once) |
| GET | `/api/v1/webhooks/{id}` | yes | `{webhook}` (never the secret) |
| PATCH | `/api/v1/webhooks/{id}` | yes | partial `{url?, events?, projectId?, enabled?}` → `{webhook}` |
| DELETE | `/api/v1/webhooks/{id}` | yes | delete with its delivery log → 204 |
| POST | `/api/v1/webhooks/{id}/test` | yes | send a `ping` now → `{ok, delivery}` |
| GET | `/api/v1/webhooks/{id}/deliveries` | yes | `{deliveries:[…]}`, newest 100 |
| POST | `/api/v1/webhooks/{id}/deliveries/{did}/redeliver` | yes | queue the same body with a new id → 202 `{delivery}` |
| GET | `/api/v1/app-passwords` | yes | `{appPasswords:[…]}`, see [CalDAV and app passwords](#caldav-and-app-passwords) |
| POST | `/api/v1/app-passwords` | credential, fresh | `{name, scope?, events?, contacts?}` → 201 `{appPassword, secret}` (secret shown once) |
| PATCH | `/api/v1/app-passwords/{id}` | credential, fresh | `{scope}` → `{appPassword}` |
| DELETE | `/api/v1/app-passwords/{id}` | yes | revoke → 204 |
| GET | `/api/v1/email-inbox` | session or `full` token | your email-to-task address and settings, see [Email to task](#email-to-task) |
| PATCH | `/api/v1/email-inbox` | session or `full` token | `{enabled?, allowlist?}` → the same shape; creates the inbox when there is none |
| POST | `/api/v1/email-inbox/rotate` | session or `full` token | new address; the old one stops working |
| * | `/dav/`, `/.well-known/caldav`, `/.well-known/carddav` | HTTP Basic with an app password | CalDAV, and CardDAV for a password for contacts (WebDAV methods), 404 while disabled; see [caldav.md](caldav.md) |
| POST | `/mcp` | bearer token only | Model Context Protocol endpoint, 404 while disabled; write tools only for `agent` tokens with both switches on; see [mcp.md](mcp.md) |
| GET | `/.well-known/oauth-protected-resource`, `/.well-known/oauth-protected-resource/mcp` | anonymous | RFC 9728 document: `resource` = `<origin>/mcp`, this origin as the authorization server, scopes `read` and `agent`; 404 while MCP is off |
| GET | `/.well-known/oauth-authorization-server` | anonymous | RFC 8414 metadata: authorize, token, registration and revocation endpoints, `authorization_code` + `refresh_token`, S256, `token_endpoint_auth_methods_supported` `client_secret_post`, `client_secret_basic` and `none`; 404 while MCP is off |
| POST | `/oauth/register` | anonymous | RFC 7591 registration; accepted when every `redirect_uris` entry is an address of one known connector platform (Gemini: `https://oauth-redirect{,-sandbox,-test}.googleusercontent.com/{r,a}/<segment>`; ChatGPT: `https://chatgpt.com/connector_platform_oauth_redirect` or `https://chatgpt.com/connector/oauth/<segment>`; Claude: `https://claude.ai/api/mcp/auth_callback` or `https://claude.com/api/mcp/auth_callback`), or when every entry is an RFC 8252 loopback redirect (`http://127.0.0.1` or `http://[::1]`, any port, exact path and query, at most ten; `localhost`, other hosts and non-loopback `http` are refused). A platform client stores that platform's addresses and gets scope `read` and a secret → 201 `{client_id, client_secret, …}`; a loopback client stores its addresses and is public with scope `read`, `token_endpoint_auth_method: "none"` and no `client_secret`; a mix or any other address is 400 `invalid_redirect_uri`; 429 `rate_limited` after five a minute from one address, 503 `temporarily_unavailable` while 200 self-registered clients exist (those never authorized are removed after a day) |
| GET | `/oauth/authorize` | signed-in session | `response_type=code`, `code_challenge` with `code_challenge_method=S256`; 302 to `/?oauth_consent=<query>` (the consent dialog), never a code; a browser without a session is sent to `/?oauth=<address>`; 400 without redirecting when the client or address is wrong |
| GET | `/api/v1/me/mcp-consent` | session only | `?<authorize query>`: the consent dialog's request → `{client:{id, name, dynamic, claimedName?}, scope, redirectHost}`; a self-registered platform client is named after its platform, a loopback client `Local app on this computer`; 400 with the OAuth error shape when the request is invalid |
| POST | `/api/v1/me/mcp-consent` | session only | `{query, allow}` → `{redirect}`: the registered address with `code` and `state` on allow, with `error=access_denied` otherwise |
| POST | `/oauth/token` | client secret (or `client_id` for a public loopback client) + PKCE | `authorization_code` (`code`, `redirect_uri`, `code_verifier`) or `refresh_token`; `client_secret_post` or Basic for a confidential client, `client_id` alone for a public loopback client → `{access_token, token_type, expires_in, refresh_token, scope}`; PKCE S256 is required; the access token stops working after `expires_in` seconds (3600); a refresh returns a new refresh token and retires the one sent, and an already-used refresh token revokes the grant (`400 invalid_grant`, audited as `mcp_oauth.refresh_reused`); a client registered only for Google's connector addresses gets the same refresh token back |
| POST | `/oauth/revoke` | client secret (or `client_id` for a public loopback client) | RFC 7009: the client's own refresh token, or the access token one of its grants holds, revokes that grant; any other token is left alone and answered 200; 401 `invalid_client` without the client's credentials |
| GET | `/api/v1/me/oauth-grants` | session or `full` token | `{grants:[{id, clientId, clientName, scope, workspaces, createdAt, lastUsedAt}]}`: the AI apps you connected that are neither revoked nor expired, most recently used first; `scope` is `read` or `agent`, `workspaces` is empty for every workspace, `lastUsedAt` is null before first use; shown with the sessions in Settings → Account, also while MCP is off; `read` and `agent` tokens → 403 `insufficient_scope` |
| DELETE | `/api/v1/me/oauth-grants/{id}` | yes | 204: disconnects that app; its refresh token gets `invalid_grant` and its access token 401; another person's, a revoked or an unknown id → 404 `not_found`; demo instances → 403 `demo_restricted`; recorded as `mcp_oauth.disconnected` |

#### Administration (owner and admins)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/invitations` | owner, admin | `{invitations:[…]}`, see [Invitations](#invitations) |
| POST | `/api/v1/invitations` | owner, admin, credential, fresh | `{email?, expiresInHours?, send?}` → 201 `{invitation, link, sent?}` (link shown once; `send` mails it to `email`) |
| DELETE | `/api/v1/invitations/{id}` | owner, admin, credential | revoke a pending invitation → 204 |
| GET | `/api/v1/users` | owner, admin | `{users:[…]}`, see [User administration](#user-administration) |
| PUT | `/api/v1/users/{id}/role` | owner, credential, fresh | `{role: "admin"\|"member"}` → `{user}` |
| POST | `/api/v1/users/{id}/deactivate` | owner, admin, credential, fresh | → `{user}`; revokes sessions, tokens, connected assistants' grants, pending invitations and reset links |
| POST | `/api/v1/users/{id}/reactivate` | owner, admin, credential, fresh | → `{user}` |
| DELETE | `/api/v1/users/{id}` | owner, admin, credential, fresh | `{confirmEmail}` → 204; deletes the account and its data |
| POST | `/api/v1/users/{id}/password-reset` | owner, admin, credential, fresh | `{expiresInHours?, send?}` → 201 `{expiresAt, link}` (link shown once), or with `send: true` 201 `{expiresAt, sent: true}` and the link mailed to the account |
| GET | `/api/v1/settings/smtp` | owner, credential | the [outgoing email](#outgoing-email) configuration without the password |
| PUT | `/api/v1/settings/smtp` | owner, credential, fresh | `{host?, port?, security?, username?, password?, from?}` → the same shape |
| POST | `/api/v1/settings/smtp/test` | owner | sends a test message to the owner → `{outcome: "sent"\|"failed", stage?, reply?}` |
| POST | `/api/v1/users/{id}/transfer-ownership` | owner, credential, fresh | `{password}` → `{user}` |
| POST | `/api/v1/members/{id}/mfa/reset` | owner, credential, fresh | remove a member's second factor, recovery codes and remembered browsers → 204 |
| GET | `/api/v1/settings/mfa` | owner | `{required: "none"\|"owner"\|"all"}` |
| PUT | `/api/v1/settings/mfa` | owner, credential, fresh | `{required}` → `{required}` |
| GET | `/api/v1/settings/oidc` | owner | provider configuration, secret masked, see [Single sign-on](#single-sign-on) |
| PUT | `/api/v1/settings/oidc` | owner, credential, fresh | change the provider configuration |
| POST | `/api/v1/settings/oidc/test` | owner | `{issuer?}` → `{ok, issuer, authorizationHost, tokenHost, endSessionSupported}` |
| GET | `/api/v1/settings/mcp` | yes | `{enabled, writes_enabled, endpoint}`: whether the [MCP endpoint](mcp.md) is on, whether assistants may make changes, and its URL |
| PUT | `/api/v1/settings/mcp` | owner, credential | `{enabled?, writes_enabled?}` (at least one) → `{enabled, writes_enabled, endpoint}`; each change is recorded as `settings.changed` (`mcp.enabled`, `mcp.writes`) |
| GET | `/api/v1/settings/mcp/clients` | owner | `{clients:[{id, name, scope, redirect_uris, dynamic, created_at, last_used_at, secret_set}], platforms:[{id, name, redirect_uris}], resource, discovery_url, metadata_url, authorize_url, token_url}`; never a secret |
| POST | `/api/v1/settings/mcp/clients` | owner, credential | `{name?, scope? (read or agent), platform? (google, openai or anthropic), redirect_uris?}`: a platform's addresses, or up to ten custom addresses, each an absolute `https` address without user information, fragment or `*`, matched exactly; neither: Google's six connector addresses → 201 `{client, secret}`, the secret only here; 400 `bad_request` for both or an unknown platform, 400 `invalid_redirect_uri` for an address that breaks a rule. A stored address is a prefix only when it is a platform's own prefix (`…/r/`, `https://chatgpt.com/connector/oauth/`), followed by exactly one segment |
| DELETE | `/api/v1/settings/mcp/clients/{id}` | owner | delete the client, its grants and their access tokens → 204 |
| GET | `/api/v1/settings/caldav` | yes | `{enabled, url, secure, encryption}` |
| PUT | `/api/v1/settings/caldav` | owner | `{enabled}` → the same shape |
| GET | `/api/v1/settings/caldav/push` | yes | `{enabled, available}` |
| PUT | `/api/v1/settings/caldav/push` | owner | `{enabled}` → the same shape |
| GET | `/api/v1/settings/push/apple-relay` | yes | `{enabled, url, urlFixedBy}`: iPhone push through the OpenTodo relay (off by default) and the relay's address; `urlFixedBy` is `OPENTODO_APPLE_RELAY` when the environment sets it |
| PUT | `/api/v1/settings/push/apple-relay` | owner | `{enabled}` → the same shape; recorded as `settings.changed` (`push.apple_relay`) |
| PUT | `/api/v1/settings/push/apple-relay/url` | owner | `{url}` (`""` restores the project's relay) → the same shape; 400 `invalid_input` (https only), 400 `private_target`, 409 `set_by_environment` |
| GET | `/api/v1/settings/webhooks` | owner | `{allowPrivate}` |
| PUT | `/api/v1/settings/webhooks` | owner, credential | `{allowPrivate}` → `{allowPrivate}` |
| GET | `/api/v1/audit` | owner | `{events:[…], cursor}` newest first; filters `name`, `actor`, `target`, `outcome`, `from`, `to`, `cursor`, `limit≤200`, see [Audit log](#audit-log) |
| GET | `/api/v1/audit/export` | owner | the filtered log as `application/x-ndjson` download, ending with the chain head line; records `audit.exported` |
| GET | `/api/v1/audit/verify` | owner | `{ok, checked, uncovered, checkpoint, head, break}`: the hash chain recomputed, see [Audit log](#audit-log) |
| GET | `/api/v1/settings/audit` | owner | `{retentionDays, logIp}` |
| PUT | `/api/v1/settings/audit` | owner, credential | `{retentionDays?: 7–3650, logIp?}` → settings; disabling `logIp` erases stored addresses |
| GET | `/api/v1/backups` | owner | backup status, see [Backups](#backups) |
| GET | `/api/v1/backups/settings` | owner | `{settings, secrets}` (secret presence flags only) |
| PUT | `/api/v1/backups/settings` | owner, credential | `{settings, secrets?}` → `{settings, secrets}` |
| POST | `/api/v1/backups/run` | owner | start a backup now → 202, or 409 `conflict` while one runs |
| POST | `/api/v1/backups/test` | owner | write and delete a probe object at the saved destination → 200 `{ok:true}` or 502 `destination_error` |
| GET | `/api/v1/backups/archives` | owner | archives in the destination, newest first, see [Restore](#restore-from-the-web-app) |
| GET | `/api/v1/backups/restore` | owner | staged restore, last restore outcome, safety copies, free space |
| POST | `/api/v1/backups/restore/uploads` | owner | raw archive body → 201 staged upload |
| POST | `/api/v1/backups/restore/prepare` | owner | `{source, passphrase?}` → verified preview |
| POST | `/api/v1/backups/restore` | owner, fresh session | `{id, confirm:"RESTORE"}` → 202, then the server restarts |
| DELETE | `/api/v1/backups/restore/{id}` | owner | cancel a staged restore → 204 |
| DELETE | `/api/v1/backups/restore/safety-copies/{name}` | owner, fresh session | delete a safety copy → 204 |
| GET | `/api/v1/settings/storage` | owner | database file size, free space inside it, write-ahead log size, last notes compaction, conversion state; see [Database storage](#database-storage) |

### Passkeys

Passkeys (WebAuthn) are an additional way to sign in; the password keeps working. They are only offered when `OPENTODO_BASE_URL` is `https://…` (or `http://localhost` / `127.0.0.1` for development). The relying-party id is the host of that URL and the expected origin is its `scheme://host[:port]`. `auth/status` reports `passkeysAvailable`. When it is `false`, every passkey route answers `409 passkeys_unavailable`.

Both ceremonies take two steps. The `options` route returns `{"publicKey": …}`, the JSON form of `PublicKeyCredentialCreationOptions` / `PublicKeyCredentialRequestOptions`, with a single-use challenge valid for five minutes. The browser runs `navigator.credentials.create()` or `get()` with those options, and the client posts the result back. **All binary fields are base64url strings** (padding optional), in the same shape that `PublicKeyCredential.toJSON()` produces:

```json
{
  "name": "Work laptop",
  "credential": {
    "id": "q2Xx…", "rawId": "q2Xx…", "type": "public-key",
    "response": {
      "clientDataJSON": "eyJ0eXBlIjoid2ViYXV0aG4uY3JlYXRlIi…",
      "attestationObject": "o2NmbXRkbm9uZWdhdHRTdG10oGhhdXRoRGF0YVj…",
      "transports": ["internal", "hybrid"]
    }
  }
}
```

For sign-in, `response` carries `clientDataJSON`, `authenticatorData` and `signature`, and the body has no `name`. Sign-in uses discoverable credentials only (`allowCredentials` is empty), so the server finds the account from `rawId`. Registration asks for `residentKey: "required"`, `userVerification: "preferred"` and `attestation: "none"`. ES256, EdDSA (Ed25519) and RS256 keys are accepted.

| Code | Status | When |
| --- | --- | --- |
| `passkeys_unavailable` | 409 | the base URL is unset or not https/localhost |
| `passkey_challenge_invalid` | 400 | the challenge is expired, already used, issued to another account, or was a sign-in challenge used for registration (or the reverse) |
| `invalid_input` | 400 | origin, relying-party id, type or signature format does not match; credential already registered; empty name on rename |
| `bad_request` | 400 | a field is missing or is not base64url |
| `invalid_credentials` | 401 | sign-in with an unknown or deleted passkey, a bad signature, or a signature counter that went backwards (the passkey is then marked `suspiciousAt`) |
| `not_found` | 404 | rename or delete of a passkey id that is not yours |
| `rate_limited` | 429 | per address, 10 a minute in separate windows: failed `auth/login` passwords (successful sign-ins do not count; a refused sign-in carries `Retry-After`, the seconds until its window ends), `auth/register` and sign-up links, password-reset routes, the invitation and project invite link preview and accept routes, `auth/passkey`, and `auth/passkey/options` (so the sign-in screen's autofill request never uses up password attempts). IPv6 addresses count per `/64` |
| `account_locked` | 429 | 10 failed passwords, two-factor codes or re-authentications for this account within 15 minutes, from any addresses; `Retry-After` gives the seconds until the window ends. Also answered by `auth/mfa` and `auth/reauth`. A successful sign-in clears the count |

The anonymous `auth/passkey` routes apply the same `Origin` check as `auth/login`. A successful passkey sign-in sets the same `opentodo_session` cookie as a password sign-in. Bearer tokens can list, rename and delete passkeys, but a CLI cannot run a ceremony.

### Two-factor authentication

Accounts can add a time-based one-time password (TOTP, RFC 6238: HMAC-SHA1, 6 digits, 30-second steps) from any authenticator app. The server generates and checks the codes with its own clock and contacts nothing, so keep the host's clock synchronised (NTP). A code is accepted one step (30 s) either side of the server's time. Each code completes at most one authentication.

**Profile.** `GET /api/v1/me`, `GET /api/v1/mfa` and `auth/status` (when signed in) carry:

```json
{ "mfa": { "enrolled": true, "recoveryCodesRemaining": 9, "policy": "owner", "required": true, "restricted": false } }
```

`required` means the owner's policy covers this account. `restricted` means the session may only enrol, because the account is required to have a second factor and has none yet. Bearer-token requests are never restricted.

**Enrolment.** `POST /mfa/totp/enroll` returns a fresh `secret` (base32) and its provisioning `uri` (`otpauth://totp/OpenTodo:<email>?secret=…&issuer=OpenTodo&algorithm=SHA1&digits=6&period=30`). The web app renders the QR code locally. Confirm within ten minutes with `POST /mfa/totp/confirm {"code":"123456"}`. Both steps are *fresh* routes: a cookie session needs a sign-in or re-authentication within the last ten minutes. Confirming marks the session's second factor as satisfied but does not count as a re-authentication. The answer contains ten recovery codes such as `ABCDE-FGH23`, shown only this once and stored as SHA-256 hashes. A recovery code can stand in for an app code at sign-in (dash and case optional) and is used up by that sign-in.

**Two-step sign-in.** For an enrolled account, a correct password answers 200 with no cookie:

```bash
curl -sS -c jar -X POST "$OT/api/v1/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"me@example.com","password":"…"}'
# {"challenge":"Zk3…","expiresAt":1760000300000,"mfaRequired":true}
curl -sS -c jar -X POST "$OT/api/v1/auth/mfa" -H 'Content-Type: application/json' \
  -d '{"challenge":"Zk3…","code":"492039","remember":true}'
# {"user":{…}} + opentodo_session cookie (+ ot_trust cookie)
```

A challenge lasts five minutes and allows five wrong codes. Each wrong code gets `401 mfa_code_invalid`; after the fifth, the challenge is gone and the next attempt gets `401 mfa_challenge_invalid`, which means "enter the password again". `remember: true` sets `ot_trust`, an `HttpOnly`, `SameSite=Lax` cookie (`Secure` on https) limited to `/api/v1/auth` and valid for a fixed 30 days. While that cookie is present, the password step starts the session directly for that account on that browser. A passkey sign-in whose authenticator reports user verification (biometric or PIN) counts as two factors and is never asked for a code. A passkey without user verification answers with the same challenge as a password.

**Step-up.** For cookie sessions, the routes marked *fresh* in the table require a proof of identity within the last ten minutes. A sign-in counts, and so does `POST /auth/reauth` with `{"password":"…"}` or `{"code":"123456"}`, or completing the provider flow with an identity the account already has (see [Single sign-on](#single-sign-on)). Adding a passkey, an authenticator app or a new linked identity is itself a *fresh* step and never counts as one. Otherwise they answer `403 reauth_required` and change nothing. The web app then shows a re-authentication dialog and repeats the request once. Bearer-token requests are never challenged, but on *credential* routes only an `admin` token is accepted (see [token scopes](#token-scopes)).

**Owner policy.** `PUT /settings/mfa {"required":"none"|"owner"|"all"}`. When the policy covers an account that has no second factor, sign-in still works. Every route except `GET /me`, `/mfa/*`, `/auth/reauth` and `/auth/logout` then answers `403 mfa_enrolment_required` until the account enrols. That includes `/sync`, so a device keeps its changes queued and uploads them after enrolment. An account the policy covers cannot turn its second factor off (`403 mfa_required_by_policy`).

**Recovery.** The owner resets a member's second factor with `POST /members/{id}/mfa/reset`. If the owner loses both their authenticator and their recovery codes, stop the server and run `opentodo mfa-reset [--data-dir DIR] <email>` on the host (see [SECURITY.md](../SECURITY.md)). Both are recorded as `mfa.reset`.

| Code | Status | When |
| --- | --- | --- |
| `mfa_code_invalid` | 400 | confirming enrolment with a wrong code or after the ten-minute window |
| `mfa_code_invalid` | 401 | wrong, reused or replayed code or recovery code at `auth/mfa` or `auth/reauth` |
| `mfa_challenge_invalid` | 401 | unknown, expired or exhausted sign-in challenge |
| `mfa_already_enrolled` | 409 | enrol or confirm when a second factor is already active |
| `mfa_not_enrolled` | 409 | disable or regenerate without a second factor |
| `mfa_required_by_policy` | 403 | disabling while the owner's policy covers the account |
| `mfa_enrolment_required` | 403 | any other route while the session is restricted |
| `reauth_required` | 403 | a *fresh* route on a cookie session older than ten minutes since its last proof |
| `invalid_credentials` | 401 | wrong password at `auth/reauth` |
| `invalid_input` | 400 | missing challenge or code, empty re-authentication body, unknown policy value, `auth/reauth` with a bearer token |
| `forbidden` | 403 | `settings/mfa` or a member reset by a non-owner |
| `not_found` | 404 | unknown member id or trusted device |
| `rate_limited` | 429 | more than 10 requests per minute per address to `auth/mfa`, or to `auth/reauth` (separate windows) |

Wrong codes are recorded as `mfa.challenge_failed` with a reason (`wrong_code`, `wrong_recovery_code`) and never the code. Enrolment, disabling and resets are recorded as `mfa.enrolled`, `mfa.disabled` and `mfa.reset`, and policy changes as `settings.changed` (`setting: mfa.required`). A completed sign-in is `login.succeeded` with method `password+totp`, `password+recovery_code`, `password+trusted_device` or `passkey+totp`.

### Single sign-on

The owner can connect one OpenID Connect provider (Authentik, Keycloak, Authelia, Zitadel, a hosted login service). It is off until configured; setup steps are in [self-hosting/sso.md](self-hosting/sso.md). When, and only when, a provider is configured, the server contacts that issuer's discovery document and the token and key endpoints it names (10-second timeout, no redirects followed).

**Status.** `auth/status` always carries `{"oidc":{"enabled":true,"displayName":"Home SSO","ssoOnly":false}}` (`enabled:false` when no provider is configured).

**Sign-in** is a browser navigation, not an API call: `GET /api/v1/auth/oidc/start` redirects to the provider with the authorization-code flow, PKCE (S256), a single-use `state` and a `nonce`, and sets a 10-minute `HttpOnly`, `SameSite=Lax` cookie `ot_oidc` (path `/api/v1/auth/oidc`) holding the signed flow state. The provider returns to `GET /api/v1/auth/oidc/callback`, which exchanges the code, verifies the identity token (RS256, RS384, RS512, PS256, PS384, PS512, ES256 or EdDSA signature from the provider's JWKS; issuer, audience, expiry, issued-at and nonce, with 60 seconds of clock leeway) and answers `303` to `/` with the usual `opentodo_session` cookie. The session counts as having passed the second factor: the provider applies its own policy, so an account with TOTP is not asked for a code. The owner's two-factor enrolment policy still applies to the session like any other.

The identity is matched by issuer and subject first; a first-time identity whose **verified** email equals an account's email is linked to that account, except when that account is the owner or an admin or has a second factor or a passkey: such an account links only from Settings while signed in (below), and the sign-in is refused with `oidc_link_required`; otherwise a `member` account is created only if open sign-up is on or the owner enabled `allowProvision`. Failures redirect to the sign-in screen with `?error=`:

| `error` | When |
| --- | --- |
| `oidc_failed` | the provider refused, the code exchange failed or the identity token failed a check (details only in the server log) |
| `oidc_email_unverified` | a first-time identity without an email marked verified |
| `oidc_link_required` | a first-time identity whose email belongs to the owner, an admin or an account with a second factor or passkey: sign in locally and link it from Settings → Account → Security → Linked accounts first |
| `signup_closed` | no matching account and provisioning is not allowed |

`start` while signed in **links** the provider identity to the current account instead (Settings → Account → Security → Linked accounts) and returns to `/settings/account/security?linked=1`. If that identity is already linked to the same account, the flow is a fresh proof of identity for the session (the *fresh* routes work for ten minutes) and returns to `/settings/account/security?reauthenticated=1`, or, with `return=/settings/<section>[/<page>]` on `start`, to that Settings page, where the web app creates the API token it was creating (the web app sends it only then); any other `return`, or one with no session or with `app_*` parameters, is ignored.

The callback answers `400 oidc_state_invalid` (missing, forged, expired or already used state) and `409 identity_taken` (linking an identity that belongs to another account) as JSON; a browser navigation (`Accept: text/html`) is redirected to `/?error=<code>` or `/settings/account/security?error=<code>` instead, so people never see raw JSON.

**Owner settings.** `GET /api/v1/settings/oidc`:

```json
{
  "enabled": true, "issuer": "https://sso.example.com/application/o/opentodo", "clientId": "opentodo",
  "clientSecret": "••••a1b2", "clientSecretSet": true, "displayName": "Home SSO", "scopes": "openid email profile",
  "allowProvision": false, "ssoOnly": false, "providerLogout": false, "syncPictures": false, "trustMissingEmailVerified": false,
  "redirectUri": "https://todo.example.com/api/v1/auth/oidc/callback", "baseUrlConfigured": true,
  "managedBy": { "issuer": "settings", "clientId": "settings", "clientSecret": "env", "displayName": "settings",
                 "scopes": "settings", "allowProvision": "settings", "ssoOnly": "settings", "providerLogout": "settings",
                 "syncPictures": "settings", "trustMissingEmailVerified": "settings" }
}
```

`PUT` takes any subset of `issuer`, `clientId`, `clientSecret`, `displayName`, `scopes`, `allowProvision`, `ssoOnly`, `providerLogout`, `syncPictures`, `trustMissingEmailVerified` and returns the same shape. With `trustMissingEmailVerified: true` (off by default) an identity token that carries no `email_verified` claim at all may create a new account under the provisioning rules; it never links to an existing account (`oidc_link_required`) and never confirms the address, adding that address to a project or workspace answers like an unknown address until it is confirmed, and an explicit `email_verified: false` is still refused ([Providers without email_verified](self-hosting/sso.md#providers-without-email_verified)). With `syncPictures: true` (off by default) a provider sign-in or link whose identity token carries a `picture` claim makes the server fetch that address through the outbound policy (5 seconds, 2 MB, PNG/JPEG/GIF) and store it as the account's [profile picture](#profile), 256×256 JPEG; an uploaded picture is never replaced, a synced or removed address is not fetched again, and a failed fetch changes nothing. A new issuer must be an https URL whose discovery document is reachable and names the same issuer, or the answer is `400 invalid_input` and the previous configuration stays. `clientSecret` is write-only: omit it (or send the masked value back) to keep it, send `""` to remove it. A field set by an `OPENTODO_OIDC_*` variable is reported as `managedBy: "env"` and cannot be changed (`400 invalid_input`). An empty `issuer` turns single sign-on off (links are kept). `PUT` needs a fresh session. `POST /api/v1/settings/oidc/test` with optional `{"issuer":"…"}` runs discovery and answers `{ok, issuer, authorizationHost, tokenHost, endSessionSupported}` or `400 invalid_input`. Changes are recorded as `settings.changed` (the secret as `(changed)`).

**SSO-only mode** (`ssoOnly: true`, effective only while a provider is configured): password and passkey sign-in, and registration through the password form, answer `403 sso_required` for every account except the owner (recorded as `login.failed` with reason `sso_required`). The owner keeps local sign-in as break-glass (the sign-in screen shows the password form at `/?owner=1`). Bearer tokens keep working.

**Linked identities.** `GET /api/v1/me/identities` → `{identities:[{id, issuer, email, createdAt, lastLoginAt}], provider:{enabled, displayName, ssoOnly}}`. `DELETE /api/v1/me/identities/{id}` → 204, or `409 last_credential` when the account would have no way left to sign in under the current mode (another identity counts while a provider is configured; a password or passkey counts unless SSO-only mode refuses it for this account). Linking a new identity (`GET /api/v1/auth/oidc/start` while signed in) needs a session that signed in or re-authenticated within the last ten minutes; from an older session the callback links nothing and answers `403 reauth_required` (a browser is sent to `/settings/account/security?error=reauth_required`). Completing the flow with an identity already linked to the account re-authenticates the session (`?reauthenticated=1`), which is how an account without a password confirms *fresh* routes. Linking and unlinking are recorded as `identity.linked` / `identity.unlinked`; a provider sign-in as `login.succeeded` with method `oidc`.

**Sign-out.** `POST /auth/logout` always deletes the local session. When `providerLogout` is on and the session started through the provider, it answers `200 {"redirect":"https://sso…/end-session?client_id=…&id_token_hint=…&post_logout_redirect_uri=https://todo.example.com/"}` instead of 204, and the web app follows it after clearing local data.

#### Single sign-on in the apps

Providers such as Google refuse sign-in inside an app's web view, so the Android and iPhone apps run the provider step in the system browser (an `ASWebAuthenticationSession` on iPhone, a Custom Tab on Android) and bring the result back to their web view, where the session belongs:

1. When `GET /api/v1/health` answers `"app_sso": true` (otherwise the app keeps the provider's pages in its web view, as with older servers), the app makes a PKCE pair and a state of its own and opens `GET /api/v1/auth/oidc/start?app_challenge=<S256 challenge>&app_state=<state>&app_mode=<login|link>` in the system browser (400 `invalid_request` when one is malformed). `app_mode=link` is for linking the provider to the account signed in on the app's web view (Settings); without it the flow signs in. A session the system browser already has never changes that.
2. The callback verifies the identity as usual but signs nothing in. It answers with a page in the system browser that names the server and the account ("Sign in to <host> as … on this device?", or for a link "Link … to your account on <host>, on this device?", in the browser's language where there is one, else English) with a confirm button and Cancel. It does not say which app started the flow. The page holds no code and runs no script; its form posts a single-use ticket to `POST /api/v1/auth/oidc/app-continue`. Continue answers `303` to `opentodo://sso?code=<code>&state=<app_state>`, where the code is single-use, valid for two minutes and kept in memory only (a restart aborts a sign-in in flight); Cancel answers `303` to `opentodo://sso?state=<app_state>`, which the app takes as nothing happened. When the provider refused, the callback answers `303` to `opentodo://sso?error=<code>&state=<app_state>` without a page.
3. The app checks the state and, from a page of the server in its web view, sends `POST /api/v1/auth/oidc/app-session` with `{"code", "code_verifier"}`. A sign-in flow signs in exactly as the callback of a sign-in in that web view would (`303` to `/` + cookie, or `/?error=…`), whatever session the web view has. A link flow (`app_mode=link`) links the identity to the web view's signed-in account as the callback of a link would (`303` to `/settings/account/security?linked=1`, or that page with `?error=…`, for example `reauth_required`), and is refused without a session. A wrong verifier spends the code.

The same address rate limit applies, and the request must come from the server's own pages (`403 bad_origin` otherwise), so another site cannot redeem its own code in someone's web view.

| Code | Status | When |
| --- | --- | --- |
| `oidc_disabled` | 404 | `auth/oidc/start` or `callback` while no provider is configured |
| `oidc_state_invalid` | 400 | callback with a missing, forged, expired or reused state; `auth/oidc/app-session` with an unknown, spent, expired or mismatched code (`auth/oidc/app-continue` with an unknown, spent or expired ticket redirects to `/?error=oidc_state_invalid`) |
| `identity_taken` | 409 | linking an identity that is linked to another account |
| `reauth_required` | 403 | linking a new identity from a session that has not signed in or re-authenticated in the last ten minutes |
| `last_credential` | 409 | unlinking the account's last way to sign in |
| `sso_required` | 403 | password or passkey sign-in, or password registration, by a non-owner in SSO-only mode |
| `invalid_input` | 400 | issuer not https, discovery failed or names another issuer, client id missing, scopes without `openid`, changing an environment-managed field |
| `forbidden` | 403 | `settings/oidc` by a non-owner |
| `rate_limited` | 429 | more than 20 requests per minute per address to `auth/oidc/start`, `callback`, `app-continue` and `app-session` together |

### Outgoing email

Optional SMTP, configured by the owner in **Settings → Server → Outgoing email** or with the `OPENTODO_SMTP_*` variables ([self-hosting/outgoing-email.md](self-hosting/outgoing-email.md)). Without it nothing is ever sent, `outgoingEmail.enabled` is false in the status, the routes that only send answer 404 `smtp_disabled` and `send` flags 409 `smtp_disabled`. Links in reset, sign-up and invitation emails are built from `OPENTODO_BASE_URL` only: without it those flows answer 409 `base_url_required` (open sign-up included) and send nothing, and the owner's `config_warnings` names `OPENTODO_BASE_URL`.

**Configuration** — `GET /api/v1/settings/smtp` (the owner's session or an `admin` token; other tokens get 403) →

```json
{"configured": true, "host": "smtp.example.com", "port": 587, "security": "starttls", "username": "todo",
 "passwordSet": true, "from": "OpenTodo <todo@example.com>", "managedBy": {"host": "settings", "from": "env", "…": "…"},
 "lastTest": {"at": 1760000000000, "outcome": "failed", "stage": "auth", "reply": "535 5.7.8 …"}}
```

`PUT` takes any of `host`, `port`, `security` (`tls`, `starttls`, `none`), `username`, `password` (`""` removes it) and `from` and answers the same shape. Errors: 400 `invalid_input` naming the field (port outside 1–65535, unknown security, a From that is not one address, a username without a password, `none` with a username), 409 `managed_by_env` for a field set by a variable. The password is never returned and is kept in `<data>/secrets/smtp.json`, outside backups.

**Test** — `POST /api/v1/settings/smtp/test` sends one message to the owner's address and answers 200 `{outcome: "sent", to}` or `{outcome: "failed", stage, reply}` with `stage` one of `connect`, `tls`, `auth`, `send`. 5 per 10 minutes (429 `rate_limited`).

**Messages** — plain text in the language of the request's `Accept-Language` (`en`, `de`, `fr`, `es`, `it`, `pt`, else English), one link each, never task content. At most 5 per kind and address per hour and 100 per hour in total; an authenticated request over a limit gets 429 `rate_limited`, a failed send 502 `email_failed` with nothing left pending. Sends are synchronous (15 seconds at most) and never retried.

**Forgot password** — `POST /api/v1/auth/password-reset` with `{"email": "…"}` always answers 202 after at least 200 ms; for an active account outside SSO-only mode it issues a 24-hour reset link (revoking earlier ones) and mails it. Use the link with the [reset routes](#user-administration).

**Verified sign-up** — with open sign-up and outgoing email, `POST /api/v1/auth/register` without an invitation answers 202 `{verificationRequired: true}` and mails a 24-hour link to `/verify/<token>`; an address that already has an account gets a message saying so, with the same answer. `GET /api/v1/auth/verify/{token}` previews `{email, expiresAt}`; `POST` creates the member account and starts a session (201 `{user}`). Unknown, expired, replaced and used tokens answer the same 404 `verification_invalid`.

### Weekly digest

An opt-in email per user on a chosen weekday and hour (OpenSpec `email-digest`): last week's completed, created, completed late and slipped counts, up to 15 overdue tasks, up to 15 tasks due in the next seven days, up to 10 projects without a next action ([Places](method/places.md#projects-without-a-next-action)), the last review and a link to `/review`. The numbers follow the same definitions as the device's Statistics ([statistics.md](statistics.md#statistics)).

`GET /api/v1/me/email-digest` →

```json
{"available": true, "encryption": false, "enabled": true, "weekday": 5, "hour": 7, "timeZone": "Europe/Zurich",
 "language": "de", "nextSendAt": 1761195600000, "lastOutcome": "sent", "lastSentFor": "2026-10-16", "lastAttemptAt": 1760590800000}
```

`weekday` is 0 (Sunday) to 6, `hour` 0–23 in `timeZone` (an IANA zone), `language` one of `en`, `de`, `fr`, `es`, `it`, `pt`. `available` is false without outgoing email (and on a demo); `encryption` is true for an account with end-to-end encryption. `lastOutcome` is `sent`, `skipped` (the relay failed for the whole six-hour retry window), `encrypted_account`, `rate_limited` or the failed stage. `PUT` takes any of the five editable fields; errors: 404 `smtp_disabled` without outgoing email, 409 `encryption_enabled` for an encrypted account (nothing is stored), 400 `invalid_input` naming the field. Turning on encryption (`PUT /api/v1/encryption/keys` creating the record) turns the digest off and answers `digestDisabled: true`. Sends are recorded as `email.sent` / `email.failed` with kind `digest`.

### Idempotency keys

`POST /api/v1/{collection}` (tasks, projects, labels, sections, views, reminders) accepts an optional `Idempotency-Key` header: 1 to 128 characters of letters, digits and `. _ : -`. The server derives the new entity's id and the ids of its operations from the key, your account and the collection, so a retry after a timeout cannot create a second entity:

- The first request applies and answers **201** with the entity.
- A repeat with the same content answers **200** with the stored entity (later edits included, a tombstone with `deleted_at` set) and the header `Idempotent-Replayed: true`. Nothing new is written.
- A repeat with different content (another title, a field added or left out) answers **409 `idempotency_conflict`** and changes nothing. Use a new key.
- A malformed key answers **400 `invalid_input`** naming `Idempotency-Key`. Unauthenticated and `read`-token requests are refused as usual (401, 403).

Keys are scoped to your account: the same key used by someone else names a different entity, and one person's key can never return, overwrite or collide with another person's entity (an instance-wide random salt also keeps the derived ids unguessable). There is no key table to expire: the operation log is the record, so a key stays usable for as long as the entity exists. After the entity is permanently deleted from the Trash, or its history purged by end-to-end encryption, the key answers 409. Devices never send the header and sync converges with keyed creates like with any other write. With an [`agent` token](#agent-tokens) the derivation also includes the token, so two tokens using the same key create two entities.

```bash
curl -s -X POST "$OT/api/v1/tasks" -H "Authorization: Bearer $TOKEN" -H 'Idempotency-Key: run42-milk' \
  -H 'Content-Type: application/json' -d '{"title":"Buy milk"}'          # 201
curl -si -X POST "$OT/api/v1/tasks" -H "Authorization: Bearer $TOKEN" -H 'Idempotency-Key: run42-milk' \
  -H 'Content-Type: application/json' -d '{"title":"Buy milk"}'          # 200, Idempotent-Replayed: true, same id
curl -s -X POST "$OT/api/v1/tasks" -H "Authorization: Bearer $TOKEN" -H 'Idempotency-Key: run42-milk' \
  -H 'Content-Type: application/json' -d '{"title":"Buy bread"}'
# 409 {"error":{"code":"idempotency_conflict","message":"this Idempotency-Key was already used for a create with different content; …"}}
```

### Calling the API from another site

A page on another origin, such as a static dashboard, can call the API with an API token once the operator lists that origin in `OPENTODO_CORS_ORIGINS` ([configuration](self-hosting/configuration.md#server-and-network)): exact origins separated by commas, such as `https://dash.example.com,http://localhost:5173`, with no path and no wildcard. An entry that is not an origin stops startup. Unset, the default, the server sends no CORS headers. It can't be combined with demo or host mode.

- **Tokens only.** A request from a listed origin gets `Access-Control-Allow-Origin` (its own origin) and `Access-Control-Expose-Headers` only when it sends `Authorization: Bearer …`. `Access-Control-Allow-Credentials` is never sent, so the page can't use a signed-in browser's session: a request carrying only the cookie gets no CORS headers, and its writes are still refused with 403 `bad_origin`. The token's scope decides as usual; a `read` token is the right one for a dashboard that only looks. Anyone who can run script on the listed origin can read the token the page holds, so list only origins you control.
- **Preflights.** `OPTIONS` with `Access-Control-Request-Method` from a listed origin answers 204 with `Access-Control-Allow-Methods: GET, HEAD, POST, PUT, PATCH, DELETE`, `Access-Control-Allow-Headers: Authorization, Content-Type, Idempotency-Key, If-Match` and `Access-Control-Max-Age: 600`. It never reaches a route. From any other origin it answers as before (405).
- **Which routes.** Every path under `/api/v1/` except the sign-in flows `/api/v1/auth/*`, `/api/v1/app/*` and `/api/v1/demo/*`, which set the session cookie or exchange a code for a token and stay same-origin. CalDAV (`/dav/`), MCP (`/mcp`), the OAuth endpoints and `/healthz` are unchanged.
- Responses under `/api/v1/` carry `Vary: Origin` while the list is set. Exposed headers: `ETag`, `Retry-After`, `X-Row-Count`, `Content-Disposition`, `Allow`, `Deprecation`, `Sunset`, `Link`.

```js
const res = await fetch("https://todo.example.com/api/v1/tasks?project_id=…", {
  headers: { Authorization: `Bearer ${readToken}` },
});
```

### Credential introspection

`GET /api/v1/me` carries an `auth` object describing the credential of the request. It never contains the secret.

| Field | When | Value |
| --- | --- | --- |
| `method` | always | `session` or `token` |
| `scope` | always | `full`, `read`, `agent`, `admin` or `app` (a session is `full`) |
| `token_id`, `token_name` | tokens | the token in use, as listed by `GET /api/v1/tokens` |
| `writes_allowed` | `agent` tokens | whether both assistant switches are on right now |
| `writes_denied` | `agent` tokens with writes off | `writes_disabled_by_owner` or `writes_disabled_by_user` |

```json
{"user":{…},"auth":{"method":"token","scope":"agent","token_id":"9f1c…","token_name":"desk-assistant","writes_allowed":true}}
```

`ot auth status` shows it. A revoked token gets 401 `unauthorized` and no `auth` object.

### Agent tokens

An `agent` token may write through REST on this fixed list of routes only, and only while the owner's **AI may change tasks** and the user's **Let AI apps and agents change my tasks** are both on:

| Route | What an agent token may send |
| --- | --- |
| `POST /api/v1/tasks` | `title`, `description`, `project_id`, `section_id`, `parent_id`, `priority`, `due`, `labels`, `estimate_minutes`, `deadline`, `start`, `evening`, `span`, `day_part`, `energy`, `flow_mode`, `sector`, `blocked_by`, `location`, `billable`, `billing_text`, `recurrence`, `fields` (custom field values keyed by field id, as for a session), `origin` |
| `PATCH /api/v1/tasks/{id}` | the same edit fields (not `parent_id`), `due`, `project_id`, `section_id`, `completed_at` (complete, always at the server's now, or reopen; a completed task's time cannot be changed) and `deleted_at` (to the Trash, only tasks the same token created) |
| `DELETE /api/v1/tasks/{id}` | only tasks the same token created (to the Trash) |
| `POST /api/v1/projects` | `name`, `color`, `parent_id`, `icon`, `flow_mode` (`archived: false` is accepted) |
| `PATCH /api/v1/projects/{id}` | `name`, `color`, `icon` and `parent_id` (`null` clears them), `description` (the project's note, Markdown; editors may write it); or `archived` on its own (`true` archives the project with its sub-projects, `false` unarchives that project; owner or admin only; with any other field 400 `invalid_input`) |
| `POST /api/v1/sections` | `name`, `project_id`, `color`, `icon`, `position` |
| `PATCH /api/v1/sections/{id}` | `name`, `color`, `icon`, `position` |
| `POST /api/v1/labels` | `name`, `color`, `workspace_id` (a workspace id or exact name; absent or null for the default workspace; an existing label of that name in that workspace is returned with 200) |
| `PATCH /api/v1/labels/{id}` | `name` (a name another label of the workspace has, ignoring case, is 400 `invalid`), `color`, `position` |
| `POST /api/v1/tasks/{id}/comments` | `body`, `parent_id` (`mentions` is accepted and dropped: assistant comments notify nobody) |
| `POST /api/v1/reminders` | `task_id`, `kind` (`relative`, `deadline` or `absolute`, the default), `offset_minutes` (0 or less: minutes before the due time, or before 09:00 on the deadline day) or, for `absolute`, `fire_at` (Unix milliseconds on a whole minute); `fire_at` of the others is computed in your time zone. Your own reminders only, at most 10 on a task |
| `PATCH /api/v1/reminders/{id}` | `offset_minutes`, or `fire_at` of an absolute reminder (the kind never changes) |
| `DELETE /api/v1/reminders/{id}` | any of your own reminders |
| `POST /api/v1/time-entries` | `{taskId}` starts a timer (409 `timer_running` while another of yours runs, unless `stopRunning: true`, which ends it at this start), or `{taskId, startedAt, endedAt, note?}` logs a closed entry (at most 24 hours, not in the future) |
| `POST /api/v1/time-entries/stop` | stops your running entry |
| `POST /api/v1/habits/{id}/log` | `state`, `date`, `note`, `amount`, `set_amount`, `timezone`, as `log_habit` |
| `PATCH /api/v1/time-entries/{id}` | `startedAt`, `endedAt`, `note`, only for entries the same token created (403 `not_permitted` otherwise) |

These requests never reach the regular handlers: they are translated into calls of the same tool registry as the [MCP write tools](mcp.md#letting-an-assistant-make-changes) (one request is one write call) and applied in one batch through the operation log with device `agent:<token-id>`, so they show in history as "AI assistant (*token name*)", are recorded as `agent.write` in the audit log, share the token's limits with MCP (30 write calls a minute, 1,000 changed items a day; beyond that 429 `rate_limited` with `Retry-After`), and follow the same rules for end-to-end encrypted accounts. Responses have the usual REST shapes.

Refusals:

| Status | Code | When |
| --- | --- | --- |
| 403 | `writes_disabled_by_owner`, `writes_disabled_by_user` | a switch is off (recorded as a failed `agent.write`) |
| 403 | `insufficient_scope` | any other write route, or a field outside the list above (`assignee_id`, a task's `position`, restoring with `deleted_at: null`, deleting a section, label, project or time entry, …) |
| 403 | `forbidden`, `not_permitted` | the user's role in a shared project does not allow it (a viewer tracking time or writing a project's note, an editor archiving); trashing a task or changing a time entry the token did not create |
| 404 | `not_found` | unknown, deleted or invisible ids (another member's reminder included), and anything in a project [kept away from assistants](#keeping-a-project-away-from-assistants), its reminders and time entries too (indistinguishable) |
| 409 | `encryption_enabled` | readable text (title, description, name, comment, location, a time entry's note) for an end-to-end encrypted account |
| 409 | `timer_running` | starting a timer while another of yours runs, without `stopRunning: true`; `task_id` names its task when you can read it |
| 409 | `stale_ciphertext` | an [`enc:v2:` value](e2ee.md#how-it-works) whose stamp would not win over the field's current value: the change is stored at the stamp, so seal it again with a stamp after `currentTs` (in the error, or the item of a tool error) |
| 400 | `clock_skew` | an `enc:v2:` value stamped more than five minutes ahead of the server's clock (`serverTime` in the error) |
| 400 | `invalid_input`, `invalid` | a value the tool refuses (with the tool's message): a range past 24 hours, an 11th reminder on a task, a label name already taken, … |

A `location` is `{name?, address?, lat?, lon?, place_id?}` with at least one key, or `null`; `{"place_id": "<id>"}` alone copies a saved location (unknown id: 404 `not_found`). A deadline sent this way moves the task's deadline reminders, as a session's edit does.

Every other write route (tokens, settings, sync, sharing and members, invitations, project invite links, encryption keys, imports, backups, webhooks, purging, deleting projects, user administration) answers 403 `insufficient_scope`, and the list is enforced by the matched route, so a route added later stays refused until it is added on purpose.

`GET /api/v1/places` lists your saved locations (`{places:[{id, name, address, geo:{lat, lon}, position, created_at}]}`), any token scope, so a client can set a task's location by name; saved locations are written through sync.

`PUT /api/v1/places/home-assistant` keeps [Home Assistant](home-assistant.md#zones)'s zones as saved locations. Send the whole list, `{"zones":[{"id":"zone.home","name":"Home","lat":45.4642,"lon":9.19}]}` (at most 100; `id` is the zone's entity id, at most 255 characters; `name` 1 to 200 characters; `lat` and `lon` required), and the server makes your saved locations from Home Assistant match it: a new zone is added after your other locations, a renamed or moved one changes only that, a missing one is deleted (tasks keep the location as it was set), and one that comes back is restored. Locations you made are never touched. The answer is `{created, updated, removed}`; the same list again writes nothing. These locations carry `managed_by: "homeassistant"`, and the app does not let you edit or delete them. A session or a `full` token; `read` and `agent` tokens get 403 `insufficient_scope`, an invalid list 400 `invalid_input` with nothing written, and an end-to-end encrypted account 409 `encryption_enabled`.

### Keeping a project away from assistants

The owner of a project, or an admin of a shared one, can keep it and its sub-projects away from every AI assistant surface: MCP (whatever the token's scope), the agent content routes above and the in-app assistant then act as if it did not exist. Ordinary REST with a session, a `full` or an `admin` token, sync, CalDAV, feeds and the export are unaffected. It is server access state like membership: never an operation, never exported.

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/projects/{id}/agent-access` | session or `full` token, any member | `{kept_away, inherited_from}`; `inherited_from` is the nearest ancestor that is kept away, or `null` |
| PUT | `/api/v1/projects/{id}/agent-access` | session or `full` token, owner or admin of the project | `{kept_away: boolean}` → the same shape; recorded as `project.agent_access`; demo instances → 403 `demo_restricted` |

`read` and `agent` tokens get 403 `insufficient_scope`; a non-member or unknown id 404 `not_found`; an editor or viewer 403 `forbidden` on `PUT`; any other body 400 `invalid_input` naming `kept_away`. `GET /api/v1/me` carries `agent_excluded_projects`: the ids of every project you can see that is kept away, inherited ones included. A sub-project's own switch is kept when its parent's is turned off; purging the project removes it.

### Task fields

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string | |
| `description` | string | the note as **Markdown** text (headings, `**bold**`, `_italic_`, `~~strike~~`, `` `code` ``, links, `-`/`1.` lists, `- [ ]`/`- [x]` check items). Readable and writable as plain text: a write here is folded into the rich-text document by the next app that opens the note. At most 64 KB |
| `notes_doc` | string | the note as a mergeable rich-text document: `""` or `"ydoc:v1:<base64>"` (at most 256 KB). Opaque; scripts normally ignore it and use `description`. `400 invalid_input` when it is not a valid envelope. See [sync.md](sync.md#mergeable-documents) |
| `project_id` | string or null | null = Inbox |
| `parent_id` | string or null | parent task for subtasks, any depth; see [Subtasks](#subtasks) |
| `priority` | 1–4 | 1 highest, 4 default |
| `due` | `{date:"YYYY-MM-DD", time?:"HH:MM", tz?:"Area/City"}` or null | floating date by default; with `tz` (an IANA zone, only together with `time`) a zoned time, the instant at that wall time in that zone. `400 invalid_input` for a date that does not exist (`2026-02-31`), a time outside 00:00–23:59, `tz` without `time` or an unknown zone. See [sync.md](sync.md#zoned-due-values) |
| `labels` | string[] | ids of existing, non-deleted labels; replaced as a whole on PATCH |
| `estimate_minutes` | integer 1–10080 or null | duration estimate in minutes; `0`, negatives, fractions and strings are rejected. The Day and Week calendar draws a task with a due time as a block of this length. CalDAV clients read and write it as `ESTIMATED-DURATION` |
| `time_blocks` | array of `{date, time, minutes}`, at most 20 | the task's other time blocks besides the one at its due time and estimate; `minutes` 1–1440, `[]` for none. Apps keep the latest block as the due and the others in time order; completing a task in the app removes the blocks that have not started |
| `deadline` | `"YYYY-MM-DD"` or null | the day the task must be finished by, separate from the planned `due` date; a bare date that exists, so `"next friday"`, `"2026-02-30"` or a time are refused with `invalid_input`. Editing `due` never changes it |
| `start` | `"someday"`, `"YYYY-MM-DD"` or null | `someday` parks the task (out of Today, Upcoming, Anytime and the counts); a date defers it until that day. Anything else is refused with `invalid_input`. The API writes exactly what you send: unlike the app, it does not clear `due` when parking or un-park a task that gets a `due` or a `recurrence`, so a parked task with a rule stays parked (a due or deadline that has come still shows it in Today) |
| `start_time` | `"HH:MM"` or null | the wall time a dated `start` begins at: on its start day the task stays out of Today until then. Read only while `start` is a date; a time outside 00:00–23:59 is refused with `invalid_input`. The API writes exactly what you send: clearing `start` does not clear it |
| `evening` | boolean | This Evening: the task is grouped below the day's tasks in Today; it says nothing about the time |
| `span` | boolean | draw the task as a span across the days from its `start` date to its `due` date, both included ([calendar views](calendar-views.md)). Only drawing changes: `start` still defers and `due` stays the do-on date. The flag is stored whatever the dates say; it draws as a span only when `start` is a date and `due.date` is later, otherwise as a plain task. Anything but a boolean is refused with `invalid_input` |
| `day_part` | `"morning"`, `"afternoon"` or null | the [part of the day](day-parts.md) besides Evening, which stays `evening`. A task whose `evening` is true reads as Evening whatever this holds. Set a part with both fields (`morning` with `evening: false`, Evening with `day_part: null`); a body that sets `morning` or `afternoon` without `evening` gets `evening: false` added. Anything else, `"evening"` included, is refused with `invalid_input` |
| `energy` | `"deep"`, `"medium"`, `"low"`, `"minimal"` or null | the energy the task asks for ([Energy levels](method/set-up.md#energy-levels)); null when none. `minimal` is the level below Low, which each person names for themselves (`user_prefs.energy_own`, never part of the task). `POST` and `PATCH` accept the four levels, or `null` or `""` to clear; anything else is refused with `400 invalid_energy` and nothing is written. Not end-to-end encrypted, like `priority`. CalDAV serves it as `X-OPENTODO-ENERGY`, the vault as `[energy:: …]` |
| `billable` | boolean | the task is [billable](billing.md); a task of a project whose `billable` is true is billable too, whatever this holds. Anything but a boolean is refused with `invalid_input` |
| `billing_text` | string | the text for the invoice, several lines; kept when the task stops being billable. End-to-end encrypted on an encrypted account. Anything but a string is refused with `invalid_input` |
| `flow_mode` | `""`, `"parallel"` or `"sequential"` | how the task's own subtasks flow ([Subtasks one at a time](project-flows.md#subtasks-one-at-a-time)): `sequential` offers its open subtasks one at a time in list order; `""` and `parallel` all together. `POST` and `PATCH` accept the three, or `null` to clear; anything else is refused with `400 invalid_input` and nothing is written. Not end-to-end encrypted |
| `sector` | `"2026-W45"`, `"2026-11"`, `"2026-Q4"` or null | the [time sector](time-sectors.md): the ISO week, month or quarter the task is planned for without a date; null when none. A sector with no `due` takes the task out of the Inbox and Anytime and is never overdue. `POST` and `PATCH` accept a period (`YYYY-Www` with `W53` only in a year that has one, `YYYY-MM` or `YYYY-Qn`, years 2000–2999), or `null` or `""` to clear; anything else, relative words such as `this week` included, is refused with `400 invalid_input` and nothing is written. Written exactly as sent: setting a sector does not clear `due` (the app clears it in the same change), and a task with both is placed by its `due`. Not end-to-end encrypted, like `due`. CalDAV serves it as `X-OPENTODO-SECTOR`, the vault as `[sector:: …]` |
| `blocked_by` | array of task ids | the tasks this one waits for (at most 50, distinct, never its own id), in the same project sharing; a list that would make the task wait for itself, or an id of a task shared differently, is refused with `400 invalid_input` naming the id. See [Dependencies](sync.md#dependencies) |
| `recurrence` | string or null | recurrence rule, e.g. `every 3 days after completion` (see [recurrence.md](recurrence.md)); stored in canonical form, `400 invalid_input` when it does not parse or is over 200 characters |
| `series_id` | string or null | on an occurrence record (or a detached copy made before `occurrence_date` existed): the id of its recurring series |
| `occurrence_date` | `YYYY-MM-DD` or null | on an occurrence record: the date of the occurrence it stands for, kept when the record is moved (iCalendar `RECURRENCE-ID`; OpenSpec `series-exceptions`). Written once with `series_id`; refused (`400 invalid_input`) on a task without `series_id` and when it would change. A record without it stands for its due date |
| `split_from` | object or null | on a series that continues a split one ([This and following](recurrence.md#this-and-following)): `{"series": <id>, "date": "YYYY-MM-DD"}`, the series it continues and the first date it produces occurrences on (OpenSpec `series-split`). One whole value, set when the new series is created; refused (`400 invalid_input`) on a task without a rule, with a series in another project sharing, and when it would change. Not content |
| `habit` | boolean | the recurring task is tracked as a habit: the app shows its streak and month history, computed on each device. Settable like any field; `400 invalid_input` for anything but `true` or `false`. Completing a habit through the API records a done day like any recurring task. See [recurrence.md](recurrence.md#habits) |
| `skipped` | boolean | set by the app on the occurrence record a skipped habit day writes (that record also has `series_id` and `completed_at`). Such records are returned in lists and the export like any task but are not completions: the app hides them from Completed and `completed` filters, and they never count towards `for N times` |
| `assignee_id` | string or null | account id of the assignee; see [Assignment and notifications](#assignment-and-notifications). `400 not_a_member` when it is not a member of the task's shared project (or not you, for a personal task) |
| `rotation` | array of strings | account ids of the people who [take turns](#taking-turns) on a recurring task, in order; `[]` when nobody does. `400 invalid_rotation`, `409 not_a_member` |
| `section_id` | string or null | section of the task's project; see [Sections](#sections). `400 invalid_input` for an unknown or deleted section or one of another project. Changing `project_id` without naming a section clears it |
| `origin` | object or null | where the task came from, null when unset: `{kind, provider?, id?, url?, title?}` with `kind` one of `url` (a page; needs `url`), `email` (needs `id`, the Message-ID), `issue` (needs `id`, e.g. `o/r#7` or `ENG-123`), `import` (needs `id`, the source id) `obsidian` (a note in an Obsidian vault: needs `id`, the note's vault-relative path such as `Daily/2026-10-29.md`, and `url`, see below; no `provider`) or `note` (a standalone note in this app, the task made with Make task: needs `id`, the note's id; no `url` and no `provider`). `provider` is 1–32 of `a-z`, `0-9` and `-` (`github`, `gitlab`, `jira`, `linear`, `todoist`…); `url` is `http` or `https` with a host, at most 2,048 bytes, except on an `obsidian` origin, whose `url` must be exactly `obsidian://open?vault=<vault>&file=<note>` (only those two members, once each, percent-encoded with `+` refused, `vault` 1–255 and `file` 1–1,024 characters, no fragment, no `path=`) and name the note its `id` names (`id` is `file`, with `.md` added when it has no extension; for a link to a heading or block, `file=Plan%23%5Eabc123` opens `Plan.md` at block `^abc123`, `id` may instead be the part before the first `#`); `id` at most 512 and `title` at most 500 characters; no other member. Written as one value (last writer wins, never mixed), accepted on create and PATCH (`null` clears) for `full`, `admin` and `agent` tokens; anything else is `400 invalid_input` naming `origin`. The server writes what you send: it derives nothing from the URL and never requests it (`ot add --origin-url` and the MCP tools recognise issue links on their side). Returned by every read, the export and webhook payloads; an end-to-end encrypted account holds one ciphertext string here. See [Where a task came from](capture.md#where-a-task-came-from) |
| `ical_extra` | string or null | opaque iCalendar lines a CalDAV client sent that the app does not model (alarms the reminder model cannot express, `X-` properties…); kept so calendar apps do not lose them. Display alarms become reminders instead. See [caldav.md](caldav.md#what-maps-to-what) |
| `fields` | object | custom field values keyed by field definition id, always present (`{}` when none), values included for definitions that were deleted or belong to another project. On create and PATCH, a partial object: each key is validated against the live definitions of the task's project after the write and merged into the existing values, one operation per key; `null` clears a value. `400 invalid_input` naming the id for an unknown or foreign id or a value of the wrong type; a raw `fields.<id>` key is refused. See [Custom fields](#custom-fields) |
| `position` | number | sort order inside a list: ascending, ties by id; clients move a task by writing the midpoint between its new neighbours (see [docs/sync.md](sync.md#manual-order)). On create it defaults to the creation time, so a task created without one is appended at the end of its list: the app's *Add new tasks: At the top of the list* setting applies to the app's own quick add only, never to REST, the CLI or MCP. To add a task at the top, pass a `position` smaller than that of the list's first task |
| `completed_at`, `deleted_at` | unix ms or null | |
| `completed_by` | string or null | account id of whoever completed the task; null when open or unknown (completions made before this field, imports, public links). A write that sets `completed_at` without it records you; one that clears `completed_at` clears it |
| `created_at` | unix ms | set by the server on create if missing |
| `created_by` | string or null | account id of whoever created the task, written when it is created: you, for a task created through the API; null when unknown (tasks created before this field, imports, the Obsidian vault). An occurrence record and a split series carry the series' value. It never changes: a create may send only null or your own id and a PATCH only the stored value (both ignored); anything else is `400 invalid_input` |

### Task queries

`GET /api/v1/tasks?workspace_id=<id>` selects a workspace, including its Inbox and tasks that inherit their workspace from a parent or project. An unknown or inaccessible workspace answers 404. An empty or repeated ID answers 400.

Add `include_state=true` with or without a workspace to receive `task_state` alongside `tasks`. This object has one entry per returned task ID. With `workspace_id`, `task_state` ignores dependencies in other workspaces even if the token can read them, so an otherwise ready task appears available. A project or completion filter narrows the result after the server evaluates dependencies and sequence order across the visible tasks. Requesting state therefore costs more than reading one project alone.

```json
{"workspace_id":"…","available":false,"blocked":true,"waiting_in_sequence":false,"blocks":2}
```

Here an open prerequisite blocks the task and two open tasks depend on it. A task may also be unavailable because it waits for an earlier step, starts after the user's logical today, is in Someday or has already closed. State is read-only and recomputed at request time.

`POST /api/v1/tasks/query` evaluates a filter without saving it. For example, send `{"workspace_id":"…","query":"available & p1"}` or `{"query":"blocked"}`. Omit the workspace to search every workspace the token can read. The result has `tasks` and `warnings` as for [a saved list](#a-views-tasks) with the default sort. The optional boolean `show_completed` works as on a saved list. Both reads limit names used by filters to the token's reach. Task responses omit dependencies and parent or series links outside that reach. An invalid or empty query answers 400, an unknown or inaccessible workspace answers 404 and end-to-end encryption prevents server-side filter evaluation (409). Authentication is required. A read token is enough.

### One project's items

`GET /api/v1/tasks?project_id=<id>` lists only the tasks of that project, in the order of the whole list; `include_deleted=true` works as without it. The server reads only that project's rows, so this is the fast way to list one project of a large account (about 150 ms for a 2,000-task project of a 10,000-task account, see [Performance budgets](performance.md)). Every collection whose items have a project takes it (`sections`, `fields`, `notes`, …). An empty value, or `project_id` on a collection whose items have no project (`labels`, `projects`), answers `400 invalid_input`; a project you cannot see lists nothing.

### Tasks completed in a range

`GET /api/v1/tasks` takes `completed_after` and `completed_before` to list only tasks completed at or after the first and before the second. Each is a date `YYYY-MM-DD` (midnight at the start of that day in the zone named by `timezone`, UTC by default), an RFC 3339 time, or Unix milliseconds; either may be left out. With either one, open tasks are left out. An unparseable value, an unknown `timezone`, or the parameters on another collection answer `400 invalid_input` naming the parameter.

```sh
# What I finished last week (Monday to Sunday, Zurich time)
curl -sS -H "Authorization: Bearer $T" \
  "$BASE/api/v1/tasks?completed_after=2026-10-05&completed_before=2026-10-12&timezone=Europe/Zurich" \
  | jq -r '.tasks[] | "\(.completed_at) \(.title)"'
```

### Subtasks

A task becomes a subtask by setting `parent_id` to another task's id, to any depth. On `POST /tasks` and `PATCH /tasks/{id}` the server checks the value and answers `400 invalid_input` when:

- the parent does not exist or is deleted (`parent task not found`),
- the parent is in a different project than the task — the task's `project_id` after the write, so you can set both in one request (`parent must be in the same project`),
- the parent is the task itself or one of its descendants, which would form a cycle (`parent is a descendant of the task`).

`parent_id: null` detaches a task and is always accepted. Nothing changes on a rejected request. The sync endpoint never rejects an operation for tree reasons; see `docs/sync.md` for how clients converge.

The REST API writes exactly the fields you send. The cascades the web app performs (completing a parent completes its open descendants, deleting a parent tombstones the subtree, moving a parent moves the subtree) are ordinary per-task operations issued by the client; a script that wants the same result sends one request per task. A subtask whose parent is completed, deleted or missing is shown at the top level of its project by every client, so nothing becomes unreachable.

```bash
# Add a subtask under an existing task in the same project
curl -sS "$OT/api/v1/tasks" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Book hotel","project_id":"<project-id>","parent_id":"<parent-task-id>"}'
```

### Recurring tasks

`POST` and `PATCH` store `recurrence` in canonical form (`"Every  2nd  Tuesday"` is stored as `"every 2nd tuesday"`). A `PATCH` that sets a non-null `completed_at` on an open recurring task behaves like completing it in the app:

- a completed *occurrence record* is created (id derived from the series id and the occurrence date, `series_id` and `occurrence_date` set, `recurrence: null`, other fields copied from the task after the rest of the PATCH is applied; on an encrypted account without title and notes, which the next unlocked device fills in),
- the task stays open and its `due` moves to the next occurrence that has no record (time and `tz` kept); the response is the task with the new `due`,
- when the end condition (`until` or `for N times`) is reached, the task is completed normally instead.

"Today" for catch-up and completion-relative rules is the server's local date (the container's time zone, UTC by default); the user's day start (`user_prefs.day_start`) is not applied here. The occurrence record is keyed by the occurrence's due date, never by the clock, so a completion between midnight and the day start records the same day as one made in the app; only where a completion-relative rule counts from can differ by a day in that window. Reopening a record (`completed_at: null`) turns it into an open occurrence of its date; the series is not moved back. To skip or move one occurrence, or complete a later one early, use the [occurrence routes](#one-occurrence-alone). A `PATCH` of the series changes the series only: the app's carry of a rename to moved occurrences that still had the old title is a client behaviour.

```bash
# Make a task repeat, then complete the current occurrence
curl -sS -X PATCH "$OT/api/v1/tasks/<id>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"recurrence":"every weekday","due":{"date":"2026-10-12"}}'
curl -sS -X PATCH "$OT/api/v1/tasks/<id>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"completed_at":1760264400000}'
```

### A series' dates ahead

`GET /api/v1/tasks/{id}/occurrences?from=YYYY-MM-DD&to=YYYY-MM-DD` lists a recurring task's occurrences in the inclusive range, the dates the app draws as [projected occurrences](recurrence.md#projected-occurrences), computed with the server's port of the same calculation (pinned by `web/src/lib/occurrences.vectors.json`). `from` defaults to today (the server's local date, as for completions) and `to` to 30 days after `from`; a range is at most 366 days. Every token scope that can read may call it; it writes nothing.

The answer is `{"series_id", "rule", "capped", "occurrences": [{"date", "time"?, "tz"?, "state", "record_id"?, "due"?, "series_id"}]}`: floating dates with the series' time and zone, `state` `current` for the task's own due date and `projected` for the ones after it, in date order. Each occurrence names its `series_id`: past a [split](#this-and-following) the list continues into the series that continue the task, each in its own range, at its own time. A date with an [occurrence record](#one-occurrence-alone) is listed by the date it stands for with `state` `open` (moved or edited, still to do), `done` or `skipped`, its `record_id`, the record's time, and `due` when it was moved to another day; no projection is listed on such a date. At most 31 projected dates are listed per range; `capped` is `true` when the range holds more. Only dates, never content, so an encrypted account needs nothing.

Errors: `400 invalid_input` for a malformed date, `from` after `to` or a range over 366 days; `400 not_recurring` for a task without a rule, or a completed or deleted one; `404 not_found` for a task you can't see; `401` without credentials.

```bash
curl -sS "$OT/api/v1/tasks/<id>/occurrences?from=2026-10-12&to=2026-10-18" -H "Authorization: Bearer $TOKEN"
# {"series_id":"<id>","rule":"every weekday","capped":false,"occurrences":[{"date":"2026-10-12","time":"18:00","state":"current"},{"date":"2026-10-13","time":"18:00","state":"projected"}, ...]}
```

### Away

An away period ([away](away.md)) skips the occurrences of your repeating tasks from `from` to `to` (both included, at most 90 days, past or future) and, unless `pauseReminders` is `false`, holds reminders and the email digest while it lasts:

- `POST /api/v1/away` with `{"from": "2026-11-24", "to": "2026-11-30"}` covers every repeating task of your own; `projects`, `labels` and `workspaces` (ids) narrow it to those in the projects, with the labels or in the workspaces (a workspace covers its projects' repeating tasks and those without a project). A task assigned to someone else is never covered, and one in a shared project only when its project is in `projects`. Each occurrence in the period is skipped as `…/occurrences/{date}/skip` skips it; a task that repeats after completion and is due in the period moves to the day after it. The answer is `{"away": "2026-11-24..2026-11-30 quiet", "skipped": 8}`, the stored period (`user_prefs.away`) and how many occurrences were skipped. Setting the same period again skips nothing more; a new period replaces the stored one. Today is yours: the day in your zone and with your start of day, as reminders read it. The changes are written in batches of at most 1,000 operations, the stored period in the last; when one fails, the earlier skips stay and the period is not stored, and sending it again finishes it. There is no Undo for a period set through the API.
- `DELETE /api/v1/away` clears the period (`204`). The skips stay; they are ordinary records.

The routes are ordinary task writes (`read` and `agent` tokens and tokens limited to workspaces are refused). Errors: `400 invalid_input` naming `from` or `to` for a malformed date, `from` after `to` or a period over 90 days; `400 too_large` when the period would make more than 20,000 changes, before anything is written (choose projects, labels or a workspace, or a shorter period); `404 not_found` for a project, label or workspace you can't see; `401` without credentials; `403 demo_restricted` on a demo.

### Your apps

The person's apps of the OpenTodo family ([Your apps](your-apps.md), OpenSpec change `your-apps`), for the row of icons that each of them shows.

- `GET /api/v1/apps` answers `{"apps": [{"app": "opentodo", "url": "https://todo.example.com"}, {"app": "read", "url": "https://read.example.com"}]}`. OpenTodo itself comes first, only when `OPENTODO_BASE_URL` is set; apps that the person removed are left out.
- `PUT /api/v1/apps/self` with `{"app": "read", "url": "https://read.example.com"}` adds the calling token's entry, or updates it, and answers like `GET`. `app` is 1 to 32 lower-case letters; `url` is `http` or `https`, without credentials, query or fragment, at most 500 characters. Sending the same again writes nothing. An app that the person removed stays out.
- `DELETE /api/v1/apps/self` removes the calling token's entry (`204`, also when there is none). Revoking the token does the same. For a [signed-in device](#device-sign-in) the entry belongs to the device, whose access tokens change every hour: any of them changes or removes it, and signing the device out removes it.

All three accept a token [limited to workspaces](#token-scopes). The list is `user_prefs.apps`; the server never requests the addresses. Errors: `400 invalid_input` for a bad `app` or `url`, or a list with 12 apps; `401` without credentials; `403 insufficient_scope` for a `read` or `agent` token on the two writes, `403 token_required` for a browser session, `403 demo_restricted` on a demo.

### One occurrence alone

Act on one occurrence of a recurring task as the app does ([one occurrence alone](recurrence.md#one-occurrence-alone)), through the op log:

- `POST /api/v1/tasks/{id}/occurrences/{date}/complete` (body optional: `{"completed_at": <ms>}`) completes it. On the current occurrence the series moves to its next free date (or completes at its end condition); on a later date only that occurrence's record is written and the series keeps its date. A done occurrence counts towards `for N times`.
- `POST /api/v1/tasks/{id}/occurrences/{date}/skip` skips it: a record with `completed_at` and `skipped: true`, which never counts towards `for N times`. Skipping a plain series' current occurrence moves the series on and writes no record, as in the app (the answer is then the series).
- `PATCH /api/v1/tasks/{id}/occurrences/{date}` with task fields moves (`due`) or edits it alone: an open record that keeps `occurrence_date`. On the current occurrence the series moves on, as "This occurrence only" does. `id`, `series_id`, `occurrence_date`, `recurrence`, `completed_at`, `skipped`, `deleted_at`, `created_at`, `habit` and `parent_id` are refused with `400 invalid_input`.

`{date}` is the occurrence date (`YYYY-MM-DD`, the series' floating calendar). The answer is the occurrence's record as a task. A date that already has a record updates that record. A new open record gets copies of your relative reminders of the series, firing from its own due. On an encrypted account the server cannot read the series' title, so the record it writes carries none; the next unlocked device fills it in.

The routes are ordinary task writes: a signed-in session or a `full` or `admin` token; `read` and `agent` tokens are refused with `403 insufficient_scope`. Errors: `400 not_an_occurrence` for a date the series does not produce from its current occurrence on and that has no record, a date before the current occurrence, or a series that repeats after completion; `400 not_recurring` for a task without a rule (or a completed or deleted one); `400 invalid_input` for a malformed date or field; `403 forbidden` for a viewer of the shared project; `404 not_found` for a task you can't see; `401` without credentials.

```bash
# Skip next Monday's report, then move Wednesday's session to 19:00
curl -sS -X POST "$OT/api/v1/tasks/<report>/occurrences/2026-10-19/skip" -H "Authorization: Bearer $TOKEN"
curl -sS -X PATCH "$OT/api/v1/tasks/<study>/occurrences/2026-10-14" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"due":{"date":"2026-10-14","time":"19:00"}}'
```

### This and following

`POST /api/v1/tasks/{id}/split` with `{"from": "YYYY-MM-DD", "changes": {task fields}}` changes a recurring task from one of its later occurrences on, as the app's [This and following](recurrence.md#this-and-following) does, through the op log in one batch: the task's rule ends the day before `from` (`until`), and a new series starts there with the task's fields, the changes, `split_from` naming the task and the date, the habit flag and the end condition (or the `recurrence` in `changes`). Its id is derived from the task and the date. Its `due` is the first date its rule produces from `from` on that has no occurrence record, at the task's time unless `changes.due` sets another (only the time and zone of `changes.due` are used). Your relative reminders of the task are copied to it, and the changes carry to the task's open occurrences from `from` on that still hold the previous value; done, skipped and moved ones stay as they are. The answer is the new series as a task.

`changes` may not set `id`, `series_id`, `occurrence_date`, `split_from`, `completed_at`, `completed_by`, `skipped`, `deleted_at`, `created_at` or `parent_id`. The route is an ordinary task write: a signed-in session or a `full` or `admin` token; `read` and `agent` tokens are refused with `403 insufficient_scope`. Errors: `400 not_an_occurrence` when `from` is not an occurrence date after the current one, or the rule repeats after completion; `400 not_recurring` for a task without a rule (or a completed or deleted one); `400 invalid_input` for a malformed `from`, a refused field, an invalid value or a `recurrence` that repeats after completion; `403 forbidden` for a viewer of the shared project; `404 not_found` for a task you can't see; `401` without credentials. On an encrypted account the server cannot read the task's title, so the new series carries none; the next unlocked device fills it in.

```bash
# Study moves from 18:00 to 19:00 from Wednesday the 14th on
curl -sS -X POST "$OT/api/v1/tasks/<study>/split" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"from":"2026-10-14","changes":{"due":{"date":"2026-10-14","time":"19:00"}}}'
```

### Quick-add parse

`POST /api/v1/quick-add/parse` reads one line with the grammar of the app's quick add (OpenSpec `extension-v2`), so a client without the web parser can preview and save a line the same way. Body: `{"line": "…", "url"?: "…", "today"?: "YYYY-MM-DD", "now"?: "HH:MM", "day_parts"?: true}`; `day_parts` turns the [part phrases](day-parts.md#type-it) on or off, and when it is absent the account's Day parts preference decides (`GET /api/v1/me` `day_parts`), so a client that leaves it out reads lines like the app; send `today` and `now` from the device, which wins over the server's clock (that falls back to the email digest's time zone, else UTC). `now` also sets the date: a time without a date that is already past at `now` is due the next day (`Get milk at 4pm` at 16:05 is tomorrow), so send the device's own time; `today 4pm` keeps today. The line is read in the account's interface language, then the request's `Accept-Language`, then English, with the account's date order, week start and its projects and labels (encrypted names cannot be matched).

The answer is `{title, fields, chips, unmatched, origin}`:

- `fields` holds only what the line sets, in the form `POST /api/v1/tasks` takes: `due` (`{date, time?}`), `deadline`, `start` (`"someday"`), `evening`, `day_part`, `energy` (only with Energy levels on), `project_id`, `priority`, `estimate_minutes`, `recurrence`; plus `labels` as `[{id?, name}]` (no `id` for a label that does not exist yet: create it with `POST /api/v1/labels` first), `spent_minutes` (post one closed time entry ending now) and `reminders`, each `{kind: "relative", offset_minutes}` or `{kind: "absolute", date, time}` (a floating moment the client turns into `fire_at` in its own zone), to post with `POST /api/v1/reminders` once the task exists; and `links`, the `http` and `https` URLs the line names in order (at most five, sentence punctuation left out), to attach with `POST /api/v1/tasks/{id}/attachments` `{url}` once the task exists. The links leave `title`; a line that would be left without a title keeps them as text.
- `chips` are the preview chips, `{kind, text, start, end}`, in the account's language, with a due time on the account's clock (`9:00 PM` or `21:00`; the system time format follows the account's language); `start` and `end` count UTF-16 code units of the line. Kinds: `due`, `deadline`, `evening`, `daypart`, `energy`, `someday`, `project`, `label`, `priority`, `estimate`, `recurrence`, `reminder`, `link` (its text is the link's host), `unmatched`.
- `unmatched` lists the `#name` tokens that name no project; they stay in `title`.
- `origin` is the recognised origin of `url` (an `issue` origin for a GitHub, GitLab, Jira or Linear link, else a `url` origin), or `null` without a `url`. The server makes no request to that address.

Errors: `400 invalid_input` for a body that is not an object, a missing `line`, a line over 2,000 characters or a malformed `today`/`now`; `401` without credentials; `429 rate_limited` with `Retry-After` above 60 requests a minute per account. The results are pinned to the web parser by the shared vectors in `web/src/lib/nlp/quickadd.vectors.json`, like `ot add --natural`.

### Project fields

`name` (string), `color` (string, CSS colour), `position` (number, sort order among siblings: projects with the same `parent_id`, ascending; to move a project, `PATCH` the midpoint between its new neighbours' positions, as for [tasks](sync.md#manual-order)), `archived` (boolean), `parent_id` (string or null, see [Sub-projects](#sub-projects)), `created_at`, `deleted_at`, and the project's note: `description` (Markdown) and `notes_doc` (its mergeable document), exactly as on tasks (see [Mergeable documents](sync.md#mergeable-documents)). A `PATCH` of `description` alone is folded into the document by the next device that opens the note. Editors of a shared project may write the two note fields; every other project field needs an admin or the owner.

`flow_mode` (string) is how the project's tasks flow (OpenSpec change `project-flow-modes`, guide: [Sequential projects and areas](project-flows.md)): `parallel`, `sequential` (one step at a time in list order) or `area` (an ongoing list: no progress, never without a next action). Every representation carries it, `""` when it was never set, which reads as `parallel` like any value a client does not know. REST accepts only the three values and refuses anything else with `400 invalid_input` naming `project.flow_mode`; the sync endpoint accepts any string, so a newer client's value is kept.

```sh
curl -X PATCH -H "Authorization: Bearer $T" -d '{"flow_mode":"sequential"}' $BASE/api/v1/projects/$PROJECT
# 200 {…,"flow_mode":"sequential"}
curl -X PATCH -H "Authorization: Bearer $T" -d '{"flow_mode":"serial"}' $BASE/api/v1/projects/$PROJECT
# 400 {"error":{"code":"invalid_input","message":"project.flow_mode must be parallel, sequential or area, got \"serial\""}}
```

`status` (string) is `active` or `maintenance` (OpenSpec change `project-review-cadence`, guide: [Review intervals and maintenance](review-intervals.md)). A project in maintenance is never stalled or without a next action, and its health reads Maintenance unless a deadline has passed; its tasks are unchanged. It is shared with the project's members and, like the other project fields, written by the owner and admins (`403` for editors and viewers). Every representation carries it, `active` when it was never set; a value a newer client wrote is returned as stored and reads as `active`. REST accepts only the two values on create and patch and refuses anything else with `400 invalid_input` naming `project.status`; the sync endpoint accepts any string.

```sh
curl -X PATCH -H "Authorization: Bearer $T" -d '{"status":"maintenance"}' $BASE/api/v1/projects/$PROJECT
# 200 {…,"status":"maintenance"}
curl -X PATCH -H "Authorization: Bearer $T" -d '{"status":"paused"}' $BASE/api/v1/projects/$PROJECT
# 400 {"error":{"code":"invalid_input","message":"project.status must be active or maintenance, got \"paused\""}}
```

`no_next_action` (boolean) is `true` for a project that needs no next action (OpenSpec change `loop-next-structure`, guide: [Place](method/place.md#projects-that-never-have-a-next-step)): it is never stalled or without a next action, in the app and in the weekly digest, while its tasks and health are unchanged. It is shared with the project's members and written by the owner and admins (`403` for editors and viewers). Every representation carries it, `false` when it was never set; a value that is not a boolean is refused with `400 invalid_input`. The agent tools' `update_project` accepts it and their project output carries it.

`out_of_anytime` (boolean) is `true` for a project kept out of Anytime (OpenSpec change `keep-project-out-of-anytime`, guide: [Keep a list out of Anytime](lists-out-of-anytime.md)): the app's Anytime, `list_tasks` with `view: "anytime"` and `ot list --anytime` leave out its tasks and those of its sub-projects, which are otherwise unchanged. It is the project's own value: a sub-project that follows its parent reads `false`. Roles, default and errors are those of `no_next_action`.

`reusable` and `aisles` (booleans) are the reusable-list mode (OpenSpec change `reusable-lists`, guide: [Reusable lists](reusable-lists.md)). Every representation carries both, `false` when never set; `aisles` reads `false` while `reusable` is `false`. Editors, admins and the owner may write them (`403` for viewers); anything but `true` or `false` is `400 invalid_input`.

#### Reusable lists

`POST /api/v1/tasks` takes an optional boolean `reuse` (default `false`, so existing clients see no change). With `reuse: true` and a `project_id` whose project has `reusable` on, the server looks for a live top-level task of that project whose title is the same apart from case, accents, surrounding and repeated white space and one trailing full stop:

| Match | Written | Answer |
| --- | --- | --- |
| a completed task | `completed_at: null`, `completed_by: null` through the op log | `200` with the task and `"reused": "reopened"` |
| an open task | nothing | `200` with the task and `"reused": "open"` |
| none | the task, as without `reuse` | `201` with the task |
| the account has end-to-end encryption, or the title is ciphertext | the task, as without `reuse` | `201` with the task and `"reused": "unavailable"` |

Only the reopen is written: other fields of the request (due date, labels) are not applied to a reopened task, and a subtask (`parent_id`) or a task created completed never matches. The server never sorts API items into aisle sections; send `section_id` for that. `Idempotency-Key` works as for any create: a retry replays the first answer's task. Without credentials the answer is `401`; a viewer of the project gets `403 forbidden` and nothing is reopened. `reuse` that is not a boolean is `400 invalid_input`. `ot add` sends `reuse: true` for a reusable project unless `--new` is given.

```sh
curl -X POST -H "Authorization: Bearer $T" -d '{"title":"Milk","project_id":"<groceries>","reuse":true}' $BASE/api/v1/tasks
# 200 {…,"id":"<milk>","title":"Milk","completed_at":null,"reused":"reopened"}
```

How often each person reviews a project (`review_every`: `week`, `2weeks`, `month`, `quarter` or `paused`) is a personal preference next to their review stamp. It has no REST collection: it syncs as an ordinary `project_prefs` op through `POST /api/v1/sync` (see [Sync protocol](sync.md)).

### Sub-projects

A project becomes a sub-project by setting `parent_id` to another project's id, to any depth. On `POST /projects` and `PATCH /projects/{id}` the server checks the value and answers `400 invalid_input` when:

- the parent does not exist or is deleted (`parent project not found`),
- the parent is the project itself or one of its descendants, which would form a cycle (`parent is a descendant of the project`).

`parent_id: null` moves a project to the top level and is always accepted. Nothing changes on a rejected request. The sync endpoint never rejects an operation for tree reasons; see `docs/sync.md` for how clients converge when two devices move projects into each other concurrently.

The REST API writes exactly the fields you send. The cascades the web app performs (archiving a project archives its descendants, deleting one moves its direct sub-projects to its own parent and its open tasks to the Inbox) are ordinary per-project operations issued by the client; a script that wants the same result sends one request per project. A sub-project whose parent is archived, deleted or missing is shown at the top level by every client, so nothing becomes unreachable.

```bash
# Create a sub-project, then move it to the top level
curl -sS "$OT/api/v1/projects" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Q4 launch","parent_id":"<parent-project-id>"}'
curl -sS -X PATCH "$OT/api/v1/projects/<id>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"parent_id":null}'
```

### Standalone notes

A note is a page of writing that is not a task (OpenSpec change `notes-overview`). It has `title`, `description` (the Markdown text), `project_id` (null for a personal note), `labels`, `position`, `created_at` and `deleted_at`, and `notes_doc`, the mergeable document the apps edit, which REST clients leave alone. A note lives in its project's sharing like a task: editors write it, viewers read it, and a `project_id` that would move it into another sharing is refused 400 `scope_change`. `title` is at most 500 characters, a `description` written through REST at most 20,000; `labels` and `project_id` must name live items of yours. Notes never appear in `/api/v1/tasks`, in filters, calendars or counts.

Every read of a task, a project or a note carries `body_version`, an opaque string that changes whenever its text changes, and a task or note also carries `appends`, the [appended text](#appending-to-a-note) no device has added to the document yet, oldest first: `[{id, text}]`. The text a person sees is `description` followed by each pending append, a blank line between.

**Replacing the text.** A `PATCH` that writes `description` replaces the note's text; the next device that opens it turns the Markdown into formatted content. Send `If-Match: "<body_version>"` with the version you read: when the note changed since (someone typed in it on a phone), the write is refused 409 `body_changed`, nothing is written, and the error carries the current `body_version`. A `PATCH` without `If-Match` replaces the text whatever happened, as before. A note too long for its plain text to sync holds newer text than `description` shows: a replacement is then refused 409 `note_ahead` with or without `If-Match`; edit it in the app, or append.

```sh
curl -sS -X POST "$OT/api/v1/notes" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Wi-Fi","description":"- network: home"}'
# 201 {"id":"<note>","title":"Wi-Fi","description":"- network: home","body_version":"1760000000000:server","appends":[],…}
curl -sS -X PATCH "$OT/api/v1/notes/<note>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -H 'If-Match: "1760000000000:server"' -d '{"description":"- network: office"}'
# 409 {"error":{"code":"body_changed","message":"…","body_version":"1760000050000:<device>"}} when it changed meanwhile
```

#### Pinning a note

`PUT /api/v1/notes/{id}/pin` puts a note among your pinned notes and `DELETE` takes it out; both answer 200 with the note, whose `pinned` says which, and sending the same again changes nothing. A pin is yours alone: it is an entry of your Favourites, other members of a shared project never see it, and a viewer can pin a note they may only read. `pinned` is read-only: a `POST` or `PATCH` that carries it leaves the pin as it was. A note in the Trash cannot be pinned (404 `not_found`).

#### Appending to a note

`POST /api/v1/notes/{id}/append` and `POST /api/v1/tasks/{id}/note/append` with `{"text": "<Markdown>"}` add text at the end of the note and never replace anything, so they are safe while someone edits the same note on another device. `id` (1 to 64 letters, digits, `-` or `_`) is optional: send your own to make a retry safe, the same id and text answer 200 as written, another text 409 `conflict`. Devices insert the text at the end of the formatted note on their next sync; until then reads show it in `appends`. A note holds at most 100 appends no device has added yet (409 `too_many_appends`), and its text with them at most 64 KB (400 `invalid_input`). Viewers get 403 `forbidden`.

`POST /api/v1/notes/{id}/to-task` turns a note into a task in one change: a new task with the note's title, text, project and labels, and the note in the Trash (201 with the task). The apps' Undo works on it like on any edit.

On an [end-to-end encrypted](e2ee.md) account the server holds no key: text must arrive encrypted (409 `encryption_enabled` for plaintext appends), and `to-task` needs the task id and the title and text sealed for it in the body (`{task_id, title, description, notes_doc?}`); `ot notes` does this for you after `ot encryption unlock`.

#### Daily notes

`PUT /api/v1/daily-notes/{day}` gives you the [daily note](daily-notes.md) of a day (`YYYY-MM-DD`), creating it when the day has none. Its id is derived from you and the day, as in the apps, so the route and your devices never make two notes for one day, and calling it again is safe. It answers 200 with the note when it exists, 200 when it was in the Trash and came back, and 201 when it was created: the day's date as its title, the template of your Daily notes settings filled for that day, its labels and the project for daily notes. The answer has the same shape and `body_version` as `GET /api/v1/notes/{id}`, so you can edit it with `If-Match`. A date that does not exist is 400 `invalid_input`; on an [end-to-end encrypted](e2ee.md) account a note that does not exist yet is 409 `encryption_enabled` (open the day in the app).

```sh
curl -sS -X PUT "$OT/api/v1/daily-notes/2026-11-12" -H "Authorization: Bearer $TOKEN"
# 201 {"id":"<note>","day":"2026-11-12","title":"Thursday 11/12/2026","description":"…","body_version":"…","appends":[],…}
```

### Objectives

An objective is one short line you pin to a quarter or a week while planning (OpenSpec change `plan-objectives`, see [Objectives](objectives.md)). It has `title` (one line of 1 to 140 characters), `period` (a quarter `YYYY-Qn` or an ISO week `YYYY-Www`; months are refused), `position` (order within its period), `done_at` (Unix ms, `0` while open), `created_at` and `deleted_at`. Objectives are personal: they never reach another member, and another account's id answers 404. A create needs `title` and `period`; anything invalid is 400 `invalid_input` naming the field. A period holds at most 5 open objectives: a sixth create, or a `PATCH` of `period` into a full period, is refused with 409 `too_many_objectives` and nothing is written (devices that were offline together can still end up with more; every device shows them all). `DELETE` is a tombstone. `read` tokens may list and get; `read` and `agent` tokens get 403 `insufficient_scope` on writes. On an [end-to-end encrypted](e2ee.md) account `title` is ciphertext.

```sh
curl -sS -X POST "$OT/api/v1/objectives" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Ship 1.0","period":"2026-Q4"}'
# 201 {"id":"<objective>","title":"Ship 1.0","period":"2026-Q4","position":1761638400000,"done_at":0,"created_at":1761638400000}
curl -sS "$OT/api/v1/objectives?period=2026-W44&open=true" -H "Authorization: Bearer $TOKEN"
# {"objectives":[…]}
curl -sS -X PATCH "$OT/api/v1/objectives/<objective>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"done_at":1761900000000}'
```

### People

A person is someone you keep in [People](people.md) (OpenSpec change `people`). They have no account here and OpenTodo never contacts them. A person has `name` (one line of 1 to 80 characters, required on create), `nickname`, `ways` (at most 30 `{kind, label, value}`: `kind` is `phone`, `email`, `address` or `link`, `value` 1 to 500 characters), `about`, `remember`, `dates` (at most 20 `{kind, label, date}`: `kind` is `birthday` or `other`, which needs a `label`; `date` is `YYYY-MM-DD`, or `--MM-DD` without the year), `gifts`, `circle_ids`, `heard_on` (the day you were last in touch), `every` (days between two times you want to hear from them, a whole number up to 3650: 0 for never, null for the shortest rhythm of their circles), `quiet_until` (paused: not shown in Today before that day), `lives_in` (at most 120 characters), `timezone` (an IANA name or empty), `details` (at most 30 `{label, value}`), `merged_ids` (who was merged into them), `distinct_ids` (who is somebody else, though they look the same), `archived` (out of the lists), `photo` and `cover` (their photo and the picture on top of their page: empty, or a JPEG or WebP data URL in base64 of at most 64 KiB, which the app makes small; never given to an AI app), `died_on` (`YYYY-MM-DD`, `YYYY`, `yes` when it is not known, or empty while they live; their days then stop coming round and they are never due), `pinned`, `private`, `position`, `created_at` and `deleted_at`. A circle groups them (OpenSpec change `people-in-touch`): `name` (1 to 80 characters), `color`, `every` (the days between two times you want to hear from the people in it, 0 for no rhythm), `rule` (empty, or the conditions of a circle that fills itself, see below), `position`, `created_at` and `deleted_at`. Both are personal: another account's id answers 404. Anything invalid is 400 `invalid_input` naming the field. `DELETE` is a tombstone. `read` and `agent` tokens, which AI tools hold, get 403 `insufficient_scope` on every people and circles route and an export without either; a token limited to workspaces sees none. On an [end-to-end encrypted](e2ee.md) account the name, nickname, ways, about, remember, died_on, dates, gifts, lives_in, timezone, details, photo, cover, a circle's name and rule, a tie's kind and the `how` and `what` of a day in touch are ciphertext.

A circle with a `rule` holds who meets all its conditions instead of who was put in it (OpenSpec change `people-smart`). It is a JSON object as a string of at most 2,000 bytes, such as `"{\"place\":\"Berlin\",\"quiet\":90}"`: `circle` (the id of a circle without a rule), `place` (compared with `lives_in`, without case and accents), `quiet` (at least so many days since `heard_on`, or since they were added), `open` (`any`, `waiting`, `talk`, `about`, `lent` or `borrowed`) and `birthday` (at most so many days away). Clients work out who that is, never anybody archived or dead; a condition or value they do not know finds nobody. `every` and a person's `circle_ids` have no effect on such a circle. `ot people circles` prints who is in each.

`GET /api/v1/people/{id}/reminders` lists the reminders of a person's dates (OpenSpec change `people-day-reminders`): `{"reminders":[{"label":"","days_before":7,"task_id":"…"}]}`, `label` empty for the birthday. `PUT /api/v1/people/{id}/reminders` with `{"label"?: "Wedding", "days_before": 7}` (0 to 60) sets one: the first time it creates a task due on the day that repeats every year, then it moves that task's reminder. `DELETE /api/v1/people/{id}/reminders?label=Wedding` takes it off and moves the task to the Trash. All three answer the list. A date changed with `PATCH` does not move the task; the app does that when you edit the person there. 400 `invalid_input` for a day the person does not have, 409 `encryption_enabled` on an encrypted account.

A note links to a person by holding `[name](?person=<id>)` in its `description`, as it links to other items ([Link notes, tasks and projects](note-links.md#links-in-markdown)); there is no route of its own for it, and [`ot people notes`](cli.md#people) reads your notes and lists the ones about someone.

### Sections

A section is a named, ordered container inside one project (OpenSpec change `board-view`): a heading in the list view and a column on the board. Sections are soft-deleted like everything else, live in the sharing scope of their project (editors and up may write them, viewers read them) and appear in the export, deleted ones included.

| Field | Type | Notes |
| --- | --- | --- |
| `name` | string | required, not blank |
| `project_id` | string | required on create: an existing, non-deleted project; cannot change afterwards (`400 invalid_input`) |
| `position` | number | ascending order within the project; defaults to now (last) |
| `color` | string or null | a `#rrggbb` colour shown before the name, `null` for none (the default); anything else is `400 invalid_input` |
| `icon` | string or null | a name from the icon catalogue (`web/src/ui/icons/catalogue.json`, such as `hourglass`), `null` for none (the default); an unknown name is `400 invalid_input`. Responses always carry both fields |
| `flow_mode` | string | `""` follows the project's flow (the default), `parallel` offers the section's tasks together and `sequential` one at a time (OpenSpec change `project-flow-modes`); anything else is `400 invalid_input`. Responses always carry it |
| `archived_at` | number or null | when the section was archived, Unix ms (OpenSpec change `archive-sections`): an archived section and its tasks leave the project's list and board for its "Archived sections" group, the tasks otherwise unchanged. `null` (the default) is not archived; anything but a number or null is `400 invalid_input` |
| `aisle` | string or null | the aisle an aisle section of a [reusable list](#reusable-lists) stands for: `produce`, `bakery`, `dairy`, `meat`, `frozen`, `pantry`, `drinks`, `household` or `personal`, `null` for none (the default). Anything else is `400 invalid_aisle` and nothing is written; the sync endpoint accepts any string, which clients read as none. Responses always carry it |
| `created_at` | number | set by the server when omitted |
| `deleted_at` | number or null | set by `DELETE` |

`DELETE /api/v1/sections/{id}` tombstones the section and, in the same batch, sets `section_id` to `null` on each of its open tasks, so they move to "No section". Unknown fields are refused with `400 invalid_input`; requests without credentials get `401 unauthorized`.

```sh
# Create a section, put a task in it, then move the task back to "No section"
curl -X POST -H "Authorization: Bearer $T" -d '{"name":"Doing","project_id":"<project>"}' $BASE/api/v1/sections
# 201 {"id":"…","name":"Doing","project_id":"<project>","position":1760000000000,"created_at":1760000000000,"color":null,"icon":null,"flow_mode":"","aisle":null}
curl -X PATCH -H "Authorization: Bearer $T" -d '{"section_id":"<section>"}' $BASE/api/v1/tasks/$TASK
curl -X PATCH -H "Authorization: Bearer $T" -d '{"section_id":null}' $BASE/api/v1/tasks/$TASK
curl -X POST -H "Authorization: Bearer $T" -d '{"name":"Doing","project_id":"missing"}' $BASE/api/v1/sections
# 400 {"error":{"code":"invalid_input","message":"section.project_id references unknown or deleted project \"missing\""}}
```

### Custom fields

A custom field definition gives the tasks of one project a typed value (OpenSpec change `custom-fields`, see [the guide](custom-fields.md)), the tasks of every project of one workspace (OpenSpec change `workspace-fields`), or the tasks of every project of yours (OpenSpec change `global-fields`). Definitions are soft-deleted like everything else, live in the sharing scope of their project (editors and up may write them, viewers read them) or, for a workspace or global field, in its owner's own data, and appear in the export under `fields`, deleted ones included. Tasks carry their values in the `fields` object of [Task fields](#task-fields).

| Field | Type | Notes |
| --- | --- | --- |
| `name` | string | required, not blank, at most 100 characters, unique ignoring case among the fields that apply to the project (the global ones, its workspace's, its parents' and its own); a workspace field's name is unique among the global fields, the workspace's fields and every project's own fields in it; a global field's among the global fields, the fields of every workspace you own and every project's own fields |
| `type` | string | required on create: `text`, `number`, `date`, `choice`, `choices` (multiple choice), `link` or `checkbox`; cannot change afterwards |
| `project_id` | string | on create, an existing, non-deleted project, or none for a workspace field; cannot change afterwards |
| `workspace_id` | string or null | on create without `project_id`: a workspace you own (`null` in a row is the default workspace); the field then applies to every project of that workspace, before their own fields. `"*"` makes a global field, which applies to every project of yours in every workspace, before the workspace's fields; a token limited to workspaces reads global fields and cannot change them (`token_restricted`). Giving both, or neither, is `400 invalid_input`; cannot change afterwards |
| `options` | string | a choice or multiple choice field's options, one per line (at most 50 of 100 characters); `""` for every other type (the default) |
| `position` | number | ascending order within the project; defaults to now (last) |
| `created_at` | number | set by the server when omitted |
| `deleted_at` | number or null | set by `DELETE`; the values on tasks stay, hidden by the app |

A project has at most 30 live definitions, the global ones, its workspace's and its parents' included; one more is refused with `400 invalid_input` naming the limit and the project that would pass it. Values must match their definition's type: text of at most 2,000 characters, a finite number, a date `"YYYY-MM-DD"`, one of a choice's options, one or more of a multiple choice's options as one string, one per line and each once (`"Anna\nLuca"`), an `http` or `https` link of at most 2,000 characters, or a boolean; `null` clears. Unknown fields are refused with `400 invalid_input`; requests without credentials get `401 unauthorized`.

```sh
# Define a number field, set a value on a task, then read it back
curl -X POST -H "Authorization: Bearer $T" -d '{"name":"Cost","type":"number","project_id":"<project>"}' $BASE/api/v1/fields
# 201 {"id":"<cost>","name":"Cost","type":"number","options":"","project_id":"<project>","position":1760000000000,"created_at":1760000000000}
curl -X PATCH -H "Authorization: Bearer $T" -d '{"fields":{"<cost>":120}}' $BASE/api/v1/tasks/$TASK
# 200 {…,"fields":{"<cost>":120}}
curl -X PATCH -H "Authorization: Bearer $T" -d '{"fields":{"<cost>":"cheap"}}' $BASE/api/v1/tasks/$TASK
# 400 {"error":{"code":"invalid_input","message":"task.fields: \"<cost>\" (Cost) must be a number"}}
```

### Label fields

| Field | Type | Notes |
| --- | --- | --- |
| `name` | string | required on create, must not be blank; uniqueness is advisory (the app refuses duplicates per device, the API accepts them so merges stay possible) |
| `color` | string | CSS colour; picked from the palette when omitted on create |
| `icon` | string or null | an icon name from the app's set, shown in the project's colour; null (the default) shows a colour dot. Clients that do not know the field ignore it |
| `position` | number | sidebar order; defaults to the creation time |
| `workspace_id` | string or null | the workspace the label belongs to, where it shows under Labels and in filters; null (the default) for the default workspace |
| `group_by`, `sort_by`, `sort_dir`, `row_layout` | string | the label page's display options as the app stores them (`""` reads as the default); not checked by the API |
| `manual_order` | string[] | the label page's own manual order (OpenSpec change `view-manual-order`): task ids placed by hand, at most 500 distinct ids; absent or `[]` until the app places a task; replaced as a whole on PATCH; ids are not checked |
| `created_at`, `deleted_at` | unix ms (or null) | |

Tasks reference labels by id, so renaming a label is one PATCH and never rewrites tasks. Deleting a label through the API only sets its tombstone; tasks that still carry the id keep it (the app hides ids of deleted labels), and the app's own delete additionally removes the id from every carrying task.

### View fields

A saved view is a named filter query with presentation options (OpenSpec `custom-views`). The app pins views to the sidebar and composes dashboards from them; queries are evaluated on each device, and the server checks that they parse and answers [a view's tasks](#a-views-tasks) for clients that have no evaluator of their own.

| Field | Type | Notes |
| --- | --- | --- |
| `name` | string | required on create, must not be blank |
| `query` | string | required on create for list views; must parse under the grammar in [`docs/filters.md`](filters.md), at most 4,096 characters and 64 levels of `(` and `!`; otherwise 400 with the parser's message (`view.query: Unknown term "urgent" at position 6`); may be empty for dashboards |
| `kind` | `"list"` or `"dashboard"` | default `list`; cannot be changed after creation |
| `group_by` | `"project"`, `"due"`, `"deadline"`, `"priority"`, `"label"`, `"assignee"`, `"workspace"` or `"none"` | default `project` |
| `sort_by` | `due`, `priority`, `position`, `created`, `deadline`, `title`, `urgency` or `field:<definition-id>` (canonical UUID) | default `due` (undated tasks last; tasks without a deadline last under `deadline`); `urgency` orders by the [urgency score](urgency-order.md), computed on each device and never stored |
| `sort_dir` | `"asc"` or `"desc"` | default `asc`; for `priority`, `desc` lists priority 1 first; for `urgency`, `asc` lists the most urgent first (like a rank, so a client without the order shows the view's default order, not its reverse) |
| `pinned` | boolean | shown in the sidebar's Favourites group (every view is listed in the Views group); default `false` |
| `position` | number | sidebar order; defaults to the creation time |
| `color` | string | CSS colour; default `#64748b` |
| `panels` | string[] | dashboards only: up to 6 ids of existing, non-deleted **list** views, no duplicates, never the dashboard itself; replaced as a whole on PATCH |
| `on_drop` | object or null | list views only: what a card dropped on a board column showing this view gets (OpenSpec `rule-boards`); `null` (the default) or an object with at most these keys: `add_labels` and `remove_labels` (up to 32 ids of existing, non-deleted labels each), `priority` (1–4), `due` (`"today"`, `"tomorrow"`, `"next-week"`, `"clear"` or `{"in_days": n}`, 0 to 365 days from today), `start` (`"someday"` or `"clear"`), `section` (`{"project_id":"…","section_id":"…"\|null}`, a section of that project or none) and `state` (`"complete"`, `"reopen"` or `"wont-do"`: closed as Won't do, skipping a repeating task's occurrence; reopening a task closed as Won't do clears it). Unknown keys, values outside these sets and any rule on a dashboard are refused with 400 naming the field; replaced as a whole on PATCH; every representation and the export carry it, `null` when unset |
| `layout` | `"list"` or `"board"` | list views: how the app shows the results (OpenSpec change `views-and-display`), a board being one column per group; absent until set, read as `list` |
| `row_layout` | `"line"`, `"detailed"` or `""` | one-line or detailed rows (OpenSpec change `row-layouts`); absent or `""` follows the account's choice |
| `show_completed` | boolean | list views: the app also lists completed matches, unless the query names a state itself; absent until set, read as `false` |
| `card_notes` | boolean | list views in the board layout: each card also shows the first two lines of its task's notes as plain text (OpenSpec change `board-polish`); absent until set, read as `false`; a value that is not a boolean is refused with 400 `invalid_input` |
| `undated` | `"first"`, `"last"` or `""` | `"first"` puts tasks without a date first under an order by due date, deadline or a date field, and the *No date* group first under Group by due date or deadline; absent, `""` or `"last"` keeps them last |
| `subtasks` | `"nested"` or `""` | list views in the list layout: a matching subtask is shown under its matching parent, as Today's **Nest subtasks** does; absent or `""` is the flat list |
| `manual_order` | string[] | list views: the view's own manual order (OpenSpec change `view-manual-order`), task ids placed by hand, at most 500 distinct ids; absent or `[]` until the app places a task; replaced as a whole on PATCH; ids are not checked |
| `hidden_props` | string[] | list views: row properties the app leaves out, from `date`, `project`, `labels`, `estimate`, `assignee`, `deadline`, `start`, `origin`, `energy` and `notes`, plus `+workspace` to show the task's workspace, which is off otherwise; absent until set, read as none hidden; replaced as a whole on PATCH |
| `icon` | string or null | a name from the app's icon catalogue (OpenSpec change `sidebar-polish`), shown wherever the view is listed; `null` (the default) shows the default icon of its kind. Any other value, or a value that is not a string, is refused with 400 `invalid_input` naming `view.icon`; every representation and the export carry it, `null` when unset. Sync accepts any string, so a newer catalogue stays additive |
| `created_at`, `deleted_at` | unix ms (or null) | |

A field sort is stored as `field:<definition-id>`, where the id is non-content metadata returned by `/api/v1/fields`. The REST API accepts a canonical UUID without requiring that the definition already exists. On each device the client resolves the id to its current decrypted field name and matches same-named live definitions case-insensitively against each task's applicable definitions, including inherited parent-project fields. Renaming the selected definition keeps the sort attached to its id; deleting it falls back to the default order and keeps the id. Number values compare numerically, Date values chronologically and Text values alphabetically. Across types, Number comes before Date and Text in both directions; direction reverses values within each type. Missing and invalid values stay last in either direction. The field name is never sent in the sort value or operation log. Values outside the built-in options and canonical UUID form are rejected with 400 `invalid_input` on `POST` and `PATCH` and nothing is written. Sync accepts any string for `kind`, `group_by`, `sort_by`, `sort_dir` and `layout` so future options stay additive; clients show their default for an unknown value (see `docs/sync.md`, Saved views). Deleting a view sets its tombstone only; dashboards that list it keep the id and the app shows a View removed placeholder in that panel. The start view each device opens on launch is a device setting and is not part of the API.

#### A view's tasks

`GET /api/v1/views/{id}/tasks` answers the tasks a list view matches now (OpenSpec change `rest-view-tasks`): `{"tasks": […], "warnings": […]}`, each task in the shape of `GET /api/v1/tasks`, in the view's `sort_by` and `sort_dir`. The server evaluates the query with the same rules as the app: only open tasks unless the query names a state (or `show_completed` is on), tasks of the view's workspace (the default workspace for a view without one), never tasks of archived projects; "today" is your logical today in the time zone your devices last reported. `warnings` names unknown labels, projects, fields and workspaces, as the app shows them; a `workspace:` term matches nothing here. Grouping is left to the client. A saved list whose workspace has been deleted or is outside the token’s reach answers 404.

```sh
curl -s -H "Authorization: Bearer $TOKEN" https://todo.example.com/api/v1/views/<view>/tasks
# 200 {"tasks":[{"id":"…","title":"Post office","due":{"date":"2026-11-18"},…}],"warnings":[]}
```

Any token scope may call it. A workspace-limited token sees only its allowed lists and tasks. A list outside that scope answers 404. Refusals: 404 `not_found` for an unknown or deleted view, 400 `invalid_input` for a dashboard (ask each of its `panels`) or a query that no longer parses, 409 `encryption_enabled` on an [end-to-end encrypted](e2ee.md) account, whose queries the server cannot read.

### Reminders and push

A reminder belongs to one task and fires at an instant (OpenSpec change `reminders`; data model in [`docs/sync.md`](sync.md#reminders), behaviour in [`docs/reminders.md`](reminders.md)).

| Field | Type | Notes |
| --- | --- | --- |
| `task_id` | string | required on create; must name an existing, non-deleted task |
| `kind` | `"relative"`, `"absolute"`, `"deadline"`, `"arrive"` or `"leave"` | default `absolute`; `arrive` and `leave` are [location reminders](location-reminders.md) |
| `radius_m` | integer or null | location reminders only, and required for them: metres from 100 to 5000 around the task's location |
| `offset_minutes` | integer or null | relative: minutes from the task's due time; deadline: minutes from 09:00 on the task's deadline; negative = before (−525600…525600) |
| `fire_at` | unix ms or null | absolute: required. Relative: computed by the server from the task's due date when omitted (09:00 for a date-only due, in the zone offset the user's devices last reported, UTC until then; a zoned due in its own zone); null while the task has no due date. Deadline: computed the same way from 09:00 on the task's deadline; null while it has none |
| `delivered_at` | unix ms or null | written by the server when it pushed the reminder |
| `dismissed_at`, `created_at`, `deleted_at` | unix ms (or null) | |

`PATCH /api/v1/tasks/{id}` that changes `due` (including completing a recurring task, which moves the series) recomputes `fire_at` of the task's relative reminders in the same batch, with the same timestamp as the due op. A change to `deadline` does the same for the task's deadline reminders; `due` edits never move them.

**Location reminders** (OpenSpec change `location-reminders`) have `kind` `arrive` or `leave`, a `radius_m` and never a `fire_at` or an offset. They fire only on a phone running the OpenTodo app with location reminders on; the server never evaluates, pushes or dismisses them, and no position ever reaches it. On `POST` and `PATCH` these are refused with 400 `invalid_input` and nothing is written: a missing or out-of-range `radius_m` (100 to 5000) on a location kind, a `fire_at` or `offset_minutes` on one, and a `radius_m` on any other kind. A `PATCH` that changes the kind clears what the new kind does not have (the radius, or the firing time and offset). The usual rules apply: 401 without credentials, 403 `insufficient_scope` for a `read` token, and reminders are personal, so a viewer of a shared project keeps their own.

```bash
curl -s -X POST "$OT/api/v1/reminders" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"task_id": "8c2a41f0", "kind": "arrive", "radius_m": 200}'
# 201 {"id": "…", "task_id": "8c2a41f0", "kind": "arrive", "radius_m": 200, "fire_at": null, …}
```

**Push subscriptions** are per device and outside the op log and the export. `POST /api/v1/push/subscriptions` takes the browser's `PushSubscription.toJSON()` plus the device id:

```json
{"deviceId": "8c1f…", "endpoint": "https://fcm.googleapis.com/fcm/send/…",
 "keys": {"p256dh": "BCVx…", "auth": "BTBZ…"}, "includeContent": false}
```

It answers 201 `{"subscription": {"id", "deviceId", "includeContent", "notify", "createdAt", "lastOkAt", "lastError", "failures", "needsRenewal"}}`; the endpoint and keys are never returned. `notify` is the device's push categories, `{reminder, assigned, mentioned, unblocked, status, page, routine}`, named as the [delivery channels' events](notification-channels.md); a new device gets `reminder` only. Posting `notify` sets `assigned` and `status` as posted and every other category it names; one left out keeps its stored value, and a request without `notify` keeps them all. Every push's payload says its category in `type` (`test` for a test push). Posting again for the same device replaces its subscription (200). A body without an `https` endpoint URL, an uncompressed P-256 `p256dh` key or a 16-byte `auth` secret is rejected with 400 `invalid_input`. A subscription created with a browser session is deleted when that session signs out or is revoked; the push service answering 404/410 deletes it as well, and `needsRenewal` turns true after 5 consecutive failed sends. After 20 consecutive failed sends and a day without a delivery (since the last success, or since it was registered) the server stops sending to it; posting it again from the device ("Re-enable") starts it afresh. An account keeps at most 20 subscriptions: registering a new device beyond that replaces the one registered least recently. Reminders are sent for up to 8 accounts at a time, and one account's sends take at most 20 seconds per pass; what is left is sent on another pass 30 seconds later while the reminder is less than an hour overdue. With `OPENTODO_PUSH=off` every `/api/v1/push/` route answers 404 `not_found`.

**Test push.** `POST /api/v1/push/test` with `{"deviceId": "…"}` sends one real push to the caller's subscription for that device, through the same encryption, VAPID signature and push service as a reminder, and records it in the subscription's delivery status (`lastOkAt`, `failures`, removal when gone). The payload is `{"type":"test","testId":"…","sentAt":…}` and carries no task data; the service worker always shows it as a system notification and reports receipt to the open page. A push-service outcome is a successful diagnostic, so it answers 200:

```json
{"outcome": "sent", "testId": "Zk3q…", "subscription": {"id": "…", "lastOkAt": 1760000000000, "failures": 0, …}}
{"outcome": "no_subscription", "subscription": null}
{"outcome": "gone", "subscription": null}
{"outcome": "failed", "status": 500, "error": "push service answered 500", "subscription": {…, "failures": 1}}
```

An iPhone registered with the [push relay](push-relay.md) has no subscription of its own: the test sends it one `due` wake, under the relay's limits, and answers `{"outcome": "relay", "relay": "sent"}`, or `limited`, `gone` (register again), `renew` (register again) or `failed` instead of `sent`.

`gone` means the push service reported the subscription expired and the server removed it; enable notifications again on that device. `failed` without `status` means the push service could not be reached. Errors: 400 `bad_request` without `deviceId`, 401 `unauthorized`, 403 `insufficient_scope` for read and agent tokens, 429 `rate_limited` after 5 tests per account in 10 minutes (counted before anything is sent), 404 `not_found` with `OPENTODO_PUSH=off`, 403 `demo_restricted` on a demo instance.

`POST /api/v1/sync` accepts an optional `tzOffset` (minutes east of UTC, −840…840): the device's zone, used for the REST recomputation above. With it, an optional `tz` names the zone (IANA, such as `Europe/Rome`): the server keeps the name while its offset matches `tzOffset`, and then gives each date its own season's offset.

#### Default reminders

Your [default reminders](default-reminders.md) are two `user_prefs` fields, written like any preference through `POST /api/v1/sync` (entity `user_prefs`, id `"me"`): `reminder_default_timed` for tasks with a time and `reminder_default_dated` for tasks with a date only. Each is the offset in minutes from the due time as a decimal string (`"-30"`, `"0"`, `"-1440"`; a date-only due counts from 09:00), or `""` for none. An empty, malformed or out-of-range value (beyond ±525600) reads as none.

`POST /api/v1/tasks` and `PATCH /api/v1/tasks/{id}` take the optional query parameter `default_reminder=true|false` (default `false`, so scripts, n8n and Home Assistant behave as before). With `true`, a write that gives a task without a due date a due date adds one relative reminder with your default for that kind of due, in the same batch and with the same timestamp as the due op; its `fire_at` uses the zone your devices last reported. Nothing is added when the task is completed, deleted or a habit, already has a live relative reminder, or already had its default reminder (live or deleted). The reminder's id is derived from your account and the task, so it is added at most once per task. When a write switches the due between a date only and a time and the default reminder still has the old default's offset, it takes the other default. Any other value of the parameter answers **400 `invalid_input`** and writes nothing; the routes keep their policies (401 without credentials, 403 `insufficient_scope` for `read` tokens). `ot add`, `ot edit` and the browser extension send the parameter. With an `agent` token the [agent write tools](#agent-tokens) always apply your defaults, whatever the parameter says. CalDAV writes, calendar sync, issue import, the importer, the Markdown vault, automation rules and email capture never add one.

```sh
curl -s -X POST "$OT/api/v1/tasks?default_reminder=true" -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"Dentist","due":{"date":"2026-11-06","time":"09:00"}}'
```

### Invitations

Invitations let the owner admit one person with one single-use, expiring link while sign-up stays closed. Accounts with the `owner` or `admin` role may create, list or revoke them; a member gets 403 `forbidden`. Invitations always admit a `member`. Invitations are server-side account data: they are never written to the op log and never sync to devices.

**Create** — `POST /api/v1/invitations` with an optional body:

| Field | Type | Notes |
| --- | --- | --- |
| `email` | string | Bind the invitation to one address (matched case-insensitively at acceptance) |
| `expiresInHours` | integer 1–720 | Default 168 (seven days) |

Response (201):

```json
{
  "invitation": {
    "id": "…", "status": "pending", "email": "friend@example.com", "role": "member",
    "createdBy": "<owner id>", "createdByName": "Owner",
    "createdAt": 1760000000000, "expiresAt": 1760604800000,
    "acceptedAt": null, "acceptedBy": null, "revokedAt": null
  },
  "link": "https://todo.example.com/invite/oti_…"
}
```

The `link` contains the secret and is returned exactly once; the server stores only a hash. The link uses `OPENTODO_BASE_URL` when set, otherwise the request's origin (`X-Forwarded-Host` / `X-Forwarded-Proto` only from an address in `OPENTODO_TRUSTED_PROXIES`). A link sent by email (`send: true`) always uses `OPENTODO_BASE_URL`; without it the answer is 409 `base_url_required` and nothing is created. Bad input (`expiresInHours` outside 1–720, a malformed `email`) is a 400 `invalid_input`. Creation is limited to 20 per hour per account (429 `rate_limited`).

**List** — `GET /api/v1/invitations` → `{invitations: [...]}` with the same shape as above, newest first. `status` is one of `pending`, `accepted`, `expired`, `revoked`; an accepted entry carries `acceptedBy: {id, email, name}`. Secrets and links never appear in the list.

**Revoke** — `DELETE /api/v1/invitations/{id}` → 204. An already accepted invitation answers 409 `invitation_spent`; an unknown id 404 `not_found`. Revoking an invitation that is already revoked or expired is a no-op 204.

**Preview** — `GET /api/v1/invitations/{token}` needs no authentication and returns `{inviterName, email, expiresAt}` (`email` is `null` for an open invitation). Unknown, expired, revoked and accepted tokens all return the same 404 `invitation_invalid`. Rate limited per client IP like sign-in.

**Accept** — `POST /api/v1/auth/register` with `invitation` set to the secret:

```bash
curl -sS "$OT/api/v1/auth/register" -H 'Content-Type: application/json' \
  -d '{"email":"friend@example.com","name":"Friend","password":"a long passphrase","invitation":"oti_…"}'
```

Creates a `member` account and starts a session even when `OPENTODO_ALLOW_SIGNUP` is false. The invitation is spent in the same transaction, so it can create at most one account; a second use returns 404 `invitation_invalid`. Errors: 403 `invitation_email_mismatch` when the invitation is bound to another address, 409 `email_taken`, 400 `invalid_input` for the password policy. In every error case the invitation stays pending.

### Profile

Every user changes their own name, email and picture. Profile data is server-side account data: never written to the op log, never synced. Members of shared projects see changes on their next sync. Changes are recorded as `account.name_changed`, `account.email_change_requested`, `account.email_changed` and `account.avatar_changed`, never with a name, an address or a picture.

**Read** — `GET /api/v1/me/profile` → `{"user": {…}, "avatarVersion": 2, "pendingEmail": "new@example.com", "emailManagedBy": "https://id.example.com", "emailByLink": true, "emailVerified": true}`. `avatarVersion` is 0 without a picture. `pendingEmail` is set while a change waits for its link. `emailManagedBy` names the provider of an account that signs in only through single sign-on, which can't change its email here. `emailByLink` says whether a change waits for a link. `emailVerified` says whether the address was confirmed by a link sent to it. Every route below answers the same document.

**Name** — `PATCH /api/v1/me/profile` with `{"name": "Raffaele"}`: 1 to 80 characters after trimming, no control characters (400 `invalid_input` otherwise). A session or a `full` token; refused on the demo.

**Email** — `POST /api/v1/me/email` with `{"email": "new@example.com"}`, from a session confirmed in the last ten minutes (403 `reauth_required`). With outgoing email and `OPENTODO_BASE_URL`, the address becomes pending, a 24-hour link `/confirm-email/<token>` goes to it and a notice goes to the old address. A newer request replaces the pending one, and `DELETE /api/v1/me/email` cancels it. While the address is not verified, a request with the current address sends the link to it, without a notice, and opening it marks the address verified; with a verified address the same request is refused (400 `invalid_input`). Without outgoing email the change applies at once. The link's page calls `POST /api/v1/me/email/confirm` with `{"token": "…"}` from the same account: another account gets 403 `forbidden`, and an unknown, used or expired token gets 400 `invalid_token`. Other errors: 409 `email_taken`, 400 `invalid_input`, 403 `forbidden` (single sign-on only), 429 `rate_limited` (5 an hour), 502 `email_failed` (nothing changed). Sessions stay signed in.

**Picture** — `PUT /api/v1/me/avatar` with a 256×256 PNG or JPEG body of at most 512 KB (413 `too_large`; anything else is 400 `invalid_input`). The server re-encodes it as JPEG, so no metadata is kept, and stores it as `<data>/avatars/<user id>.jpg`. It is included in backups and in the ZIP export as `profile/picture.jpg`. `DELETE /api/v1/me/avatar` removes it. `GET /api/v1/users/{id}/avatar?v=<avatarVersion>` serves it to the account and to members of a project it shares (404 for anyone else and for no picture), cached for a year at the current version. Member lists carry each member's `avatarVersion`.

### User administration

The owner, and admins within narrower limits, administer the accounts on the server. User administration is server-side account data: never written to the op log, never synced, and every action needs a connection. Roles:

| Action | owner | admin | member |
| --- | --- | --- | --- |
| invite, list and revoke invitations; list users | yes | yes | no |
| deactivate, reactivate, reset or delete a `member` | yes | yes | no |
| the same on an `admin` | yes | no | no |
| anything on the owner | no | no | no |
| change role (`admin` ↔ `member`), transfer ownership | yes | no | no |
| change own password | yes | yes | yes |

Checks run in this order: acting on your own account gives 409 `self_action`; a role that does not allow the action gives 403 `forbidden` (a member gets 403 on every mutating `/users` route); a target in the wrong state gives 409 `account_deactivated` or `account_active`; an unknown id gives 404 `not_found`. Every mutating `/users` route and `/me/password` is *fresh*: a cookie session must have proved its identity in the last ten minutes (`403 reauth_required`, see [Two-factor authentication](#two-factor-authentication)). They are *credential* routes too: a bearer token needs the `admin` scope (a `full` token gets `403 insufficient_scope`) and is never challenged.

**List** — `GET /api/v1/users` → oldest first, never a credential:

```json
{"users": [
  {"id": "…", "email": "owner@example.com", "name": "Owner", "role": "owner",
   "createdAt": 1760000000000, "lastLoginAt": 1760090000000, "status": "active"},
  {"id": "…", "email": "m@example.com", "name": "m", "role": "member",
   "createdAt": 1760001000000, "lastLoginAt": null, "status": "deactivated"}
]}
```

`lastLoginAt` is the last session start (password, passkey, second step or registration); it is `null` for accounts that have not signed in since the upgrade. `status` is `active` or `deactivated`.

**Role** — `PUT /api/v1/users/{id}/role` with `{"role":"admin"}` or `{"role":"member"}` → `{user}`. `owner` or an unknown value is 400 `invalid_input`; a deactivated target is 409 `account_deactivated`. The new role applies to the target's next request without signing them out.

**Deactivate / reactivate** — `POST /api/v1/users/{id}/deactivate` → `{user}`. In one transaction the account is marked deactivated, all its sessions and API tokens are deleted, and its pending invitations and unused reset links are revoked; its open `/sync/events` streams are closed at once. Its data stays on the server. A correct password for it then gets 403 `account_deactivated` at sign-in (a wrong one still gets 401 `invalid_credentials`). `POST …/reactivate` lifts the block; revoked credentials are not restored. Deactivating a deactivated account is 409 `account_deactivated`; reactivating an active one is 409 `account_active`.

**Delete** — `DELETE /api/v1/users/{id}` with `{"confirmEmail":"m@example.com"}` (compared case-insensitively; missing or different is 400 `confirmation_mismatch`) → 204. In one transaction the account, its personal ops and fields, sessions, tokens, passkeys, reset links and the invitations it created are deleted. Shared projects it owned are deleted for every member (their devices purge them on the next sync); its memberships in other people's projects end, while the edits it made there stay part of those projects. Audit events about the account are kept with an email snapshot. Irreversible: backups are the recovery path.

**Reset links** — `POST /api/v1/users/{id}/password-reset` with optional `{"expiresInHours": 1–72}` (default 24) → 201:

```json
{"expiresAt": 1760086400000, "link": "https://todo.example.com/reset/otr_…"}
```

The link is returned once (only its hash is stored) and uses the same origin rules as invitation links. Nothing is emailed; the administrator copies it. A new link revokes earlier unused ones. A deactivated target is 409 `account_deactivated`; a bad expiry 400 `invalid_input`. The owner is never a target: on the server, `opentodo reset-owner-password` prints an owner reset link (see [docs/self-hosting/docker.md](self-hosting/docker.md#recovering-owner-access)).

`GET /api/v1/password-resets/{token}` (no authentication) → `{email, expiresAt}`. `POST /api/v1/password-resets/{token}` with `{"password":"…"}` → 204: the password is replaced, the link is spent, and every session and remembered browser (`ot_trust`) of the account is deleted in one transaction, so the second factor is asked again everywhere; API tokens are kept and no session is started. To revoke tokens and app passwords as well, use `POST /api/v1/me/sign-out-everywhere` after signing in. Used, expired, revoked and unknown tokens all give the same 404 `reset_invalid`; a password under 10 characters is 400 `invalid_input` and the link stays pending. Both routes share the per-address sign-in limit (10 per minute).

**Own password** — `POST /api/v1/me/password` with `{"currentPassword":"…","newPassword":"…"}` → 204. Your other sessions are signed out, the current one stays (a bearer-token request signs out every session), API tokens are kept. A wrong current password is 403 `invalid_credentials`; a short new one 400 `invalid_input`. Limited to 10 per hour per account.

**Transfer** — `POST /api/v1/users/{id}/transfer-ownership` with `{"password":"…"}` (the owner's) → `{user}` with `role: "owner"`. In one transaction the target becomes owner and the previous owner becomes admin; the database allows only one owner. A deactivated target is 409 `account_deactivated`, your own id 409 `self_action`, a wrong password 403 `invalid_credentials`, a sender who is not (or no longer) owner 403 `forbidden`.

Mutating `/users` requests are limited to 60 per hour per acting account (429 `rate_limited`).

```bash
# Issue a reset link for a member (a script with an admin token: never challenged)
curl -sS -X POST "$OT/api/v1/users/$ID/password-reset" -H "Authorization: Bearer $TOKEN"
# 201 {"expiresAt":1760086400000,"link":"https://todo.example.com/reset/otr_…"}

curl -sS -X POST "$OT/api/v1/users/$OWNER_ID/deactivate" -H "Authorization: Bearer $TOKEN"
# 409 {"error":{"code":"self_action","message":"you cannot do this to your own account"}}
```

### Backups

Scheduled backups of the whole server (see [backups.md](backups.md)). Every route needs authentication (401 `unauthorized`) and the `owner` role (403 `forbidden` for members). Backup settings, runs and secrets are server-level data: they never sync to devices and are not part of the export.

**Settings** — `GET /api/v1/backups/settings`:

```json
{
  "settings": {
    "destination": "s3",
    "local": { "dir": "" },
    "s3": { "endpoint": "https://s3.eu-central-1.amazonaws.com", "region": "eu-central-1", "bucket": "my-backups",
            "prefix": "opentodo", "accessKey": "AKIA…", "pathStyle": false },
    "webdav": { "url": "", "username": "", "allowHttp": false },
    "schedule": { "frequency": "daily", "time": "03:00", "weekday": 0 },
    "retention": { "keepLast": 7, "maxAgeDays": 0, "keepHourly": 0, "keepDaily": 0, "keepWeekly": 0 },
    "compress": true,
    "scheduleSince": 1760000000000
  },
  "secrets": { "hasS3SecretKey": true, "hasWebdavPassword": false, "hasPassphrase": true }
}
```

| Field | Notes |
| --- | --- |
| `destination` | `local`, `s3` or `webdav` (default `local`) |
| `local.dir` | absolute path; empty means `<data>/backups` |
| `s3.*` | `endpoint` (http(s) URL), `bucket` and `accessKey` are required for `s3`; `region` defaults to `us-east-1`; `pathStyle` for MinIO, Garage and most self-hosted stores |
| `webdav.*` | `url` is required for `webdav`; plain `http://` is refused unless `allowHttp` is true (the password would travel unencrypted) |
| `schedule.frequency` | `off` (default), `hourly`, `daily`, `weekly`, in the server's time zone |
| `schedule.time` | `HH:MM`; `hourly` uses the minutes only |
| `schedule.weekday` | 0 (Sunday) … 6 (Saturday), for `weekly` |
| `retention.keepLast` | at least 1 (default 7) |
| `retention.maxAgeDays` | 0 = no age limit |
| `retention.keepHourly`, `keepDaily`, `keepWeekly` | 0 (off, default) to 1000: also keep the newest archive of each of the last N hours, days or ISO weeks that have one, in the server's time zone; an archive stays when any keep rule keeps it, and `maxAgeDays` still removes older ones |
| `compress` | gzip the archive (default true) |
| `scheduleSince` | read-only: when the current schedule was set |

**Update** — `PUT /api/v1/backups/settings` (a session or an `admin` token: it holds the destination's secrets) replaces the settings. Secrets go in an optional `secrets` object: a key that is absent keeps the stored value, an empty string removes it, any other value replaces it.

```bash
curl -sS -X PUT "$OT/api/v1/backups/settings" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{
  "settings": {"destination":"local","local":{"dir":""},"schedule":{"frequency":"daily","time":"03:00","weekday":0},
               "retention":{"keepLast":7,"maxAgeDays":0},"compress":true},
  "secrets": {"passphrase":"a long passphrase you will not forget"}
}'
```

Secrets are stored in `<data>/secrets/backup.json` (mode 0600) and are never returned: responses carry only the `has…` flags. Invalid input is a 400 `invalid_input` whose `error.field` names the setting (for example `s3.bucket` or `retention.keepLast`); the previous settings stay active.

**Status** — `GET /api/v1/backups`:

```json
{
  "enabled": true, "destination": "local", "encrypted": true,
  "schedule": { "frequency": "daily", "time": "03:00", "weekday": 0 },
  "running": null,
  "nextRunAt": 1760151600000,
  "lastRun": { "id": "…", "kind": "scheduled", "status": "succeeded", "startedAt": 1760065200000, "finishedAt": 1760065200412,
               "durationMs": 412, "bytes": 182344, "destination": "local: /data/backups",
               "archiveName": "opentodo-20261010-030000-4f1c0a9e.tar.gz.enc", "error": "" },
  "history": [ { "…": "the last 20 runs, newest first" } ]
}
```

`running` is the run in progress (or `null`); `status` is `running`, `succeeded` or `failed`; a failed run carries the destination's error in `error`. `nextRunAt` is `null` while the schedule is off. Runs are kept for 90 days.

**Run now** — `POST /api/v1/backups/run` → 202 `{"status":"started"}`; poll the status for the outcome. A request while a backup runs is a 409 `conflict` and starts nothing.

```bash
curl -sS -X POST "$OT/api/v1/backups/run" -H "Authorization: Bearer $TOKEN"
curl -sS "$OT/api/v1/backups" -H "Authorization: Bearer $TOKEN" | jq '.lastRun'
```

**Test destination** — `POST /api/v1/backups/test` writes a small `opentodo-probe-<ms>.txt` object to the saved destination and deletes it again → 200 `{"ok":true}`. A destination failure is a 502 `destination_error` whose message is the destination's own (for example `s3 put opentodo/opentodo-probe-…: 403 Forbidden AccessDenied: …`). The server contacts a remote destination only for a test, a run, the archive list or a restore.

**Download** — `GET /api/v1/export/archive` (owner, a session or an `admin` token, since the archive holds every account's credentials; a stale session gets `403 reauth_required`, a `full`, read or agent token `403 insufficient_scope`, members `403 forbidden`; refused on the demo) streams the whole server, as it is now, as one backup archive in the format `opentodo restore` and the web restore read: every account, workspace, task, note, comment, file and setting, with the sign-in data. With a backup passphrase it is encrypted with it (`application/octet-stream`, `….tar.gz.enc`), as scheduled backups are; without one it is `application/gzip`. A browser request another site started (a link, `Sec-Fetch-Mode: navigate`, a foreign `Origin` or `Sec-Fetch-Site`) gets `403 bad_origin`: the app fetches the file itself. One download runs at a time (`409 conflict`), and only with room for the database snapshot (`507 insufficient_storage`). The response carries `Cache-Control: no-store`, nothing is kept on the server, and the download is recorded as `export.requested` with format `archive` before it streams.

```bash
curl -sS -OJ "$OT/api/v1/export/archive" -H "Authorization: Bearer $ADMIN_TOKEN"
```

#### Restore from the web app

The owner can restore the whole server from a backup without shell access (see [backups.md](backups.md#restore-from-the-web-app)). The flow is *prepare* (verify and preview, nothing changes), then *confirm* (the server restarts and applies it before reopening the database). Every route below needs the owner (403 `forbidden` otherwise, before anything is read or stored) and is refused on a demo instance.

**List archives** — `GET /api/v1/backups/archives` → `{"destination": "/data/backups", "archives": [{"name": "opentodo-20261013-030000-4f1c0a9e.tar.gz.enc", "size": 182344, "createdAt": 1791860400000, "encrypted": true}]}`. Objects that are not OpenTodo archives are left out. An unreachable destination is a 502 `destination_error` naming it without credentials.

**Upload** — `POST /api/v1/backups/restore/uploads` with the archive as the raw body (`Content-Type: application/octet-stream`) → 201 with the staged restore (below). The body is streamed to `<data>/tmp/restore/<id>/`. Errors: 400 `integrity` (not an OpenTodo archive; nothing is kept), 507 `insufficient_storage` (the free space cannot hold the archive plus twice the current database and a 64 MiB margin; the partial file is removed). A reverse proxy with a small body limit answers 413 before the request arrives.

```sh
curl -sS -X POST "$OT/api/v1/backups/restore/uploads" -b cookies.txt \
  -H 'Content-Type: application/octet-stream' --data-binary @opentodo-20261010-030000-4f1c0a9e.tar.gz
```

**Prepare** — `POST /api/v1/backups/restore/prepare` with exactly one source and an optional passphrase:

```json
{"source": {"archive": "opentodo-20261013-030000-4f1c0a9e.tar.gz.enc"}, "passphrase": "only for another server's archive"}
```

`source` is `{"archive": name}` (from the list), `{"upload": id}` or `{"safetyCopy": "opentodo.db.pre-restore-20261013-030000"}` (undo). Encrypted archives are tried with the stored backup passphrase when none is given. The response is the staged restore:

```json
{"id": "3f9c…", "source": "archive", "archive": "opentodo-20261013-030000-4f1c0a9e.tar.gz.enc", "size": 182344, "encrypted": true,
 "manifest": {"appVersion": "0.4.0", "schemaVersion": 31, "createdAt": "2026-10-13T03:00:00Z", …},
 "counts": {"accounts": 2, "projects": 7, "tasks": 214, "ops": 5120},
 "verified": true, "createdAt": 1791900000000, "expiresAt": 1791901800000}
```

Errors: 422 `passphrase_required` / `passphrase_invalid`, 409 `newer_schema` (names both versions), 400 `integrity` (the failed check; staged files are removed), 400 `invalid_input` with `field: "source"` (a path or a name that is not an archive; no destination is contacted), 404 `not_found`, 502 `destination_error`, 507 `insufficient_storage`, 429 `rate_limited` (the re-authentication limit, against passphrase guessing). Only one restore is staged at a time; preparing another replaces it, and an unconfirmed one expires after 30 minutes.

**Confirm** — `POST /api/v1/backups/restore` with `{"id": "3f9c…", "confirm": "RESTORE"}` → 202 `{"status": "restarting"}`. The server shuts down gracefully, applies the restore before the database reopens (safety copy `opentodo.db.pre-restore-<ts>`, new log generation) and starts again in the same process; poll `GET /healthz`. When the server cannot start itself again (for example in a chroot without `/proc/self/exe`), the answer is 202 `{"status": "restart_required"}`: the server stops with exit status 75 and must be started again by hand or by its supervisor; the pending restore is applied on that next start. Errors: 400 `invalid_input` with `field: "confirm"`, 404 `not_found` (unknown or expired id), 409 `conflict` (a backup is running), 403 `reauth_required` (re-authenticate first) and 403 `session_required` for any API token: only a signed-in owner can restore.

**State** — `GET /api/v1/backups/restore` → `{"staged": {…} | null, "last": {"source", "archive", "actorId", "requestedAt", "finishedAt", "ok", "error"?, "safetyCopy"?} | null, "safetyCopies": [{"name", "size", "createdAt"}], "undoAvailable": true, "freeBytes": 51539607552, "uploadLimit": 51400000000}`. `freeBytes` and `uploadLimit` are -1 where the platform cannot tell. A restore that failed while applying left the previous database in place; `last.error` says why.

**Cancel** — `DELETE /api/v1/backups/restore/{id}` → 204; the staged files are removed. **Delete a safety copy** — `DELETE /api/v1/backups/restore/safety-copies/{name}` → 204 (fresh session, no API tokens; 400 `invalid_input` for a name that is not a safety copy).

### Database storage

The owner's view of the database file and of the notes compaction job (see [sync.md](sync.md#compaction) and [backups.md](backups.md#database-size-and-compaction)). `GET /api/v1/settings/storage` needs the owner (401 `unauthorized` without credentials, 403 `forbidden` for members and admins, 403 `demo_restricted` on the public demo):

```json
{
  "database_bytes": 50331648,
  "free_bytes": 3145728,
  "wal_bytes": 4120032,
  "last_compaction": {"at": 1793447000000, "ops_removed": 12400, "value_bytes_removed": 219000000, "file_bytes_reclaimed": 220200960, "more": false, "converted": false},
  "conversion": "done"
}
```

`free_bytes` is the space of free pages inside the file (reused by new writes, or returned to the file system by the next compaction). `last_compaction` is the last complete pass (`null` before the first); a pass larger than one run continues a minute later and is reported once it ends. `conversion` is the one-time switch of a database created before 0.19 to incremental vacuum: `pending` (not tried yet, or the free disk space cannot be read on this platform), `waiting_for_quiet` (operations kept arriving; it runs after ten quiet minutes, or at the next run once seven days passed), `no_space` (with `conversion_needed_bytes`, the free disk space it needs: the database size plus 10 %) or `done`. Databases created by 0.19 or later are `done` from the start.

### Audit log

The server records security-relevant events in its own database (never synced to devices, never part of `/api/v1/export`). The owner reads, filters and exports the log; every user reads their own access events. There is no route to modify or delete an event: `PATCH`/`DELETE /api/v1/audit/{id}` answer 404 `not_found`. Events are removed only by retention pruning (and addresses only by disabling address logging). The log is a hash chain, so a change made to the database outside OpenTodo shows up when it is verified (below).

**Event shape** (list, export and activity):

```json
{
  "id": 412, "ts": 1760000000000, "name": "token.created", "outcome": "success",
  "actorId": "<user id>", "actorEmail": "owner@example.com",
  "targetId": null, "targetEmail": null,
  "ip": null, "userAgent": "Mozilla/5.0 …",
  "details": { "token_id": "…", "token_name": "laptop script" },
  "hash": "9f2c…"
}
```

`actorId` is the account that acted (null for a failed sign-in); `targetId` is the account acted upon when different. `actorEmail` / `targetEmail` come from the live account, or from the email snapshot in `details.email` when the account no longer exists. `ip` is null unless the owner enabled address logging. `userAgent` is truncated to 200 bytes. `details` only ever carries the keys below: never task or project content, passwords, token or invitation secrets, one-time or recovery codes. `hash` is the event's link in the hash chain (64 hex characters), or null for an event recorded before the server had the chain.

| Event | Outcome | Actor / target | `details` keys |
| --- | --- | --- | --- |
| `login.succeeded` | success | actor = user | `email`, `method` (`password`, `register`, `passkey`, `oidc`, or a two-step method such as `password+totp`) |
| `login.failed` | failure | target = account if it exists | `email` (existing accounts only), `reason` (`wrong_password`, `unknown_account`, `rate_limited`, `unknown_passkey`, `passkey_rejected`, `passkey_counter_regression`, `deactivated`) |
| `logout` | success | actor = user | |
| `token.created`, `token.revoked` | success | actor = user | `token_id`, `token_name`; `token.created` also `token_scope` (`full`, `read`, `agent` or `admin`) |
| `agent.write` | success or failure | actor = user | `tool`, `token_id`, `token_name`, `count` (items changed; 0 on failure), `reason` on failure (`writes_disabled_by_owner`, `writes_disabled_by_user`, `rate_limited`, `encryption_enabled`, `not_found`, `forbidden`, `scope_change`, `not_permitted`, `timer_running`, `invalid`, `invalid_arguments`, …). One per MCP write tool call of an `agent` token, and one per tool a REST write of an `agent` token runs (`update_project` for a project rename, `archive_projects` for an archive, `log_time` for a logged entry); never content or entity ids |
| `relay.enabled` | success | actor = user | `relay_device_id`, `relay_device_label`. A device of an encrypted account opted in to answer AI connectors ([device relay](#device-relay)) |
| `relay.disabled` | success | actor = user | `relay_device_id`, `relay_device_label`, `reason` (`user`, `locked`, `signed_out`, `encryption_off`). Relayed calls themselves are never relay events; relayed writes are `agent.write` |
| `account.name_changed`, `account.email_change_requested`, `account.email_changed`, `account.avatar_changed` | success | actor = user | none: never the old or new name, email or picture ([profile](#profile)) |
| `app_password.created`, `app_password.revoked` | success | actor = user | `app_password_id`, `app_password_name` |
| `calendar_feed.created`, `calendar_feed.rotated`, `calendar_feed.revoked` | success | actor = user | none (the feed secret is never recorded) |
| `routine_hook.created`, `routine_hook.rotated`, `routine_hook.removed` | success | actor = user, target = routine | none (the address's secret is never recorded) |
| `email_inbox.created`, `email_inbox.rotated` | success | actor = user | (never the secret) |
| `email_inbox.updated` | success | actor = user | `setting` (`enabled` or `allowlist`), `from`, `to` (true/false, or the number of allowlist entries; never the addresses) |
| `issue_connection.created`, `issue_connection.deleted` | success | actor = user | `connection_id`, `provider` (`github`, `gitlab`, `gitea`, `jira`, `linear`, `trello`, `redmine`, `openproject`, `deck`, `azure` or `clickup`); never the host, token, filter or issue content |
| `agent_connection.created`, `agent_connection.updated`, `agent_connection.deleted` | success | actor = owner | `connection_id` (the agent account), `setting` (`card`, `token` or `enabled`); never the card address, endpoint, credential or any task text |
| `agent_delegation.closed` | success | actor = agent account | `delegation_id` (the A2A message id), `state` (the end state, `stopped` or `not_sent`); never the task's title, description or any comment |
| `issue_connection.updated` | success | actor = user | `connection_id`, `provider`, `setting`: the changed settings by name, comma-separated (`host`, `filter`, `project`, `labels`, `interval`, `name`, `enabled`, `token`), never a value. Polls and the tasks they write are not recorded |
| `contacts.read` | success | actor = user | an address book was read for import: `count`, and `connection_id` for a connected account; never a name, an address, a username or a password |
| `calendar_connection.created`, `calendar_connection.deleted` | success | actor = user | `connection_id`, `provider` (`caldav` or `google`); never the server address, username, password, token or a calendar's name |
| `calendar_connection.updated` | success | actor = user | `connection_id`, `provider`, `setting`: the changed settings by name, comma-separated (`name`, `calendars`, `options`, `enabled`, `password`, `reconnected`, `edit_events`, `assistant_edits`, `read_only`), never a value. Sync cycles and the task changes they make are not recorded |
| `calendar_event.changed` | success | actor = user | `connection_id`, `provider`, `event_action` (`updated`, `deleted` or `undone`) and, for an assistant's change, `token_id`; never a title or a time ([Calendar events](#calendar-events)) |
| `notification_channel.created`, `notification_channel.deleted` | success | actor = user | `notification_channel_id`, `channel_kind` (`ntfy`, `pushover`, `gotify`, `webhook`); never the address, topic, token, user key or signing secret |
| `notification_channel.updated` | success | actor = user | `notification_channel_id`, `channel_kind`, `setting`: the changed settings by name, comma-separated (`name`, `url`, `topic`, `events`, `include_titles`, `enabled`, `token`, `user_key`, `secret`), never a value. Messages sent are not recorded |
| `invitation.created` | success | actor = owner | `invitation_id`, `invited_email` (bound email, if any) |
| `invitation.accepted` | success | actor = new member | `invitation_id`, `email` |
| `invitation.revoked` | success | actor = owner | `invitation_id` |
| `project_invite.created` | success | actor = creator | `project_invite_id`, `shared_project_id`, `project_role`, `invited_email` (bound email, if any) |
| `project_invite.revoked` | success | actor = project owner or admin | `project_invite_id`, `shared_project_id` |
| `project_invite.accepted` | success | actor = the account that joined (new or existing), target = the link's creator | `project_invite_id`, `shared_project_id`, `project_role` |
| `workspace.created`, `workspace.renamed`, `workspace.deleted` | success | actor = owner or admin (the server owner when an account deletion removed it) | `workspace` (id; `renamed` also covers icon and colour, never a value) |
| `workspace.features_changed` | success | actor = owner or admin | `workspace` (id), `setting` (`features`), `to` (the switched ids, such as `habits=off,focus=on`) |
| `workspace.transferred` | success | actor = previous owner (the deleting owner at account deletion), target = new owner | `workspace` |
| `workspace.member_added`, `workspace.member_role_changed`, `workspace.member_removed` | success | actor = owner or admin (the member when leaving), target = member | `workspace`, `workspace_role` or `from`, `to` |
| `workspace.group_created`, `workspace.group_deleted` | success | actor = owner or admin | `workspace`, `group` (ids, never names) |
| `workspace.group_member_added`, `workspace.group_member_removed` | success | actor = owner or admin, target = member | `workspace`, `group` |
| `project.member_added` | success | actor = project owner or admin (the inviter for an accepted invitation), target = the added account | `shared_project_id`, `project_role` |
| `member_invitation.created`, `member_invitation.cancelled` | success | actor = project or workspace owner or admin, target = the invited account (none for an address without an account; `created` is recorded again, naming the account, when the address is added again after it gained one) | `member_invitation_id`, `shared_project_id` and `project_role`, or `workspace` and `workspace_role` |
| `agent.created`, `agent.renamed`, `agent.disabled`, `agent.reactivated`, `agent.deleted` | success | actor = human owner, target = agent account | *(none)* |
| `agent.workspace_access` | success | actor = human owner, target = agent account | `workspace`, `from`, `to` (`on` / `off`) |
| `agent.left_out` | success | actor = the agent's owner or a project owner or admin, target = agent account | `access_project_id`, `to` (`left_out` / `allowed`) |
| `member_invitation.accepted`, `member_invitation.declined` | success | actor = the invited account, target = the inviter | `member_invitation_id`, `shared_project_id` and `project_role`, or `workspace` and `workspace_role` |
| `project.grant_added`, `project.grant_changed`, `project.grant_removed` | success | actor = project owner or admin | `shared_project_id`, `group`, `project_role` or `from`, `to` |
| `workspace_invite.created`, `workspace_invite.revoked` | success | actor = workspace owner or admin | `workspace_invite_id`, `workspace`, `workspace_role`, `invited_email` (bound email, if any) |
| `workspace_invite.accepted` | success | actor = the account that joined, target = the link's creator | `workspace_invite_id`, `workspace`, `workspace_role` |
| `mcp_oauth.client_created` | success | actor = owner, or none for a dynamic registration | `oauth_client_id`, `token_scope`, `method` (`manual` or `dynamic`); never the secret |
| `mcp_oauth.client_deleted` | success | actor = owner | `oauth_client_id`; its grants and access tokens are gone with it |
| `mcp_oauth.granted` | success | actor = the user | `oauth_client_id`, `token_scope`; one per authorization, never a code or token. An [app sign-in](#app-sign-in) confirmed in the browser is recorded the same way, with `oauth_client_id` `opentodo-app` and `token_scope` `app`; an approved [device](#device-sign-in) with `opentodo-device`, the scope it was given, its `device_name` and `workspace_count` (0 for every workspace) |
| `mcp_oauth.revoked` | success | actor = the user | `oauth_client_id`; the grant was ended through `/oauth/revoke`, or for `opentodo-app` and `opentodo-device`, the app or device was signed out (by itself or in the sessions list), a device with its `device_name` |
| `mcp_oauth.refresh_reused` | failure | actor = the user | `oauth_client_id`; a refresh token the grant had already exchanged was presented again, so the grant and its access token were revoked (MCP clients, `opentodo-app` and `opentodo-device`, which adds its `device_name`) |
| `mcp_oauth.disconnected` | success | actor = the user | `oauth_client_id`, `method` (`connected_apps`: Disconnect in Settings; `api_token`: its access token was deleted under API tokens); the grant and its access token were ended; never a token or the client's name |
| `settings.changed` | success | actor = owner (the user for `encryption*`) | `setting` (`audit.retention_days`, `audit.log_ip`, `webhooks_allow_private`, `mfa.required`, `mcp.enabled`, `mcp.writes`, `agent.writes`, `agent.people` and `agent.instructions` (actor = the user; the instructions only as `set`, `(changed)` or empty), `caldav.enabled`, `integrations.issues`, `project_invites.members_create_accounts`, `oidc.*`, `smtp.*` (`smtp.password` only as `set` or empty), `encryption`, `encryption.keys`), `from`, `to` |
| `export.requested` | success | actor = user | `format` (`json`) |
| `audit.exported` | success | actor = owner | `format` (`ndjson`), `count` |
| `mfa.enrolled`, `mfa.disabled` | success | actor = user (or the owner, target = account) | `method` |
| `mfa.reset` | success | actor = owner (none from the command line), target = account | |
| `mfa.challenge_failed` | failure | target = account | `reason` (`wrong_code`, `wrong_recovery_code`; never the code) |
| `passkey.registered`, `passkey.deleted` | success | actor = user | `passkey_id`, `passkey_name` |
| `identity.linked`, `identity.unlinked` | success | actor = user | `provider` |
| `role.changed` | success | actor = owner, target = account | `from`, `to` (account roles, or `project.<role>` for project membership, then with `shared_project_id`) |
| `user.deactivated`, `user.reactivated` | success | actor = owner or admin, target = account | |
| `user.deleted` | success | actor = owner or admin, target = account | `email` (snapshot) |
| `password.reset_issued` | success | actor = owner or admin (none from the server shell), target = account | `reset_id` |
| `password.reset_completed` | success | actor = account | `reset_id` |
| `email.sent` | success | actor = the account that caused it (none for anonymous requests), target = recipient account when known | `email_kind` (`verify_signup`, `password_reset`, `invitation`, `project_invite`, `test`), `email` (recipient); never the link |
| `email.failed` | failure | as `email.sent` | `email_kind`, `email`, `reason` (`connect`, `tls`, `auth`, `send`, `rate_limited`, `encrypted_account`) |
| `public_link.created` | success | actor = creator | `public_link_id`, `shared_project_id`, `link_rights` (`view` or `tick`); never the secret or the name |
| `public_link.revoked` | success | actor = owner or admin of the project | `public_link_id`, `shared_project_id` |
| `project.agent_access` | success | actor = owner or admin of the project | `access_project_id`, `from`, `to` (`allowed` or `kept_away`); never the project's name |
| `task_page.published` | success | actor = publisher | `task_page_id`, `link_rights` (`view`, `reply` or `tick`); never the secret, the label or a share key |
| `task_page.revoked` | success | actor = publisher, or owner or admin of the project (also when a page is replaced by a new one) | `task_page_id` |
| `form_link.created` | success | actor = the desk's owner or admin | `form_link_id`, `link_form_id`, `shared_project_id`; never the secret, the form's name or its fields |
| `form_link.revoked` | success | actor = owner or admin (also when a link is replaced by a new one) | `form_link_id`, `link_form_id`, `shared_project_id` |
| `password.changed` | success | actor = user | |
| `sessions.revoked` | success | actor = user | `session_count`, `device_count`, `token_count`, `app_password_count`, `oauth_grant_count`: what "Sign out everywhere" ended |
| `owner.transferred` | success | actor = previous owner, target = new owner | `from` (`owner`), `to` (`admin`): the previous owner's role change |
| `backup.created` | success or failure | actor = owner for "Back up now", none for scheduled runs | `backup_id` (the run id), `reason` (`run_failed`) on failure |
| `backup.restored` | success | none after `opentodo restore`; the owner who confirmed a web restore | `backup_id` (the archive file name), recorded on the first start after the restore |
| `backup.restore_requested` | success | owner | `backup_id` (archive or safety copy name), `source` (`archive`, `upload` or `safety-copy` for an undo); recorded on the start that applies it |
| `backup.restore_failed` | failure | owner | `backup_id`, `reason` (`integrity`, `newer_schema`, `insufficient_storage`, `data_dir_in_use`, `apply_failed`); the server kept the previous database |
| `backup.safety_copy_deleted` | success | owner | `backup_id` (the safety copy file name) |

While sign-in is rate limited for an address, one `login.failed` event with reason `rate_limited` is recorded per window instead of one per refused attempt. Task and project edits are never audit events.

**List** — `GET /api/v1/audit` (owner) → `{events: [...], cursor}`, newest first. `cursor` is the id to pass as `?cursor=` for the next page, or `null` when there are no more. Query parameters, all optional:

| Parameter | Meaning |
| --- | --- |
| `name` | one event name from the table above |
| `actor`, `target` | an account id, or an email (matched case-insensitively) |
| `outcome` | `success` or `failure` |
| `from`, `to` | inclusive time bounds, Unix milliseconds or RFC 3339 |
| `cursor` | the `cursor` of the previous page |
| `limit` | page size 1–200, default 50 |

A malformed value is a 400 `invalid_input` whose message starts with the parameter name (`limit: must be between 1 and 200`).

```bash
# Failed sign-ins of the last 24 hours
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$OT/api/v1/audit?name=login.failed&from=$(( ($(date +%s) - 86400) * 1000 ))"
```

**Export** — `GET /api/v1/audit/export` (owner) with the same filters except `cursor` and `limit` → every matching event as newline-delimited JSON (`application/x-ndjson`, `Content-Disposition: attachment; filename="opentodo-audit-YYYYMMDD.ndjson"`), one event object per line, newest first. The last line is not an event but the chain head, the newest event of the whole log whatever the filters: `{"chain": {"id": 418, "hash": "…"}}`. The export records an `audit.exported` event.

**Verify** — `GET /api/v1/audit/verify` (owner) recomputes the hash chain and answers 200 whether or not it holds:

```json
{
  "ok": false, "checked": 1203, "uncovered": 0,
  "checkpoint": { "id": 7310, "hash": "…" },
  "head": { "id": 8512, "hash": "…" },
  "break": { "id": 8514, "reason": "mismatch" }
}
```

Each event's `hash` is the SHA-256, in hex, of the previous event's hash, a newline and the JSON array `[1, id, ts, name, outcome, actorId, targetId, userAgent, details]` (`details` as the stored JSON text, `null` for a missing account id). The client address is left out, so erasing addresses does not break the chain. `checkpoint` is where checking starts: the last event pruned by retention (or the newest event from before the chain), whose hash the next event chains from. `checked` counts the events checked after it, `uncovered` the kept events from before the chain, and `head` is the newest checked event. `break` is null, or the first event whose hash does not follow: `missing_hash`, or `mismatch` when the event was changed or an event before it was removed or moved. The server also checks the chain at startup and hourly after changes, and logs a broken link at error level. Removing the newest events leaves a shorter chain that still verifies; compare with a chain head kept from an earlier export to see that ([Audit log](self-hosting/docker.md#checking-the-log-for-tampering)).

**Settings** — `GET /api/v1/settings/audit` (owner) → `{"retentionDays": 90, "logIp": false}`. `PUT` the same object, both fields optional: `retentionDays` is an integer 7–3650 (otherwise 400 `invalid_input`), `logIp` turns client address logging on or off. Turning it off erases every stored address in the same transaction. Each changed value is recorded as `settings.changed`; lowering retention prunes expired events immediately, and the server also prunes at startup and whenever the oldest event passes the retention. Pruning removes events from the start of the log, in order, and stops at the first one still within the retention.

**Personal activity** — `GET /api/v1/me/activity` (any signed-in user) → `{events: [...]}`: the caller's own sign-ins, failed sign-ins against their account, sign-outs and credential and token events from the last 90 days, at most 100, newest first. Events about other accounts never appear.

### Sharing

A project owner shares a project with other accounts on the same server by exact email (OpenSpec `project-sharing`). Roles:

| Role | May |
| --- | --- |
| `viewer` | read the project and its tasks |
| `editor` | also create, edit, complete and delete tasks in the project |
| `admin` | also rename, recolour and archive the project; add, re-role and remove viewers and editors |
| `owner` | everything, including deleting the project, transferring ownership and managing admins; exactly one per project |

Every route requires a session or token. A caller who is not a member gets `404 not_found`, the same as for a project that does not exist; the member's email is looked up only after the caller's role was checked, and an address without an account gets the same answer as a stranger with one, so the routes cannot be used to probe for accounts. Labels and saved views stay personal.

```sh
# Share with an existing account you already share another project with: added at once
curl -X POST -H "Authorization: Bearer $T" -H 'Content-Type: application/json' \
  -d '{"email":"bob@example.com","role":"editor"}' $BASE/api/v1/projects/$P/members
# 201 {"projectId":"…","role":"owner","ownerId":"…","members":[{"userId":"…","name":"Alice","email":"alice@example.com","role":"owner"},
#      {"userId":"…","name":"Bob","email":"bob@example.com","role":"editor"}],"pending":[]}

# Anyone else, with or without an account: an invitation
curl -X POST … -d '{"email":"dan@example.com","role":"editor"}' $BASE/api/v1/projects/$P/members
# 202 {"pending":true}

curl -X DELETE -H "Authorization: Bearer $T" $BASE/api/v1/projects/$P/members/me    # as the owner
# 409 {"error":{"code":"owner_must_transfer","message":"the owner cannot leave the project; transfer ownership to another member first"}}

curl -X POST … -d '{"userId":"<bob>"}' $BASE/api/v1/projects/$P/transfer
# 200 membership; Bob is the owner, the previous owner an admin
```

Collections, single reads and the export include the shared projects and their tasks; a shared project carries the read-only keys `role` (yours) and `owner_id`. They are ignored when sent back in a write. REST writes are checked with the same role table as sync: a refused write answers `403 forbidden` and stores nothing. A task cannot change sharing scope: `PATCH` of `project_id` to a project shared differently (or to the Inbox from a shared project) answers `400 scope_change`; create a copy in the destination and delete the original instead, which is what the web app does.

Membership changes are recorded in the audit log as `role.changed` with `from`/`to` values such as `none` → `project.editor`.

#### Including sub-projects

Adding a person or granting a group can include the project's sub-projects with `"subprojects": true`, and removing them can with `?subprojects=true` (OpenSpec `share-sub-projects`). The server walks `parent_id` down over the projects you can see (your own and the shared projects you are a member of), follows a sub-project only when its owner can see its parent, skips deleted ones and what is below them, stops on a cycle, and reaches at most 200 sub-projects. It makes the same change on each one as if you made it there alone, all in the transaction of the project's own change, which must succeed first. A sub-project another account keeps private is never changed or named. An add never lowers a role someone already holds on a sub-project; a removal takes away only that person's direct grant (or that group's grant), never the owner, so access through another group stays. Each sub-project stays a separately shared project, and one created or moved under the project later stays private until shared. Changing a role stays per project.

The answer adds `subprojects: {changed: [{projectId}], skipped: [{projectId, reason}]}`; `reason` is `forbidden` (your role there does not allow it), `already_member` (an equal or higher role is already there), `not_in_workspace`, `project_id_conflict`, `encrypted` (an account with [encryption](e2ee.md) on cannot share a project that is not shared yet), `owner_must_transfer` (leaving a sub-project you own) or `limit` (past the first 200, in walk order; share it from a deeper project). Sub-projects with nothing to do, such as one the person is not on, are in neither list. An add that becomes an [invitation](#membership-invitations) records the sub-projects it would reach then; accepting reaches those still under the project, with the inviter's rights at that moment, and never one added since. Project invite links stay single-project. A project's `parent_id` must name a project its author can see (or none): naming a shared project you are not a member of, or another account's private project, is refused with `forbidden`. Each role change is recorded as `role.changed` with `shared_project_id`.

```sh
curl -X POST … -d '{"email":"bob@example.com","role":"editor","subprojects":true}' $BASE/api/v1/projects/$P/members
# 201 {…membership…, "subprojects":{"changed":[{"projectId":"…"},{"projectId":"…"}],"skipped":[{"projectId":"…","reason":"forbidden"}]}}
curl -X DELETE -H "Authorization: Bearer $T" "$BASE/api/v1/projects/$P/members/<bob>?subprojects=true"
# 200 {"subprojects":{"changed":[…],"skipped":[]}}
```

#### Membership invitations

Adding someone by email adds them at once only when they already share a shared project or a created workspace with you (OpenSpec `member-add-consent`). Anyone else gets an invitation and the add answers **202 `{"pending": true}`**, the same answer for an address that has no account, so nobody can find out which addresses have accounts. The invitation is listed in the member list's `pending` (owners and admins only) like any other, expires after 14 days, and at most 50 can be open per project or workspace (409 `limit_reached`). For an existing account it shows in the person's notifications (kind `member_invitation`) and, when outgoing email is on, an email names you and the role, never the project. Adding the same address again while the invitation is open updates its role; after the person declined, it answers 202 and changes nothing until the declined invitation would have expired.

The invitee lists their invitations with `GET /api/v1/me/member-invitations` and answers with `POST …/{id}/accept` or `POST …/{id}/decline`. Accepting adds the membership with the inviter as the acting member, after checking that the inviter is still active and may still grant the role on the live project or workspace; otherwise it answers 410 `invitation_stale` and the invitation is gone. These three routes need a session or a `full` or `admin` token (`read` and `agent` tokens: 403 `insufficient_scope`) and answer 403 `demo_restricted` on a demo. Owners and admins cancel an invitation with `DELETE /api/v1/projects/{id}/member-invitations/{invitationId}` (or the workspace twin). Invitations are server state, never operations or synced; the project or workspace reaches the invitee's devices with the next sync after accepting.

**Upgrading a script.** Up to 0.15, an add by email answered 201 for every existing account and 404 `user_not_found` for an unknown address. A client that adds people by email must now treat 202 as "invited, not yet a member", and must not rely on 404 to detect unknown addresses.

```sh
# The invitee
curl -H "Authorization: Bearer $T" $BASE/api/v1/me/member-invitations
# 200 {"invitations":[{"id":"…","kind":"project","targetId":"…","targetName":"Garden","role":"editor","inviterId":"…","inviterName":"Alice",…}]}
curl -X POST -H "Authorization: Bearer $T" $BASE/api/v1/me/member-invitations/$I/accept
# 200 {"kind":"project","targetId":"…","role":"editor"}
```

### Project invite links

A project's owner or admin can invite someone with a single-use link instead of an email (OpenSpec `project-invite-links`). Opening the link adds the person to the project with the link's role; it can also create their account. Links are server-side account data: never written to the op log, never synced, and every route needs a connection.

**Create** — `POST /api/v1/projects/{id}/invites` (owner or admin of the project; a *fresh* session, like invitations; `read` and `agent` tokens get 403 `insufficient_scope`):

| Field | Type | Notes |
| --- | --- | --- |
| `role` | `viewer`, `editor` or `admin` | required; `admin` only for the project's owner (an admin gets 403 `forbidden`) |
| `email` | string | Bind the link to one address (matched case-insensitively when it is used) |
| `expiresInHours` | integer 1–720 | Default 168 (seven days) |

```json
{
  "invite": {
    "id": "…", "projectId": "…", "role": "editor", "email": null,
    "createdBy": "<your id>", "createdByName": "Alice",
    "createdAt": 1760000000000, "expiresAt": 1760604800000
  },
  "link": "https://todo.example.com/invite/p/otp_…",
  "newAccounts": true
}
```

The `link` holds the secret and is returned exactly once; the server stores a hash. `newAccounts` says whether the link can create an account right now (see below). A viewer or editor gets 403 `forbidden`, a non-member 404 `not_found`; bad input is 400 `invalid_input` naming the field; 20 links per account per hour (429 `rate_limited`). An end-to-end encrypted account cannot create a link for a project it has not shared yet (409 `encryption_enabled`).

**List** — `GET /api/v1/projects/{id}/invites` → `{invites: [...]}`: the pending links of the project, newest first, same shape as above, never a secret.

**Revoke** — `DELETE /api/v1/projects/{id}/invites/{inviteId}` → 204 (any owner or admin of the project; repeating it is a no-op). An accepted link answers 409 `invitation_spent`, an unknown id 404 `not_found`.

**Preview** — `GET /api/v1/project-invites/{token}` needs no authentication:

```json
{"inviterName": "Alice", "projectName": "Home", "role": "editor", "email": null,
 "expiresAt": 1760604800000, "canCreateAccount": true}
```

`alreadyMember` (true or false) is added when the request carries a session. No ids are returned. Unknown, expired, revoked and used links, links to a deleted project, links whose creator was deactivated or can no longer grant the role (removed from the project, or no longer its owner or admin) all answer the same 404 `invitation_invalid`. Rate limited per client address together with sign-in.

**Join while signed in** — `POST /api/v1/project-invites/{token}/accept` (session or full token) → 200 `{projectId, role}`. The account becomes a member, the link is spent, and the devices of every member are woken to sync. Errors: 409 `already_member` (the link stays pending), 403 `invitation_email_mismatch`, 404 `invitation_invalid` (also when the creator lost the right since the preview, or another acceptance won).

**Join with a new account** — `POST /api/v1/auth/register` with `projectInvite`:

```bash
curl -sS "$OT/api/v1/auth/register" -H 'Content-Type: application/json' \
  -d '{"email":"dora@example.com","name":"Dora","password":"a long passphrase","projectInvite":"otp_…"}'
# 201 {"user":{…,"role":"member"},"projectId":"…","role":"editor"} + session cookie
```

The account, the membership and the spend commit in one transaction, so a link creates at most one account. A link may create an account when its creator is the server owner or an admin, when open sign-up is on, or when the owner turned on **Invite new people** (`PUT /api/v1/settings/project-invites` `{"membersCanInviteNewPeople": true}`; off by default; any signed-in account can read it with `GET`). Otherwise the answer is 403 `project_invite_not_allowed` and the person signs in with an existing account first. In SSO-only mode registration answers 403 `sso_required`; the person signs in through the provider and then joins. Other errors as for invitations (`invitation_email_mismatch`, `email_taken`, `invalid_input`); in every error case the link stays pending.

### Workspaces

A workspace is a separate room with its own projects, labels, views and people (OpenSpec `workspaces`, guide: [workspaces](workspaces.md)). Every account has one default workspace (`"default": true`, named "Personal" until renamed), which cannot be deleted, left, transferred or given members (409 `default_workspace`). Projects, labels, views and tasks without a project carry `workspace_id` (null or absent = the default workspace; a task with a project follows its project); on a shared project only the owner may change it. Workspaces, members and groups are server data, never ops; every sync response carries `workspaces` (below).

Every route needs a session or a `full` or `admin` token (`read` and `agent` tokens: 403 `insufficient_scope`); writes answer 403 `demo_restricted` on a demo. A non-member gets 404 `not_found`. Roles: `owner` (one), `admin` (adds members, manages groups and links), `member` (reads, leaves).

| Method | Path | Body → answer |
| --- | --- | --- |
| `GET` | `/api/v1/workspaces` | → `{workspaces: [workspace]}` |
| `POST` | `/api/v1/workspaces` | `{name, icon?, color?, features?}` → 201 workspace; 20 owned per account (409 `limit_reached`) |
| `GET`, `PATCH`, `DELETE` | `/api/v1/workspaces/{id}` | `PATCH {name?, icon?, color?, features?}` (owner, admin); `DELETE` (owner) → 204, 409 `workspace_not_empty` while it has projects or other members |
| `POST` | `/api/v1/workspaces/{id}/leave`, `…/transfer` | leave → 204 (the owner: 409 `owner_must_transfer`); transfer `{userId}` (owner, to a member) → 200 |
| `GET`, `POST` | `/api/v1/workspaces/{id}/members` | `POST {email, role: member\|admin}` (admins add members) → 201 when the account already shares a project or workspace with you, otherwise 202 `{pending: true}` with or without an account ([invitations](#membership-invitations)); `GET` → 200 `{members, pending?}` (`pending` for the owner and admins) |
| `DELETE` | `/api/v1/workspaces/{id}/member-invitations/{invitationId}` | cancel an open invitation (owner, admin) → 204 |
| `PATCH`, `DELETE` | `/api/v1/workspaces/{id}/members/{userId}` | `{role}`; removing a member also removes every grant they hold on the workspace's projects |
| `GET`, `POST` | `/api/v1/workspaces/{id}/groups` | `POST {name}` → 201 `{id, name, members}`; names unique ignoring case (409 `group_exists`), 50 groups |
| `PATCH`, `DELETE` | `/api/v1/workspaces/{id}/groups/{groupId}` | rename `{name}`, delete |
| `PUT`, `DELETE` | `/api/v1/workspaces/{id}/groups/{groupId}/members/{userId}` | 100 members per group; only workspace members (409 `not_in_workspace`) |

A workspace:

```json
{"id": "…", "name": "Family", "icon": "house", "color": "#3b82f6", "default": false, "role": "owner", "ownerId": "…",
 "features": {"habits": false},
 "members": [{"userId": "…", "name": "Alice", "role": "owner"}], "groups": [{"id": "…", "name": "Adults", "members": ["…"]}]}
```

**Features** (OpenSpec `workspace-feature-switches`) are the workspace's switches for `notes`, `calendar`, `habits`, `time-tracking`, `focus`, `routines`, `reviews`, `locations` and `sharing`: `false` where the owner or an admin switched one off, a missing key (and `{}`, every workspace's start) on. `PATCH {features: {"habits": false}}` merges key by key, so other keys keep their value; an unknown id or a `null` answers 400 `invalid_input` naming it. Each change is audited as `workspace.features_changed`. A switch only hides the feature in the apps for that workspace: every route, sync, the CLI, MCP, the export and CalDAV keep working on its data. The change wakes every member's devices.

Members carry names, never emails. Limits are 409 `limit_reached` naming the limit; a hosted server may lower them per tenant. An end-to-end encrypted account can create, rename and delete its workspaces and move things between them, but adding members, creating groups or links, and granting groups answer 409 `encryption_enabled`.

**A created workspace is a closed directory**: a project in it can be shared only with its members (`POST /projects/{id}/members` with anyone else: 409 `not_in_workspace`; a project invite link accepted from outside: 404 `invitation_invalid`). In the default workspace projects share by email as before. A member of a shared project who is not in its workspace sees it in their default workspace.

**Group grants** — `POST /api/v1/projects/{id}/grants` `{groupId, role, subprojects?}` → 201 member list; `PATCH …/grants/{groupId}` `{role}`; `DELETE …/grants/{groupId}` → 204 (with `?subprojects=true`, 200 `{subprojects}`; see [Sub-projects](#including-sub-projects)). The project's member rules apply (an admin grants viewer and editor), and only groups of the project's workspace (404 otherwise). A member's role is the highest of their direct grant and their groups'; the member list adds `via` (the groups a role comes from, `[]` for a direct grant) and `grants`. Changing a group changes every project it is on in the same request, without writing an op.

**Invite links** — `POST /api/v1/workspaces/{id}/invites` `{role: member|admin, email?, expiresInHours?, send?}` (owner or admin; `admin` links only by the owner) → 201 `{invite, link, newAccounts}` with a `/invite/w/otw_…` link, as [project invite links](#project-invite-links): 20 per hour, `GET …/invites` lists pending links, `DELETE …/invites/{inviteId}` revokes. `GET /api/v1/workspace-invites/{token}` (no authentication; 404 `invitation_invalid` on a demo) → `{inviterName, workspaceName, role, email, expiresAt, canCreateAccount, alreadyMember?}`; `POST …/accept` → `{workspaceId, role}` (409 `already_member`); `POST /api/v1/auth/register` with `workspaceInvite` creates the account under the project-link rule.

### Public links

A project's owner or an admin can publish the project as a list that anyone with the link can open without an account: read-only (`view`) or with checkboxes (`tick`). Links are reusable until revoked or expired, are server data (never synced, never exported) and need a connection.

**Create** — `POST /api/v1/projects/{id}/public-links` (a fresh session or a full token) with `{"rights": "tick", "name": "Grandma", "expiresInDays": 30}`: `rights` is `view` or `tick`, `name` an optional label of at most 60 characters, `layout` `list` (the default) or `board` (a column per section), `expiresInDays` 1–90 or absent for no expiry. 201:

```json
{"id": "01J…", "projectId": "…", "rights": "tick", "name": "Grandma", "layout": "list", "createdBy": "…", "createdByName": "Alice",
 "createdAt": 1760000000000, "expiresAt": null, "lastUsedAt": null, "link": "https://todo.example.com/public/grandma-otl_…"}
```

The `link` carries the secret and is returned only here; the server keeps a hash. A named link's address starts with the name in lower case, runs of other characters as one hyphen, at most 40 characters, then `-` and the secret; `{token}` below may be either form, and the name alone never opens the list. Errors: 400 `invalid_input` naming the field, 403 `forbidden` for viewers and editors, 404 `not_found` for non-members, 409 `encryption_enabled` for an unshared project of an account with end-to-end encryption, 429 `rate_limited` after 20 links an hour.

**List and revoke** — `GET` answers `{links: [...]}` with the active links (no secrets, with `lastUsedAt`); `DELETE …/public-links/{linkId}` revokes (204; 404 `not_found` for an unknown id).

**The list** — `GET /api/v1/public/{token}` needs no authentication and ignores a session cookie, so everyone gets the same answer: `projectName`, `projectColor`, `rights`, `layout` (`list` or `board`), `sections` (`id`, `name`, `position`) and `tasks` with only `id`, `title`, `due`, `priority`, `section_id`, `parent_id`, `position` and `completed_at`: open tasks and those completed in the last 24 hours. No description, notes, labels or assignee are ever included.

**Tick** — `POST /api/v1/public/{token}/tick` with `{"taskId": "…", "completed": true}` completes (or with `false` reopens) a task of the list and answers `{taskId, completed_at}`. A repeating task records the occurrence and moves to its next date, as when the API completes it. The change is an ordinary op by the link's creator from the device `public:<link-id>`: history labels it "Public link (*name*)" for the project's owner and admins and "Public link" for everyone else, and activity shows "Public link" as the actor. Errors: 403 `forbidden` on a `view` link, 404 `not_found` for a task that is not on the list, 400 `invalid_input` without `completed`.

**Unusable links** — an unknown, expired or revoked secret, a creator who was deactivated or is no longer the project's owner or admin, a deleted or archived project, or an unshared project whose creator turned on encryption all answer the same 404 `link_invalid`. The link is not deleted: unarchiving the project or restoring the role makes it work again. Devices cannot send ops with a `public:` device (400 `invalid_op`).

**Limits and headers** — per link 120 reads and 60 ticks a minute, per client address 120 public requests a minute; an unknown secret counts against the sign-in window (10 a minute per address). Public responses and the `/public/…` page carry `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store`, and the request log never shows the secret.

### Assignment and notifications

A task's `assignee_id` (OpenSpec `task-assignment`) is an ordinary task field: set it with `POST /api/v1/tasks` or `PATCH /api/v1/tasks/{id}`, clear it with `null`. In a shared project the assignee must be a current member; for a task in your Inbox or an unshared project it must be you. Viewers cannot assign (`403 forbidden`, like any write). A refused assignment answers `400 not_a_member` and stores nothing; the sync endpoint refuses the same operation individually with `rejected: [{"id":"…","reason":"not_a_member"}]`.

When a member leaves or is removed, or their account is deleted, the server clears `assignee_id` on every task of that project assigned to them with operations of its own (device `server:<boot id>`), so every member's devices see the tasks unassigned after their next sync.

#### Taking turns

`rotation` (OpenSpec `chore-rotation`) lists the people who take turns on a recurring task, in order, at most 20 different account ids. Set it with `PATCH /api/v1/tasks/{id}` (or `POST /api/v1/tasks`) under the same rules as the assignee (viewers get `403 forbidden`, no credentials `401 unauthorized`); `[]` clears it. A non-empty list is refused with `400 invalid_rotation` when it holds duplicates or more than 20 ids, or when the task has no recurrence, is a subtask or is in a project with fewer than two members; one that names someone who is not a member of the task's project is refused with `409 not_a_member`. On the sync endpoint the same operation is refused individually with reason `not_a_member`; a list kept on a task that stops qualifying is stored but does nothing.

Completing the task (`PATCH` with `completed_at`, CalDAV, the MCP tools, automation rules, the app) records the occurrence as usual and assigns the series to the next person: the one after the current assignee among the list's current members, wrapping around, or the first of them when the current assignee is not in the list. A write that sets `assignee_id` itself keeps that value. Skipping, detaching and reopening don't rotate. The new assignee's notification has `"turn": true` in its payload. When a member leaves, the server removes them from every `rotation` in the project and, if it was their turn, assigns the next remaining person instead of clearing the assignee.

```sh
curl -X PATCH -H "Authorization: Bearer $T" -d '{"rotation":["<alice>","<bob>","<carol>"]}' $BASE/api/v1/tasks/$BINS
# 200 task with "rotation":["<alice>","<bob>","<carol>"]
curl -X PATCH -H "Authorization: Bearer $T" -d '{"completed_at":1760000000000}' $BASE/api/v1/tasks/$BINS
# 200 task due next Monday with "assignee_id":"<bob>"
```

Assigning a task to someone other than yourself creates an in-app notification for the assignee. Notifications are server-side account data: they are not part of the op log or the export. Read notifications older than 90 days are removed when the server starts and then once a day. Both routes require a session or token (`401 unauthorized`).

| Method & path | Purpose |
| --- | --- |
| `GET /api/v1/notifications` | your notifications, newest first (at most 200), and the unread count |
| `POST /api/v1/notifications/{id}/read` | mark one of yours read (idempotent); `204`, or `404 not_found` for an unknown id or another account's notification |

```sh
curl -X PATCH -H "Authorization: Bearer $T" -d '{"assignee_id":"<bob>"}' $BASE/api/v1/tasks/$TASK
# 200 task with "assignee_id":"<bob>"

curl -X PATCH … -d '{"assignee_id":"<carol, not a member>"}' $BASE/api/v1/tasks/$TASK
# 400 {"error":{"code":"not_a_member","message":"task.assignee_id: the assignee must be a member of the task's project (or yourself for a personal task)"}}

curl -H "Authorization: Bearer $BOB" $BASE/api/v1/notifications
# 200 {"notifications":[{"id":"…","kind":"assigned","payload":{"assigneeId":"<bob>","actorId":"<alice>",
#        "actorName":"Alice","taskId":"<task>","taskTitle":"Milk","projectId":"<p>","projectName":"Home",
#        "at":1760000000000},"createdAt":1760000000000,"readAt":null}],
#      "unread":1}

curl -X POST -H "Authorization: Bearer $BOB" $BASE/api/v1/notifications/$N/read
# 204
```

`projectId` and `projectName` are omitted for a task in the Inbox.

### Trash and history

Deleting (`DELETE /api/v1/{tasks|projects}/{id}`) is a tombstone: the item goes to the Trash and can be restored by writing `deleted_at: null` (`PATCH` accepts deleted items). Deleting a project leaves its tasks' `project_id` alone; clients hide those tasks until the project is restored or purged.

History is read from the operation log. Each change set groups the field writes made at one timestamp by one device (`server:<boot id>` for REST writes, `server` for those stored by older releases, `caldav:<id>` for calendar apps, `agent:<token-id>` for AI assistants); a change set written by an AI assistant also carries `device_label`: `"AI assistant (<token name>)"` when you own the token and it still exists, `"AI assistant"` otherwise. `from` is the previous value in timestamp order, and `lost: true` marks a write that arrived after a newer one and never became the stored value. Members of a shared project see the history of its tasks; nobody sees another account's personal items (404 `not_found`, as for unknown ids and purged items). Restoring an old value is an ordinary write, so it appears in the history too.

```sh
curl -sS "$OT/api/v1/tasks/$ID/history" -H "Authorization: Bearer $TOKEN"
# 200 {"entity":"task","id":"…","more":false,"changeSets":[
#   {"ts":1760090000000,"device":"3c54…","userId":"…","changes":[{"opId":"…","field":"title","from":null,"to":"Draft"}]},
#   {"ts":1760090500000,"device":"server","userId":"…","changes":[{"opId":"…","field":"title","from":"Draft","to":"Final"}]}]}

# Permanently delete a trashed task (its operations, values and reminders)
curl -sS -X DELETE "$OT/api/v1/tasks/$ID/purge" -H "Authorization: Bearer $TOKEN"
# 200 {"purged":{"tasks":1,"projects":0,"reminders":0,"sections":0,"comments":0,"attachments":0,"timeEntries":0}}
# 409 {"error":{"code":"not_deleted","message":"only items in the Trash can be permanently deleted; delete it first"}}
```

Purging a project also purges every task that references it; purging a task also purges its deleted subtasks and every time entry on it, other members' included (`timeEntries`). In a shared project the role table applies: editors may purge tasks, only the owner may purge the project (403 `forbidden`); emptying the Trash skips items your role cannot delete. Purge is final and cannot be undone. The server also purges items that have been in the Trash longer than `OPENTODO_TRASH_RETENTION_DAYS` (default 30, `0` disables); see [sync](sync.md#purge).

### Attachments

Attachments (OpenSpec `attachments`) are files or links on a task or one of its comments. Their metadata is an entity in the operation log (`attachment`, fields in [docs/sync.md](sync.md#attachments)); the bytes are files moved with these routes. Every route answers `404 not_found` for an attachment or task you cannot read. Uploads need a session or a full token (`read` tokens get `403`) and are limited to 120 per hour per account (`429 rate_limited`).

| Route | Does |
| --- | --- |
| `POST /api/v1/tasks/{id}/attachments` | Multipart `file` (and optional `comment_id`): stores the file and creates the attachment in one request. JSON `{"url": "https://…", "name"?: "…"}`: a link attachment. `201` with the attachment. Honours `Idempotency-Key` (a retry answers `200` with `Idempotent-Replayed: true`) |
| `GET /api/v1/tasks/{id}/attachments` | The task's attachments that are not removed, oldest first, each with `uploaded` |
| `POST /api/v1/notes/{id}/attachments`, `GET /api/v1/notes/{id}/attachments` | The same for a standalone note: its attachments carry `note_id` instead of `task_id` (no `comment_id`). A note's copy (moved to another project, or turned into a task) names the original's stored file in `file_id` and serves its bytes |
| `PUT /api/v1/attachments/{id}/content` | The raw bytes of an attachment you created (from a device that queued it offline); `204`. The bytes must match the attachment's `size` and `sha256` |
| `GET /api/v1/attachments/{id}/content` | The file, with ranges and `If-None-Match`. `?download=1` forces a download |
| `PATCH /api/v1/attachments/{id}` | `{"name": "…"}`: rename (author only) |
| `DELETE /api/v1/attachments/{id}` | Remove (author, project admin or owner); `204` |
| `GET` / `PUT /api/v1/settings/attachments` | `{enabled, max_file_mb, quota_mb}`; changing them is for the owner (`max_file_mb` 1–2048, `quota_mb` 0 = unlimited). Changes are audited as `settings.changed` |

### Instance branding

The owner gives the server a name and a logo (**Settings → Server → Branding**). `GET /api/v1/auth/status` carries `"branding": {"name": "Acme Tasks", "logoVersion": 2}` for everyone (`name` empty and `logoVersion` 0 without branding), and the page and the web app manifest are served with the name in the title and the logo as favicon, touch icon and app icons, so an installed app shows them.

| Route | Does |
| --- | --- |
| `GET` / `PUT /api/v1/settings/branding` | Owner. `PUT {"name": "…"}`: up to 40 characters after trimming, no control characters, empty for OpenTodo's own name (400 `invalid_input` otherwise). Answers `{name, logoVersion}`; recorded as `settings.changed` (`branding.name`) |
| `PUT /api/v1/settings/branding/logo` | Owner. The raw bytes of a PNG or JPEG, at most 2 MB (413 `too_large`), at least 192 and at most 4096 pixels a side (400 `invalid_input`). The server crops the centre square and renders 32, 180, 192 and 512 px PNGs plus a maskable 512 px icon under `<data>/branding/`, bumps `logoVersion` and answers `{name, logoVersion}`; recorded as `settings.changed` (`branding.logo`) |
| `DELETE /api/v1/settings/branding/logo` | Owner. Removes the rendered files; `logoVersion` becomes 0 and the app's own icons return |
| `GET /branding/{file}`: `logo-{32,180,192,512}.png`, `logo-maskable-512.png` | Public, like the app's own icons. With `?v=<logoVersion>` cached for a year (`immutable`); without the current version `no-cache`. 404 without a logo |

Branding is refused on a demo instance like every server setting.

### Outlook add-in

Each server offers its own Outlook add-in ([guide](outlook.md)): a manifest made for the server's origin and the static pages Outlook loads. The add-in opens the capture screen, `/outlook/open.html?title=…&text=…&url=…&via=outlook`, which goes on to `/share` with the same query; the message's text, when Outlook gives it, travels to that window by Outlook's messaging and session storage, never in the address. It calls no API.

| Route | Does |
| --- | --- |
| `GET /outlook/manifest.xml` | Signed in. The add-in only (XML) manifest naming this server's origin for every page and icon, with an id derived from the origin (the same on every download). `Content-Disposition: attachment`. 409 `outlook_needs_https` when the origin is not https |
| `GET /outlook/{file}`: `command.html`, `command.js`, `open.html`, `open.js`, `done.html`, `done.js`, `icon-{16,25,32,48,64,80,128}.png` | Public and static. Their own Content-Security-Policy allows Microsoft's `office.js` CDN and lets only Outlook on the web's origins frame them; any other name is 404 |

### Server themes

The owner sets the default light and dark theme of the server and offers up to 20 server themes to everyone (**Settings → Server → Branding**). A member whose choice for a side is empty sees the server default; a member's own choice always wins, and nothing is written to anyone's data. `GET /api/v1/auth/status` carries `"themes": {"version": 3}` for a signed-in caller; the version grows with every change, so a device reads the themes again when it differs from the one it has.

| Route | Does |
| --- | --- |
| `GET /api/v1/themes/instance` | Signed in (read tokens too). Answers `{version, default: {light, dark}, themes: [{id, kind, doc}]}`: each default is `""` (OpenTodo's), `builtin:<id>` or `instance:<id>`; each `doc` is a theme document (`docs/themes.md`) whose `id` is the server id. 401 `unauthorized` without a session or token |
| `PUT /api/v1/settings/themes/default` | Owner. `{light, dark}`, each `""`, `builtin:<id>` or `instance:<id>` of that side's kind (400 `invalid_input` for an unknown id or a theme of the other kind; OpenTodo's own theme is stored as `""`). Answers like the read; recorded as `settings.changed` (`themes.default.light`, `themes.default.dark`, the ids only) |
| `PUT /api/v1/settings/themes/instance/{id}` | Owner. A theme document as the body, at most 16 KB (413 `too_large`), valid (400 `invalid_input`); `{id}` is `new` to add one (409 `limit_reached` past 20) or the id of one to replace (404 `not_found`). The server sets the document's `id`. A theme that is a default keeps its kind (400 `invalid_input`). Answers the read plus the theme's `id`; recorded as `settings.changed` (`themes.instance`, `added` or `changed` and the id) |
| `DELETE /api/v1/settings/themes/instance/{id}` | Owner. Removes the theme and clears a default that names it in the same change (404 `not_found` for an unknown id). Members who chose it fall back to their side's default and keep their stored choice. Recorded as `settings.changed` (`themes.instance`, `removed` and the id) |

The writes are refused on a demo instance. There is no environment variable for the default theme.

### Click a task to

The owner sets what a click on a task does for accounts that have not chosen (**Settings → Server → Defaults**): `select` (the first click selects the task, a second click on its title edits it) or `open` (a click opens the task). An account's own choice is the synced `user_prefs.row_click` (`select`, `open`, or `""` to follow the server) and always wins. `GET /api/v1/auth/status` carries `"rowClick": {"default": "select"}` for a signed-in caller.

| Route | Does |
| --- | --- |
| `PUT /api/v1/settings/row-click` | Owner. `{default}`, `select` or `open` (400 `invalid_input` otherwise); answers `{default}`. Recorded as `settings.changed` (`row_click.default`). Refused on a demo instance |

`GET /api/v1/me` includes `attachments: {enabled, max_file_bytes, quota_bytes, used_bytes}`.

**Downloads** are served with `Content-Security-Policy: default-src 'none'; sandbox`, `X-Content-Type-Options: nosniff`, `Content-Disposition` with the file name, `Cache-Control: private, no-cache` and the digest as `ETag`, so a browser revalidates its copy (304 while signed in) and shows nothing without a session; signing out answers `Clear-Site-Data: "cache"`. Only images (PNG, JPEG, GIF, WebP, AVIF), PDF, plain text, audio and video are served inline with their type; everything else (HTML and SVG included) and every encrypted file is `application/octet-stream` with `attachment`.

Errors: `400 attachment_mismatch` (bytes do not match the size or digest), `413 attachment_too_large`, `403 quota_exceeded`, `403 attachments_disabled`, `409 already_uploaded` (the attachment reads uploaded; a file that is stored while the attachment reads not uploaded is marked uploaded again with 204), `507 insufficient_storage`.

```sh
curl -sS -X POST "$OT/api/v1/tasks/$TASK/attachments" -H "Authorization: Bearer $TOKEN" -F file=@receipt.pdf
# 201 {"id":"…","name":"receipt.pdf","mime":"application/pdf","size":48213,"uploaded":true,…}
```

### Maps

The server proxies the map provider for the web app's maps and place search (guide: [locations and places](locations-and-places.md)), so a browser never contacts a third party. The routes need a session or a `full` or `admin` token; with maps off they answer `404 maps_disabled`, and when the provider does not answer `502 maps_unavailable`. A demo instance has maps off unless `OPENTODO_MAPS=on`.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/maps/style` | yes | the provider's style, rewritten to point at the routes below (cached for an hour) |
| GET | `/api/v1/maps/tiles/{z}/{x}/{y}` | yes | one vector tile (`.pbf` optional), cached on the server under `<data>/cache/maps` and in the browser for a day |
| GET | `/api/v1/maps/fonts/{fontstack}/{range}` | yes | the glyphs of a font range (`.pbf` optional) |
| GET | `/api/v1/maps/sprites/{file}` | yes | the style's sprite sheet (`.png`) or its index (`.json`) |
| GET | `/api/v1/maps/search` | yes | `?q=…&lang=en&limit=5` (1–10)`&near=45.07,7.68` (optional: results there first, rounded to about a kilometre) → `{results: [{name, address, lat, lon}], attribution?: {name, url}}` (`attribution` names the search service to credit beside the results, Geoapify; results from every service are OpenStreetMap data, so also credit "© OpenStreetMap contributors"); 30 searches a minute per account with `/reverse` (`429 rate_limited`) |
| GET | `/api/v1/maps/reverse` | yes | `?lat=…&lon=…&lang=en` → `{result: {name, address, lat, lon}}` |
| GET, PUT | `/api/v1/settings/maps` | owner (`PUT`: credential) | `{enabled, tiles_url, geocoder_url, geocoder, geocoder_key_set, locked, defaults: {tiles_url, geocoder_url}}`; `PUT {enabled, tiles_url?, geocoder_url?, geocoder?, geocoder_key?}` (empty URLs use the defaults; `geocoder` is `photon` or `geoapify`; `geocoder_key` stores Geoapify's key after a test search, `""` removes it, and the key is never returned: `400 invalid_input` when Geoapify refuses it). `geocoder` reads `geoapify` only while a key is stored. A value set by `OPENTODO_MAPS*` is listed in `locked` and cannot be changed. Changes are audited as `settings.changed` (`maps.enabled`, `maps.tiles_url`, `maps.geocoder_url`, `maps.geocoder`, `maps.geocoder_key` as set or removed, never the key); refused on a demo |

A [task page](#task-pages) with its map shared serves the same map without a sign-in: `GET /api/v1/pages/{secret}/maps/style`, `…/maps/tiles/{z}/{x}/{y}`, `…/maps/fonts/{fontstack}/{range}` and `…/maps/sprites/{file}` (`404 page_invalid` when the page does not include its map or maps are off; rate limited per address and per page).

### Speech to text

Voice capture sends a recorded phrase through the server to the owner's OpenAI-compatible transcription service (guides: [speech to text](self-hosting/speech-to-text.md), [quick add](quick-add.md)). The audio and the text stay in memory for the request: never stored, logged or audited. `GET /api/v1/me` carries `speech: {connected, host?, own?}` for every user; `own` is `openai` or `gemini` when a saved [voice note](voice-notes.md#the-words) can be written down with the user's own key.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/settings/stt` | owner, credential | `{url, model, keySet, locked, connected}`; the key is write-only. A value set by `OPENTODO_STT_URL`, `OPENTODO_STT_MODEL` or `OPENTODO_STT_KEY_FILE` is listed in `locked` |
| PUT | `/api/v1/settings/stt` | owner, credential | any of `{url, model, key}` (`""` clears; a model is needed while a URL is set) → the same shape; `400 invalid_input` names a bad field; connecting or disconnecting is audited as `settings.changed` (`stt.connected`) |
| POST | `/api/v1/settings/stt/test` | owner, credential | optional draft `{url, model, key}`: sends a built-in sample with the draft or the stored values → `{ok: true, text}` or `{ok: false, error}`; `409 stt_not_configured` without a service |
| POST | `/api/v1/voice/transcribe` | session or `full` token | the raw audio (`Content-Type` `audio/webm`, `audio/ogg`, `audio/mp4` or `audio/wav`; at most 5 MB and 60 seconds, `?seconds=` as recorded), optional `?language=de` → `{text}`; `?via=own` writes it down with the caller's own OpenAI or Gemini key instead (only while the owner allows member keys; Gemini takes `audio/wav`), `409 own_key_missing` without one; 30 phrases a minute per account (`429 rate_limited`), `409 stt_not_configured`, `502 stt_unavailable` |

The settings routes and the transcription are refused on a demo instance.

### Comments and activity

Comments (OpenSpec `comments-and-activity`) are threaded markdown notes on a task. They are stored in the operation log like tasks, in the task's sharing scope, so every route answers `404 not_found` for a task or comment you cannot read, exactly as for an unknown id. Anyone who can read the task may comment, viewers included. Only the author may edit a comment; the author, project admins and the owner may delete it (`403 forbidden` otherwise). `author_id`, `task_id` and the timestamps are set by the server and cannot be sent. `mentions` lists account ids, and `group:<group id>` for a group of the project's workspace; the server keeps only current members of the task's shared project and groups of its workspace (always none on a personal task) and notifies each newly mentioned member, a group's members who are on the project included (`kind: "mentioned"` in `GET /api/v1/notifications`, payload `{recipientId, actorId, actorName, commentId, taskId, taskTitle, projectId?, projectName?, excerpt, at, groupId?, groupName?}`, the group present when the recipient was reached only through it). Each account may create 60 comments a minute (`429 rate_limited`). Bodies are markdown; clients render a safe subset and the server never renders them. Whatever editor wrote it, a body stays one Markdown string: the app's editor writes headings, lists, `> ` quotes, fenced code, pipe tables, `![alt](attachment:<id>)` for an image attachment of the same task and `@name` for a mention, and keeps other text verbatim.

Every comment carries `reactions`, a map from each of the six names `thumbs_up`, `heart`, `check`, `eyes`, `party`, `question` to the account ids that chose it (every name present, lists sorted), and `my_reactions`, the caller's own list; the export shows the same form. `PUT /api/v1/comments/{id}/reactions` with `{"reactions":["thumbs_up"]}` replaces the caller's list through the operation log (an empty list removes them all); it counts toward the comment rate limit. A mention in a task's notes notifies with the same `kind: "mentioned"` and `source: "note"` (no `commentId`); a task's `note_mentions` lists the mentioned members, filtered to current members of its shared project like comment mentions.

```sh
curl -sS -X POST "$OT/api/v1/tasks/$TASK/comments" -H "Authorization: Bearer $TOKEN" \
  -d '{"body":"Whole or **skimmed**? @bob","mentions":["<bob>","<not a member>"]}'
# 201 {"author_id":"<you>","body":"Whole or **skimmed**? @bob","created_at":1760090000000,"deleted_at":null,
#      "edited_at":null,"id":"…","mentions":["<bob>"],"parent_id":null,"task_id":"<task>"}

curl -sS -X POST "$OT/api/v1/tasks/$TASK/comments" -H "Authorization: Bearer $BOB" -d '{"body":"Whole","parent_id":"<comment>"}'
# 201 reply; parent_id must be a comment on the same task (400 invalid_input otherwise)

curl -sS "$OT/api/v1/tasks/$TASK/comments" -H "Authorization: Bearer $TOKEN"
# 200 {"comments":[ …top-level comments by creation time, each followed by its replies… ]}

curl -sS -X PATCH "$OT/api/v1/comments/$C" -H "Authorization: Bearer $BOB" -d '{"body":"hijack"}'
# 403 {"error":{"code":"forbidden","message":"only the author can edit a comment; the author, project admins and the owner can delete it"}}

curl -sS -X DELETE "$OT/api/v1/comments/$C" -H "Authorization: Bearer $TOKEN"
# 204; the comment is no longer listed (devices show a placeholder in the thread)
```

Activity is derived from the operation log on request, never stored (see [sync](sync.md#activity) for the rule shared with the client). A task's activity covers the task and its comments; a project's covers its tasks, their comments and the project. Events are newest first; `cursor` is present when `more` is true and is passed back as `before` for the next page (pages never overlap). `actor` is the author's account id, `actorName` and `taskTitle` (the task's current title) are resolved for display, `taskTitleThen` is the title the task had at the event's time (a rename gives the title it set; any other event the last title set at or before it), read only from scopes you can read and left out when unknown (OpenSpec `activity-title-then`; the same on the [feed](#activity-feed) and [workspace activity](#workspace-activity) routes), `changes` lists each touched field with its old and new value (empty for comment events), `opIds` the operations the event folds.

```sh
curl -sS "$OT/api/v1/projects/$P/activity?limit=2" -H "Authorization: Bearer $TOKEN"
# 200 {"events":[
#   {"id":"…","kind":"completed","actor":"<bob>","actorName":"Bob","entity":"task","entityId":"<task>","taskId":"<task>",
#    "taskTitle":"Milk","ts":1760090500000,"opIds":["…"],"changes":[{"field":"completed_at","from":null,"to":1760090500000}]},
#   {"id":"…","kind":"commented","actor":"<you>","actorName":"Alice","entity":"comment","entityId":"<comment>",
#    "taskId":"<task>","taskTitle":"Milk","ts":1760090000000,"opIds":["…","…"],"changes":[]}],
#  "more":true,"cursor":"1760090000000:…"}
```

Kinds: `created`, `completed`, `reopened`, `deleted`, `restored`, `rescheduled`, `assigned`, `unassigned`, `moved`, `archived`, `unarchived`, `edited`, `commented`, `comment_edited`, `comment_deleted`. A malformed `before` or a `limit` outside 1–200 answers `400 invalid_input`.

### People

The [people you keep](people.md) are a collection, `/api/v1/people`, with `name` (1 to 80 characters), `nickname`, `ways` (`[{kind, label, value}]`, `kind` `phone`, `email`, `address` or `link`), `about`, `remember`, `dates`, `gifts`, `circle_ids`, `heard_on`, `every`, `quiet_until`, `lives_in`, `timezone`, `details`, `archived`, `died_on`, `pinned` and `private` (never shown to an AI app). Circles are another, `/api/v1/circles`, with `name`, `color`, `every` in days and a `rule` for one that fills itself. A `circle_ids` with a circle that is not yours is `400 invalid_input`; deleting a circle keeps its people. A person is due once `every` days, their own or else those of their shortest circle, have passed since `heard_on`, or since `created_at` before that. They are yours alone, so every route here needs a session or a `full` token: `read` and `agent` tokens get `403 insufficient_scope`. An assistant uses the [MCP tools](mcp.md#people), which you allow separately.

`GET /api/v1/people/{id}/tasks` returns `{open_tasks: {waiting, talk, about, lent, borrowed}, today, timezone, server_time}` with tasks shaped as `list_tasks` returns them: `waiting` the tasks that wait on the person, the longest wait first, `talk` what to bring up with them, `lent` what they have of yours, `borrowed` what you have of theirs, `about` everything else. A task is in one group of a person. `PUT .../tasks/{task}` with `{"group": "waiting"}` makes the task wait on them, which removes its assignees; the other groups leave the task as it is, unless it was waiting on them. Errors: `400 invalid_input` for an unknown group or a task that takes turns, `404 not_found` for a person or task you cannot see, `403 forbidden` for making a task wait that you may only view, `409 encryption_enabled` for `waiting` on an end-to-end encrypted account.

A tie says what one person is to another: `kind` is `partner`, `spouse`, `ex`, `parent`, `child`, `sibling`, `grandparent`, `grandchild`, `stepparent`, `stepchild`, `godparent`, `godchild`, `auntuncle` (aunt or uncle), `niecenephew` (niece or nephew), `cousin`, `relative`, `friend`, `neighbour`, `housemate`, `colleague`, `manager`, `report`, `mentor`, `mentee`, `introducer`, `introduced`, or one line of at most 40 characters. Two people have one tie, and each reads it from their own side: after `PUT /api/v1/people/{giulia}/ties/{mum}` with `{"kind": "parent"}`, Mum's ties hold Giulia as `child`. Errors: `400 invalid_input` for an empty or long kind or a person tied to themselves, `404 not_found` for a person you do not keep, `409 encryption_enabled` for a new tie on an end-to-end encrypted account. In the export they are `person_ties`.

The days you were in touch with a person are their history. `GET /api/v1/people/{id}/history` returns `{history: [{id, on, how, what}], server_time}`, the newest first: `on` is the day, `how` is `met`, `call`, `message` or empty, `what` is one line of at most 280 characters or empty. `POST` with any of `on` (default today), `how` and `what` adds a day and answers `201` with it, or `200` with the line that already says the same; a day that stands there without words takes them. `PATCH` and `DELETE .../history/{line}` change it or take it away and answer with it. `heard_on` follows the newest day. A `heard_on` you write yourself, or an import brings, is a day in the history too, without words. Errors: `400 invalid_input` for a day in the future, another `how` or a `what` too long, `404 not_found` for a person or line you do not have, `409 encryption_enabled` for `how` or `what` on an end-to-end encrypted account, where the day alone is fine. In the export they are `person_touches`.

`POST /api/v1/people/contacts` reads the address books of a CardDAV account and returns `{contacts: [{name, nickname, about, remember, ways, dates}]}`, ready to be sent to `POST /api/v1/people`. Give `server_url` (an address, a host name or an email address), `username` and `password` (an app password), or `connection_id` for the CalDAV account of a [calendar sync](#calendar-sync) connection, which a token may not use (`403 session_required`). The server keeps neither the contacts nor the password and never writes to the address book. Errors: `404 calendar_sync_disabled` while the owner has calendar sync off, `400 contacts_refused` for a refused username or password, `400 no_address_book`, `400 too_many_contacts` above 5,000, `400 private_target` for a private network address, `404 not_found` for a connection that is not yours, `429 rate_limited`, and `502 contacts_unreachable` with the reason. Demo instances answer `403 demo_restricted`.

### Habits

A habit (OpenSpec `habits`, see [the guide](habits.md)) is a repeating task tracked as one. The habits routes give its numbers, the same as every device computes from the synced rows (a day checked in offline counts once that device syncs), and log a day without knowing about occurrence records. Every answer carries `server_time`; text people wrote is in `untrusted_text` (`"[encrypted]"` on an end-to-end encrypted account).

A habit is `{id, untrusted_text: {title, tiny, anchor}, project_id, rule, day_part, current_date, pending, overdue, kept, kept_of, strength, streak, best_streak, at_risk, back_on_track, kept_days, graduated_at}`: `kept` of `kept_of` is the done or tiny days among the last seven scheduled ones, `strength` 0 to 100. `GET /api/v1/habits/{id}` adds `days`, newest first: `{date, state, amount?, untrusted_text?: {note}}` with `state` `done`, `tiny`, `partial`, `skipped`, `missed`, `rest`, `pending` or `upcoming`.

A target habit ("3 times a week", [Targets and amounts](habit-targets.md)) adds `target`, `period` (`week` or `month`) and `met` (the current period holds the target); its `kept` of `kept_of` is the current period's check-ins of the target, and its days without a check-in are `rest`. An amount habit adds `amount` (the day's goal), `step`, `today_amount` and `untrusted_text.unit`; a day below the goal is `partial` and counts as kept. Periods start on your week start (`user_prefs.week_start`; Monday for `system`).

`POST /api/v1/habits/{id}/log` takes `state` (`done`, `tiny`, `skipped` or `clear`), `date` (default today in `timezone`, else your time zone, from your day start) and `note`. Today, or the habit's current occurrence, completes or skips it and moves it to its next date; an earlier scheduled day writes only its record; `clear` makes the day read as missed. For an amount habit, `amount` (more than 0) adds to the day and `set_amount` sets its total instead of `state`: the caller's own count changes, and reaching the goal checks the day in (falling below it clears that check-in). Errors: `400 invalid_input` for a missing or unknown `state`, an `amount` for a habit without one or below 0, a date after today or one that is not a scheduled day of the habit's history, `400 not_a_habit`, `404 not_found` for a task you cannot see, `403 insufficient_scope` for a `read` token.

```sh
curl -sS -X POST "$OT/api/v1/habits/<habit>/log" -H "Authorization: Bearer $TOKEN" -d '{"state":"done","note":"5k"}'
# 200 {"habit":{"id":"<habit>","kept":6,"kept_of":7,"strength":71,"streak":4,…},"days":[…],"server_time":"…"}
```

### Habit partners

A partner (OpenSpec `habit-partners`) is someone who sees one of your habits and cheers. In `watch` only the inviter does the habit; in `together` each person does a habit of their own. Partnerships and cheers are server state, never in the operation log or the export. Every route needs a session: an API token of any scope is refused with 403, and so is a demo instance (`demo_restricted`). A partnership of other people answers `404 not_found`.

An entry of `partners` is `{id, mode, status, person, habit_id, invited, habit, days_together, waved_today, cheers, expires_at}`. `status` is `sent`, `received` or `active`. `person` is `{id, name, avatar_version}`, or only `{email}` for an invitation you sent: it never says whether the address has an account. `habit_id` is your own habit (`null` when you only watch), `invited` (`{title, rule, color}`) names the habit of an invitation you received, and `habit` is the other person's: `{title, color, rule, streak, kept_days, today, today_state, days}` with the last seven days as `{date, state}`, on their day. It is `null` when they do none here, or when the habit was deleted, moved into a shared project or belongs to an account that turned encryption on. Notes, check-in notes, the anchor and the tiny version's text are never part of it.

A message in `cheers` is `{id, kind, mine, text, open, opens_in, thanked, created_at, opened_at}`. A `cheer` is one line of 1 to 140 characters. A `wave` has no text, once per habit and day, while the day is still to do. A `sealed` note opens after `after_days` (1 to 100) more kept days of the person it is for; until then `text` is empty for them and `opens_in` counts down. At most 30 messages in 24 hours (`429 rate_limited`) and five sealed notes waiting. Accepting `together` without `habit_id` creates a habit with the same name, rule, goal and colour.

### Time entries

A time entry (OpenSpec `time-tracking`, see [the guide](time-tracking.md)) is one stretch of work on a task, stored in the operation log in the task's sharing scope like a comment. Every route needs authentication (`401 unauthorized`). Reads are open to every token scope; the writes refuse `read` tokens with `403 insufficient_scope` before anything is written. An `agent` token starts, stops, logs and edits through the [agent tool registry](#agent-tokens) under the assistant switches and limits: its start is refused with `409 timer_running` while another of your entries runs unless the body carries `"stopRunning": true`, its PATCH reaches only entries the same token created (`403 not_permitted`), and its `DELETE` is `403 insufficient_scope`, so an assistant never removes tracked time. A task or entry you cannot read answers `404 not_found`, exactly as an unknown id. Viewers of a shared project cannot track; only the author changes an entry (`403 forbidden`), and the author, project admins and the owner may delete it. Writes wake your devices like every REST write. A task row carries no tracked total: sum its entries, or read `tracked_minutes` (every entry, as in 1.0) and, for a repeating task, `tracked_minutes_occurrence` (its current occurrence, since it was last completed or skipped) from the [MCP task tools](mcp.md); the filter terms `tracked` and `tracked occurrence` make the same distinction in saved views.

An entry is returned as `{id, taskId, userId, startedAt, endedAt, minutes, note, deviceId, taskTitle, projectId, projectName, focus}`: Unix milliseconds, `endedAt` `null` while it runs, `minutes` whole minutes up to the server time for a running one. `focus` is `{mode, session, plannedEndAt}` for an entry a [Focus](focus.md) work session wrote and `null` for any other (the Start button, the API, CalDAV, an import, entries from before 0.20): `mode` is `pomodoro`, `flowtime` or `countdown` (a newer app may write another value; show it as a Focus session), `session` the work session's number in the Pomodoro cycle (`0` for the other modes) and `plannedEndAt` when the stretch ends if nothing changes (Unix milliseconds, `null` for Flowtime). A user has one running entry: a start closes the running one at the new start in the same batch. `endedAt` before `startedAt` (on create or by a PATCH) is `400 invalid_input` naming both fields.

```sh
curl -sS -X POST "$OT/api/v1/time-entries" -H "Authorization: Bearer $TOKEN" -d '{"taskId":"<task>"}'
# 201 {"id":"…","taskId":"<task>","userId":"<you>","startedAt":1760950800000,"endedAt":null,"minutes":0,"note":"",…}

curl -sS -X POST "$OT/api/v1/time-entries" -H "Authorization: Bearer $TOKEN" \
  -d '{"taskId":"<task>","startedAt":1760950800000,"endedAt":1760954400000,"note":"review"}'
# 201 … "minutes":60, "note":"review"

curl -sS -X POST "$OT/api/v1/time-entries/stop" -H "Authorization: Bearer $TOKEN"
# 404 {"error":{"code":"not_found","message":"no time entry is running"}} when nothing runs

curl -sS "$OT/api/v1/time-entries?from=2026-10-12&to=2026-10-18&tz=Europe/Berlin&format=csv" -H "Authorization: Bearer $TOKEN" -o week.csv
```

`GET /api/v1/time-entries` parameters, all optional: `task` (a task id), `from` and `to` (local days `YYYY-MM-DD` in `tz`, an IANA zone, UTC by default, with your day start; an entry belongs to the day it started), `running=true`, `limit` (1–500, default 100) and `cursor` (the `nextCursor` of the previous page). A bad day, zone or cursor is `400 invalid_input` naming the parameter. The JSON answer is `{entries, nextCursor?, serverTime}`.

#### The running entry

`GET /api/v1/time-entries/running` answers `200 {entry, serverTime}` with your own running entry in the shape above, or `entry: null` when nothing runs. It is meant for a panel beside the screen (a small web page, a [Home Assistant](home-assistant.md) card, an e-ink display) that shows the Focus session without running a timer of its own. Every token scope may read it, `read` included. It never returns another member's running entry, even on a shared task. It answers 200 when nothing runs, so a poller treats only real failures as errors.

```sh
curl -sS "$OT/api/v1/time-entries/running" -H "Authorization: Bearer $TOKEN"
# 200 {"entry":{"id":"…","taskId":"…","taskTitle":"Write the report","startedAt":1760950800000,"endedAt":null,"minutes":7,
#      "focus":{"mode":"pomodoro","session":3,"plannedEndAt":1760952300000},…},"serverTime":1760951220000}
# 200 {"entry":null,"serverTime":1760951220000} on a break, while paused, or when nothing runs
```

Poll every 15 to 30 seconds and count down locally from `plannedEndAt` against `serverTime`, which keeps a panel within a second of the app. Breaks and pauses write no time entry, so they read as `null`, like the running indicator in the app. The values come from the device that runs the session: while that device is offline the route shows the last state it synced. For an end-to-end encrypted account `taskTitle` is the stored ciphertext; decrypt it on your side (`ot` can with `ot encryption`) or show a placeholder.

With `format=csv` the answer is a `text/csv` download, `time-entries-<from>-<to>.csv`, with an `X-Row-Count` header. It starts with a UTF-8 byte-order mark and has a header row: `date,start,end,minutes,task,project,labels,note`, then one column per custom field of the projects present (the union by name, in the projects' field order). One row per live entry of a live task, oldest first; times `HH:MM` in `tz`, labels joined by `;`, an empty `end` and minutes up to now for a running entry, RFC 4180 quoting, and a leading apostrophe on a text starting with `=`, `+`, `-` or `@` so a spreadsheet never runs it as a formula. An end-to-end encrypted title, name or note reads `[encrypted]`. The web app's Statistics export writes the same file from local data.

### Activity feed

`GET /api/v1/activity` (OpenSpec `activity-feed`) returns events from every shared project the caller is a member of, newest first, with the same shape and the same cursor as the per-project route plus `projectId` and `projectName`. Each project's events are derived exactly as `GET /api/v1/projects/{id}/activity` derives them, so an event has the same id in both. Personal projects and the Inbox never appear (their activity is in the project view), nor do projects you are not a member of, even when named in `project`.

Query parameters, all optional:

- `cursor` — the `cursor` of the previous page (`before` is accepted too); pages never overlap.
- `limit` — 1–200, default 50.
- `project` — a project id; a project you are not a member of yields no events.
- `actor` — an account id.
- `kind` — one or more feed categories, comma-separated, an event matching any of them: `completed` (completed, reopened), `created`, `commented` (commented, comment_edited, comment_deleted), `assigned` (assigned, unassigned), `rescheduled`, `time` (time_tracked, time_changed), `other` (every other kind).

```sh
curl -sS "$OT/api/v1/activity?kind=completed&limit=1" -H "Authorization: Bearer $TOKEN"
# 200 {"events":[
#   {"id":"…","kind":"completed","actor":"<bob>","actorName":"Bob","entity":"task","entityId":"<task>","taskId":"<task>",
#    "taskTitle":"Milk","projectId":"<project>","projectName":"Home","ts":1760090500000,"opIds":["…"],
#    "changes":[{"field":"completed_at","from":null,"to":1760090500000}]}],
#  "more":true,"cursor":"1760090500000:…"}

curl -sS "$OT/api/v1/activity?cursor=junk" -H "Authorization: Bearer $TOKEN"
# 400 {"error":{"code":"invalid_input","message":"cursor must be a cursor returned by this route"}}
```

Without credentials the route answers `401 unauthorized`; an unknown `kind`, a malformed cursor or a `limit` outside 1–200 answers `400 invalid_input`. What a user has already seen is not stored by this route: it is the `project_prefs.feed_seen_at` field in the user's personal scope, written through sync like any other op (see [sync](sync.md#project-preferences-and-the-activity-feed)). REST clients may write it with `POST /api/v1/sync` but have no collection route for it.

### Workspace activity

`GET /api/v1/workspaces/{id}/activity` (OpenSpec `workspace-activity`) returns the events of every project of the workspace and of its Inbox, newest first, in the feed's shape and with its cursor, every actor's changes including your own. It reads only scopes you belong to: the shared projects of the workspace you are a member of, and your own projects and Inbox tasks in it. Another member's personal projects and shared projects you are not in never appear, whatever the filters. Inbox events have no `projectId`.

Query parameters, all optional: `cursor`, `limit` and `actor` as in the feed; `kind` as in the feed, comma-separated; `project`, one or more project ids, comma-separated; `from` and `to`, Unix milliseconds, inclusive bounds on the event time.

A time entry's events are `time_tracked` (an entry logged, or a running one stopped) and `time_changed` (an ended entry edited or deleted), on the entry's task, with `minutes`, the entry's length rounded to whole minutes. A running entry has no event until it stops, and the entry's note is never part of an event.

```sh
curl -sS "$OT/api/v1/workspaces/<workspace>/activity?kind=time&limit=1" -H "Authorization: Bearer $TOKEN"
# 200 {"events":[
#   {"id":"…","kind":"time_tracked","actor":"<bob>","actorName":"Bob","entity":"time_entry","entityId":"<entry>","taskId":"<task>",
#    "taskTitle":"Fix the login page","projectId":"<project>","projectName":"Website","ts":1760090500000,"opIds":["…"],
#    "changes":[{"field":"ended_at","from":null,"to":1760090500000}],"minutes":42}],
#  "more":true,"cursor":"1760090500000:…"}

curl -sS "$OT/api/v1/workspaces/<workspace>/activity?from=20&to=10" -H "Authorization: Bearer $TOKEN"
# 400 {"error":{"code":"invalid_input","message":"from must not be after to"}}
```

Without credentials the route answers `401 unauthorized`; a workspace you do not belong to answers `404 not_found`, like an unknown one; an unknown `kind`, a malformed `from`, `to` or cursor, `from` after `to` or a `limit` outside 1–200 answers `400 invalid_input`.

### Import

Import tasks and projects from the app's own export, CSV, or JSON exports of other task managers. Formats, the CSV columns, mapping rules and limits are documented in [import.md](import.md). Every imported field is written to the operation log with server time and the device id `import`, so devices receive imports like any other write.

Uploads are `multipart/form-data` with a `file` part. Options go either in one `options` part holding JSON or in individual fields of the same names: `format`, `targetProject`, `timeZone`, `sections` (`section`|`label`|`ignore`, default `section`), `duplicates` (`skip`|`import`), `errors` (`skip_rows`|`abort`), `existing` (`skip`|`overwrite`), `content` (`device`: see below), `clientToken` (1 to 64 letters, digits, `-` or `_`, stored with the job so a client finds its job again). The file may be at most `OPENTODO_IMPORT_MAX_MB` (default 20 MB) and 50,000 rows; these routes do not use the 4 MB JSON body limit.

**Preview** — `POST /api/v1/import/preview` writes nothing and returns:

```json
{
  "format": "csv",
  "columns": { "recognised": ["title", "project", "priority"], "ignored": ["color"] },
  "options": { "timeZone": "Europe/Rome", "sections": "section", "duplicates": "skip", "errors": "skip_rows", "existing": "skip" },
  "totals": { "rows": 100, "create": 97, "update": 0, "skip": 0, "error": 3, "possibleDuplicates": 0,
              "warnings": 1, "newProjects": 1, "newLabels": 2, "newSections": 2, "recurring": 4, "reminders": 3, "comments": 0,
              "entities": 104, "written": 0, "ops": 0 },
  "rows": [
    { "row": 2, "sourceId": "…", "kind": "task", "title": "Write report", "project": "Work", "outcome": "create" },
    { "row": 35, "kind": "task", "title": "Task 34", "outcome": "error", "reason": "invalid priority \"urgent!\" (expected 1-4 or p1-p4)" },
    { "row": 40, "kind": "task", "title": "Call mom", "outcome": "skip", "reason": "possible_duplicate" },
    { "row": 41, "kind": "task", "title": "Standup", "outcome": "create", "warnings": ["recurrence \"every 3 hours\" not supported; imported without a rule"] }
  ],
  "truncated": false,
  "notes": []
}
```

For a Notion export (`notion-csv`), `columns` also holds `roles`, the column chosen for each of `status`, `due`, `labels`, `priority`, `project` and `notes` (`null`: not imported), and `available`, every column the roles can use. Send `columns` in the `options` JSON part to change the choice, for example `{"format": "notion-csv", "columns": {"due": "Do date", "status": null}}`; a role left out keeps the guess, a column the file does not have answers `400 invalid_input` naming it, and the import takes the same `columns`. When `format` was chosen and the file looks like another format, `detected` names that format (for example `todoist-backup`) so a client can offer to switch.

`kind` is the entity kind, such as `project`, `task`, `label`, `section`, `field`, `reminder`, `view` or `comment`. `outcome` is `create`, `update`, `skip` (reason `exists`, `unchanged`, `deleted`, `already_imported`, `possible_duplicate` or `no_project`; for an own export's comments also `comment of another person` and `over the 5,000 comments an import creates`) or `error` (with `reason`). `newSections`, `fields` (custom field definitions), `recurring` (tasks with a recurrence rule), `reminders` and `comments` (live comments created) count what the import adds; `notes` holds file-level remarks, such as "12 comments imported, 3 by other people not imported" for an own export. `row` is the line in a CSV file or the position in a JSON array; `version` is set for an own export. At most 5,000 rows are listed, those needing attention first (`truncated: true`); `totals` always counts every row.

**Start** — `POST /api/v1/import` takes the same upload, re-checks it and returns 202:

```json
{ "job": { "id": "…", "format": "csv", "status": "running", "options": { … }, "totals": { … },
           "errors": [{ "row": 35, "reason": "invalid priority \"urgent!\" (expected 1-4 or p1-p4)" }],
           "createdAt": 1760000000000, "finishedAt": null, "undoneAt": null } }
```

**Status** — `GET /api/v1/import/jobs/{id}` returns `{job}`; `status` is `running`, `done`, `failed` (with `message`, e.g. the first bad row under `abort`, or a restart) or `undone`. `totals.written` and `totals.ops` grow while the job runs. `GET /api/v1/import/jobs` lists `{jobs}` with at most 20 errors each.

**Items** — `GET /api/v1/import/jobs/{id}/items` returns `{items}`, one per entity the job wrote, in the order written: `sourceId` (the file's id), `entity`, `entityId` and `action` (`created` or `updated`). Ids and kinds only; 404 `not_found` for another account's job.

**Content written on the device** — with `content: "device"` the file is an OpenTodo export without its content values, which the client writes itself once the job is done (the web app does this for an [encrypted account](e2ee.md#exports)). The server refuses any other format (400 `invalid_input`), drops any content value that is not empty, null or a ciphertext envelope, clears the rows' titles, skips routines, attachments and guest replies with a reason, and reports an existing item as `update` under `existing: "overwrite"` even when nothing it received differs. The client then reads the items and writes the content of each `created` or `updated` item through `/api/v1/sync`.

**Default reminders** — tasks imported from another app with a due date get your [default reminder](reminders.md) when they have no reminder of their own; one whose time has passed is added already dismissed, so an import notifies nothing. `POST /api/v1/import/jobs/{id}/reminders` does the same for an earlier import, for its tasks that are open and dated and never had a reminder (a reminder you deleted keeps the task without one), in the time zone the import used, and returns `{tasks}`, how many got one. Calling it again adds none; undoing the import removes them.

**Undo** — `POST /api/v1/import/jobs/{id}/undo` soft-deletes every project, task, label, section, reminder and saved view the job created and returns the job with status `undone`. Calling it again is a no-op.

Errors: 400 `invalid_input` (unknown option value, unknown time zone, a `targetProject` that is not yours; no job is created), 400 `unsupported_format` (names the supported formats), 400 `invalid_file` (recognised but unreadable), 400 `bad_request` (not multipart or no `file` part), 413 `too_large` (file or row limit), 409 `conflict` (another import or undo of yours is running), 404 `not_found` (unknown job or another account's job).

```bash
curl -sS "$OT/api/v1/import/preview" -H "Authorization: Bearer $TOKEN" -F file=@tasks.csv -F timeZone=Europe/Rome
JOB=$(curl -sS "$OT/api/v1/import" -H "Authorization: Bearer $TOKEN" -F file=@tasks.csv -F timeZone=Europe/Rome | jq -r .job.id)
curl -sS "$OT/api/v1/import/jobs/$JOB" -H "Authorization: Bearer $TOKEN" | jq .job.status
curl -sS -X POST "$OT/api/v1/import/jobs/$JOB/undo" -H "Authorization: Bearer $TOKEN"
```

### Calendar feeds

Other calendars shown in Day and Week, and your tasks as a calendar that calendar apps subscribe to (OpenSpec `calendar-feeds`). Everything here answers `404 feeds_disabled` while the owner's switch is off, and `403 demo_restricted` on the public demo. Read and agent tokens may use the `GET` routes only (`403 insufficient_scope` otherwise).

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` / `PUT` | `/api/v1/settings/calendar-feeds` | signed in / owner | `{enabled}`; off by default, `OPENTODO_CALENDAR_FEEDS=true` presets it on first start; a change is recorded as `settings.changed` |
| `GET` | `/api/v1/calendar-feeds/subscriptions` | session or token | `{subscriptions: [...]}` with status: `name`, `color`, `enabled`, `eventCount`, `lastSuccessAt`, `lastError` (`timeout`, `http_404`, `too_large`, `invalid_calendar`, `private_target`, …), `stoppedReason`, `warnings`, `workspaceId` (the workspace it is [shared with](#calendar-feeds), or `null`) and `mine`; one that someone else shares has `mine: false` and an empty `url` |
| `POST` | `/api/v1/calendar-feeds/subscriptions` | session or full token | `{url, name?, color?, workspaceId?}`; `workspaceId` shares it with a workspace you are in (`404 not_found` otherwise); `webcal://` is read as `https://`; the address must not be on a private network unless the owner allows private targets for webhooks (`400 private_target`); at most 10 per account (`400 limit_reached`); fetched once before answering `201 {subscription}` |
| `PATCH` | `/api/v1/calendar-feeds/subscriptions/{id}` | session or full token | `{url?, name?, color?, enabled?, workspaceId?}`; `workspaceId: null` stops sharing it; a new URL is checked and fetched; `enabled: true` restarts a subscription stopped for a private target |
| `DELETE` | `/api/v1/calendar-feeds/subscriptions/{id}` | session or full token | `204`, its events go with it |
| `POST` | `/api/v1/calendar-feeds/subscriptions/{id}/refresh` | session or full token | fetch now, `200 {subscription}` |
| `GET` | `/api/v1/calendar-feeds/events?from=YYYY-MM-DD&to=YYYY-MM-DD` | session or token | at most 92 days; `{events: [{id, subscriptionId, uid, summary, location, start, end, allDay, free, guests?, rev?, access?, changedBy?}], subscriptions: [{id, name, color, enabled, lastSuccessAt, workspaceId, mine, managed?, connectionId?, calendarUrl?, caps?, editEvents?, syncState?, connectionName?, syncedAt?}]}` (`managed`: a calendar of a [calendar sync](#calendar-sync) connection, which also carries `connectionId`, `calendarUrl`, `caps`, `editEvents`, `connectionName`, `syncedAt` (the connection's last success) and, while the connection is `failed`, `reconnect` or `stopped`, `syncState`; its events carry `rev`, the version to send with a change, `access: {update, delete, reason?}` ([Calendar events](#calendar-events)) and, while an assistant's change can be undone, `changedBy: {kind: "assistant", name}`); `guests: [{name, email}]`, at most 50 and without rooms, is who is in an event of a calendar you added yourself, only while [People](people.md) is on and never for a `read` or `agent` token or one limited to workspaces; answers while calendar feeds or calendar sync is on; `start` and `end` are shaped like a task's `due` (`{date, time?, tz?}`; no `tz` means floating) |
| `GET` | `/api/v1/calendar-feeds/feed` | session or token | `{feed: {createdAt, lastUsedAt, includeHabits} \| null}` |
| `POST` | `/api/v1/calendar-feeds/feed` | session or full token, fresh sign-in | create or replace the feed URL: `201 {feed, url}`, the only time the URL is shown; recorded as `calendar_feed.created` or `calendar_feed.rotated` |
| `PATCH` | `/api/v1/calendar-feeds/feed` | session or full token | `{includeHabits}`: `false` keeps habits out of the feed (on by default; rotating or revoking keeps the choice); `200 {feed}`, `404` when there is none |
| `DELETE` | `/api/v1/calendar-feeds/feed` | session or full token | `204`, `404` when there is none; recorded as `calendar_feed.revoked` |
| `GET` | `/feeds/{secret}/tasks.ics` | the secret in the path | `text/calendar` with one `VEVENT` per open task due from 30 days ago to a year ahead; `ETag`, `Cache-Control: private, max-age=900` |

**Shared calendars** (OpenSpec `workspace-calendars`). A subscription with a `workspaceId` is listed, with its events, for every member of that workspace while the person who added it is one too. Only that person sees `url` and may change, refresh or delete it (`403 forbidden` for the others), and it counts toward their limit only. A token [limited to workspaces](#token-scopes) may use the subscription and events routes: it reaches the calendars shared with its workspaces and nothing else, not even your own others or connected calendars (`404 not_found`), and must name one of its workspaces to add a calendar or move one (`403 token_restricted`).

Hand-triggered fetches (create, a new URL, refresh) are limited to 12 per account per hour (`429 rate_limited`). The feed answers `404` for an unknown secret, and an address that tries 10 unknown secrets in a minute gets `429`; one feed URL may be fetched 60 times an hour (`429` with `Retry-After`). The secret is no bearer token or app password, and other routes refuse it. Background refreshes follow the calendar's own refresh hint (between 30 minutes and a day, an hour by default), back off from 30 minutes to 6 hours while a calendar fails, and stop for a private target until the subscription is enabled again. A changed calendar sends `event: calendar` on the live updates stream.

### Calendar sync

The account's own calendar (any CalDAV server with an app password, Google Calendar, or Outlook.com and Microsoft 365 through Microsoft Graph) receives its dated tasks as events, and changes made there come back to the tasks (OpenSpec change `calendar-two-way`; guide: [calendar-sync.md](calendar-sync.md)). Every `/api/v1/calendar-sync` route answers `404 calendar_sync_disabled` while the owner's switch is off, and these routes and the settings answer `403 demo_restricted` on the public demo before authentication. Read and agent tokens may use the `GET` routes only. Connections are server data: never operations, never synced or exported; passwords, Google and Microsoft refresh tokens and the Google and Microsoft client secrets live in `<data>/secrets/calendar-sync.json` only and are never returned.

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` / `PUT` | `/api/v1/settings/calendar-sync` | signed in / owner | `{enabled, google, microsoft, max_connections}` (`google`, `microsoft`: that client is set up); the setting `calendar_sync.enabled`; off by default; a change is recorded as `settings.changed` |
| `GET` | `/api/v1/settings/calendar-sync/google` | owner | `{client_id, secret_set, from_env, redirect_uri}`; never the secret |
| `PUT` | `/api/v1/settings/calendar-sync/google` | owner session or admin token | `{client_id, client_secret?}` (an empty secret removes it); `400 google_client_id_invalid` for an ID that is not one Google issues; `409 managed_by_environment` while `OPENTODO_GOOGLE_CLIENT_ID` and a secret are set; recorded as `settings.changed` for `calendar_sync.google_client` without values |
| `GET` | `/api/v1/settings/calendar-sync/microsoft` | owner | `{client_id, tenant, secret_set, from_env, redirect_uri, refused_at}` (`tenant` is `common` unless set; `refused_at`: when Microsoft last refused the secret, Unix ms, else `null`); never the secret |
| `PUT` | `/api/v1/settings/calendar-sync/microsoft` | owner session or admin token | `{client_id, tenant?, client_secret?}` (an empty secret removes it; `tenant` is `common`, `organizations`, `consumers`, a tenant id or a domain, else `400 invalid_input` with `field: tenant`); a new secret clears `refused_at` and resumes the connections stopped with `microsoft_client_refused`; `409 managed_by_environment` while `OPENTODO_MICROSOFT_CLIENT_ID` and a secret are set; recorded as `settings.changed` for `calendar_sync.microsoft_client` without values |
| `GET` | `/api/v1/calendar-sync/connections` | session or token | `{connections: [...]}`: `id`, `provider` (`caldav`, `google`, `microsoft`), `name`, `server_url`, `username`, `calendars` (`[{url, name, color, time_zone?, read_only, caps: {create, update, delete}}]`), `target` (`""` while none is chosen or with `read_only`), `read_only`, `read`, `include_date_only`, `scope` (see [Sync scope](#sync-scope)), `enabled`, `state` (`off`, `choose_calendar` (never with `read_only`), `pending`, `ok`, `failed`, `reconnect`, `stopped`), `next_sync_at`, `last_sync_at`, `last_success_at`, `last_error`, `last_error_at`, `stopped_reason`, `last_run` (`{moved, renamed, unscheduled, written, removed, conflicts, refused, partial}`), `password_set`, `event_count`. Never the password or token. |
| `POST` | `/api/v1/calendar-sync/connections` | session or full token, fresh sign-in | `{server_url, username, password, name?}`: `server_url` is an address, a host name or an email address (then `/.well-known/caldav` of its domain); discovery runs at once; `201 {connection}` in the state `choose_calendar` |
| `PATCH` | `/api/v1/calendar-sync/connections/{id}` | session or full token | any of `name`, `target` (a writable calendar of the connection), `read` (up to 10 of its calendars), `include_date_only`, `scope` (see [Sync scope](#sync-scope); makes the connection due now), `enabled`, `edit_events` and `assistant_edits` (booleans, off by default, see [Calendar events](#calendar-events); `assistant_edits: true` while `edit_events` is off is `400 invalid_input` naming `assistant_edits`, and turning `edit_events` off turns both off), `read_only` (`true` writes tasks into no calendar and only shows the chosen ones: it clears `target`, forgets the events written, turns `edit_events` off, and from then on no request that changes the account is sent; with `target` in the same request, or `edit_events: true` while read-only, it is `400 invalid_input`; choosing a `target` ends it), `password` (CalDAV only; Google and Microsoft reconnect instead; needs a fresh sign-in, `403 reauth_required`; checked by discovery, then clears a stop) |
| `DELETE` | `/api/v1/calendar-sync/connections/{id}` | session or full token | `204`; the secret is removed, tasks and events already written stay |
| `POST` | `/api/v1/calendar-sync/connections/{id}/sync` | session or full token | discovery and a cycle now: `{ok, run?, reason?, connection}` |
| `PATCH` | `/api/v1/calendar-sync/connections/{id}/events/{eventId}` | session or full token | change an event of a connected calendar: see [Calendar events](#calendar-events) |
| `DELETE` | `/api/v1/calendar-sync/connections/{id}/events/{eventId}?rev=…` | session or full token | delete an event of a connected calendar: `204` |
| `POST` | `/api/v1/calendar-sync/connections/{id}/events/{eventId}/undo` | session or full token | restore what an assistant's change of the event replaced |
| `POST` | `/api/v1/calendar-sync/google/start` | session or full token, fresh sign-in | `{connection_id?}` (to reconnect); `{url}`: Google's consent page with a single-use state (10 minutes) and a PKCE challenge; `409 google_not_configured` without a Google client; `409 base_url_mismatch` when the request's `Origin` is not the origin of the redirect address (set `OPENTODO_BASE_URL`); `409 google_client_id_invalid` when the client ID is not one Google issues |
| `GET` | `/api/v1/calendar-sync/google/callback` | session only (the one that started) | Google's redirect: exchanges the code, stores the refresh token, discovers the calendars and redirects (`303`) to `/settings/integrations/calendar-sync?calendar-sync=connected&connection=<id>`, or `?calendar-sync=<reason>`: `denied` (Google's `access_denied`), `redirect_uri_mismatch`, `authorization_failed` (any other error from Google, or no code), `invalid_state`, `google_client_refused` (Google refused the owner's client id or secret), `scope_not_granted` (the calendar permission was unticked), `no_refresh_token`, `caldav_api_disabled` (Google's CalDAV answered `403`: the CalDAV API is not enabled in the owner's project), `limit_reached` or another discovery reason |
| `POST` | `/api/v1/calendar-sync/microsoft/start` | session or full token, fresh sign-in | `{connection_id?}` (to reconnect); `{url}`: Microsoft's sign-in page for the configured tenant (`https://login.microsoftonline.com/<tenant>/oauth2/v2.0/authorize`) with the scopes `offline_access User.Read Calendars.ReadWrite MailboxSettings.Read`, a single-use state bound to the account and to Microsoft (10 minutes) and a PKCE challenge; `409 microsoft_not_configured` without a Microsoft client, `409 limit_reached` at 3 connections; counts toward the limit of 12 per hour |
| `GET` | `/api/v1/calendar-sync/microsoft/callback` | session only (the one that started) | Microsoft's redirect: exchanges the code, stores the refresh token, reads the account's address, mailbox time zone and calendars and redirects (`303`) to `/settings/integrations/calendar-sync?calendar-sync=connected&connection=<id>&provider=microsoft`, or `?calendar-sync=<reason>&provider=microsoft` (`denied`, `admin_consent_required` when the organisation requires an administrator's approval, `authorization_failed`, `invalid_state` also for a Google state, `no_refresh_token`, `limit_reached`, `unauthorized`, a discovery reason) |

Validation answers `400 invalid_input` with the field in `error.field` (`server_url`, `username`, `password`, `name`, `target`, `read`). A server on a private network is refused with `400 private_target` unless the owner allows private targets for webhooks; a refused password answers `400 unauthorized_remote`, an account without event calendars `400 no_calendars`, any other discovery failure `502 calendar_unreachable` with the reason as message. A fourth connection answers `409 limit_reached`. Discovery (create, a new password) and Sync now share a limit of 12 per account per hour (`429 rate_limited`).

Cycles run on the jobs leader, at most two at a time, every 5 minutes and about 20 seconds after a task the account can see changes: a `PROPFIND` of the target's `getctag` and `sync-token`; when it changed, `sync-collection` (RFC 6578) or an ETag listing, and `calendar-multiget` of the changed events OpenTodo wrote; then `PUT` (`If-None-Match: *` to create, `If-Match` to replace) and `DELETE` (`If-Match`) of at most 200 events; then a `calendar-query` of each shown calendar that changed. Requests follow at most 3 redirects within the same site, time out after 20 seconds and read at most 4 MB. A Microsoft connection runs the same cycle through Microsoft Graph (`graph.microsoft.com`, tokens from `login.microsoftonline.com`, both only once the owner configured a client and the account connected): `calendarView/delta` per calendar over the sync window, its delta link kept per calendar and rebuilt from a full listing when the window moves by a day or Graph answers `410`; linked events read with OpenTodo's extended property (`String {6f1c1c9e-2c8b-4d0e-9a51-6f70656e746f} Name opentodoTaskId`); events created with that property and a `transactionId`, changed with `PATCH` and deleted with `If-Match`; every request with `Prefer: IdType="ImmutableId"`; no redirects. Task changes are ops with device `calsync:<connection-id>`. Reasons on a connection: `unauthorized`, `write_refused` (the calendar answered `403` or `405` to writing or deleting a task's event, as with a read-only app password; state `reconnect`), `secret_missing`, `google_not_configured`, `microsoft_not_configured`, `microsoft_client_refused` (the owner's Microsoft client secret was refused: every Microsoft connection stops until the owner saves a new one), `private_target`, `calendar_missing` and `calendar_read_only` (the target can no longer be written) stop it; `timeout`, `connection_failed`, `redirect_refused`, `too_large`, `invalid_response`, `http_<status>` and `rate_limited` (at least the server's `Retry-After`, for `429` and `503`) double the wait from 5 minutes up to 6 hours. The events of shown calendars are served by `GET /api/v1/calendar-feeds/events` (which answers while calendar feeds or calendar sync is on) with `managed: true` on their subscription entries.

### Calendar events

The events of a connected calendar can be changed from OpenTodo (OpenSpec change `calendar-event-edits`; guide: [calendar-sync.md](calendar-sync.md#edit-your-calendars-events)). Event edits are server data, never operations: they are not in the op log, the export or a backup, and devices learn them from the events route. The routes answer like every `/api/v1/calendar-sync` route (`404 calendar_sync_disabled`, `403 demo_restricted` before authentication, `401 unauthorized`); read and agent tokens get `403 insufficient_scope`, and tokens limited to workspaces `403 token_restricted`, before anything is asked of the calendar.

An event may be changed when its connection's `edit_events` is on, its calendar's `caps` allow it and it is a single event of the account: not repeating, without guests, organised by the account (a CalDAV `ORGANIZER` among the account's calendar addresses; Graph `isOrganizer`) and with a version. `access.reason` names the first unmet condition: `edits_off`, `calendar_read_only`, `recurring`, `has_guests`, `not_organizer`, `no_etag`, or `refresh_pending` (the calendar has not been read since the upgrade). Events of subscribed (ICS) calendars carry no `access`.

`PATCH /api/v1/calendar-sync/connections/{id}/events/{eventId}`: a JSON body of at most 4 KB (`413 too_large`), no other members:

```json
{"rev": "a41c9d03e2b7f610", "summary": "Planning",
 "start": {"date": "2026-11-12", "time": "14:00", "tz": "Europe/Berlin"},
 "end":   {"date": "2026-11-12", "time": "14:30", "tz": "Europe/Berlin"},
 "allDay": false}
```

`rev` is required; send `summary`, or `start` and `end` together, or both. Dates are `YYYY-MM-DD`, times 24-hour `HH:MM`, zones IANA names; a time without `tz` keeps the zone of a zoned event and stays floating for a floating one; an all-day pair holds dates only, its end exclusive. Control characters are removed from `summary`, which must then hold 1 to 500 characters. The answer is `200 {"event": {...}, "replaces": "<old id>"}`: the event as the calendar now holds it, with its new `id` (a move changes it), `rev` and `access`. Only the title, start and end are written (a CalDAV object is written back whole, its other properties kept), conditional on the version (`If-Match`), sent once and never to a redirect.

`DELETE …/events/{eventId}?rev=…` answers `204`.

`POST …/events/{eventId}/undo` restores what an assistant's `update_calendar_event` replaced, conditional on the version that change produced, and answers like `PATCH`; `404 not_found` when no undo is kept (after 30 days, or once you changed or deleted the event), `409 event_changed` when the event changed since.

Errors: `400 invalid_input` naming the field, `403 event_edits_off`, `403 calendar_read_only`, `404 not_found` (not your connection or event), `422 event_not_editable`, `409 event_changed`, `404 event_gone`, `429 rate_limited` (600 changes an hour per person), `502 calendar_unreachable`. Each change is recorded as `calendar_event.changed`.

### Issue connections

Issues assigned to the account in GitHub, GitLab, Gitea/Forgejo, Jira, Linear, Trello, Redmine, OpenProject, Nextcloud Deck, Azure DevOps or ClickUp become tasks that follow the issue (OpenSpec `issue-connections`; guide: [issue-import.md](issue-import.md)). Every `/api/v1/issues` route answers `404 issues_disabled` while the owner's switch is off, and these routes and the setting answer `403 demo_restricted` on the public demo before authentication. Read and agent tokens may use the `GET` routes only (`403 insufficient_scope` otherwise). Connections are server data: never operations, never synced or exported.

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` / `PUT` | `/api/v1/settings/issues` | signed in / owner | `{enabled}`, the setting `integrations.issues`; off by default; a change is recorded as `settings.changed` |
| `GET` | `/api/v1/issues/connections` | session or token | `{connections: [...]}`: `id`, `provider` (`github`, `gitlab`, `gitea`, `jira`, `linear`, `trello`, `redmine`, `openproject`, `deck`, `azure`, `clickup`), `host`, `name`, `project_id` (null for the Inbox), `filter` (`{scope: "assigned"\|"repositories"\|"all", repositories, labels}`; `all` takes every issue of the listed repositories, whoever it is assigned to, on `github`, `gitlab`, `gitea` and `redmine` only), `map_labels`, `enabled`, `interval_minutes`, `state` (`off`, `pending`, `ok`, `failed`, `stopped`), `next_poll_at`, `last_poll_at`, `last_success_at`, `last_error`, `last_error_at`, `stopped_reason`, `account_login`, `can_read_issues`, `last_run` (`{created, completed, reopened, renamed, unlinked, partial}`), `task_count`, `token_set`. Never the token. |
| `POST` | `/api/v1/issues/connections` | session or full token, fresh sign-in | `{provider, host, token, name?, project_id?, filter?, map_labels?, interval_minutes?, enabled?}`; the token is checked at once; `201 {connection}`. `linear`, `trello` and `clickup` ignore `host` (their own service). `jira` takes `email:api-token` for Jira Cloud or a personal access token for Data Center, `trello` takes `key:token` and `deck` takes `user:app-password`. Each provider names its own `filter.repositories`: `owner/name` (GitHub, Gitea), `group/project` (GitLab), project keys (Jira), team keys (Linear), board ids (Trello, Deck), project identifiers (Redmine, OpenProject), project names (Azure DevOps), list ids (ClickUp); `redmine` and `openproject` take no `filter.labels` |
| `PATCH` | `/api/v1/issues/connections/{id}` | session or full token | any of the fields above except `provider`; a `token` needs a fresh sign-in (`403 reauth_required`) and clears a stop for a token reason; a new `host` needs its `token` in the same request (`400 invalid_input`, field `token`), since a token goes only to the host it was entered for; `enabled: true` clears any stop |
| `DELETE` | `/api/v1/issues/connections/{id}` | session or full token | `204`; the token is removed, the tasks stay |
| `POST` | `/api/v1/issues/connections/{id}/test` | session or full token | ask the provider for the token's account: `{ok, login, can_read_issues, reason?, connection}` |
| `POST` | `/api/v1/issues/connections/{id}/sync` | session or full token | poll now: `{ok, run, reason?, connection}`; `409 connection_stopped`, `409 connection_disabled`, or `409 provider_rate_limited` before the provider's reset, all without a request to the provider |

Validation answers `400 invalid_input` with the field in `error.field` (`provider`, `host`, `token`, `name`, `project_id`, `scope`, `repositories`, `labels`, `interval_minutes`): the host is an `https` URL of at most 2,048 characters (`http` only while the owner allows private network targets), the name at most 100 characters (the host by default), the project an active one you can add tasks to, at most 20 repositories and 10 labels, the interval 15 to 1,440 minutes (30 by default). A host on a private network is refused with `400 private_target` unless the owner allows private targets for webhooks. A sixth connection answers `409 limit_reached`; an encrypted account `409 encryption_enabled` on create and on `enabled: true`. Tests and syncs share a limit of 12 per account per hour (`429 rate_limited`).

Polls run on the jobs leader, at most two at a time: conditional requests (`If-None-Match`) with an updated-since cursor, at most 10 pages of 100 issues per poll, a 20-second timeout and a 2 MB limit per answer, no redirects followed. Tasks and labels are written through the op log with device `issues:<connection-id>`. Reasons on a connection: `unauthorized_provider`, `token_missing`, `private_target` and `encrypted_account` stop it; `redirect_refused`, `too_large`, `timeout`, `connection_failed`, `invalid_response`, `provider_not_found` and a hosted tenant's `limit_*` double the wait up to 6 hours; `provider_rate_limited` waits for the provider's reset. Enabling end-to-end encryption stops the account's connections and `PUT /api/v1/encryption/keys` lists their names in `issueConnectionsStopped`.

### Notification channels

A person's delivery channels: ntfy, Pushover, Gotify, or a signed webhook (OpenSpec `notification-channels`; guide: [notification-channels.md](notification-channels.md)). Every `/api/v1/notification-channels` route answers `404 channels_disabled` while the owner's switch is off; these routes and the setting answer `403 demo_restricted` on the public demo. Channels are server data: never operations, never synced or exported, and their tokens, user keys and signing secrets live in `<data>/secrets/notification-channels.json` only.

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` / `PUT` | `/api/v1/settings/notification-channels` | signed in / owner | `{enabled}`, the setting `notifications.channels`; on by default; a change is recorded as `settings.changed` |
| `GET` | `/api/v1/notification-channels` | session or token | `{channels: [...], kinds, events}`: `id`, `kind`, `name`, `url`, `topic`, `events`, `includeTitles`, `enabled`, `disabledReason` (`too_many_failures`), `lang`, `tokenSet`, `userKeySet` (Pushover), `secretSet` (webhook), `lastOkAt`, `lastError`, `failures`, `createdAt`, `updatedAt`. Never a secret |
| `POST` | `/api/v1/notification-channels` | session or full token | `{kind, name?, url?, topic?, token?, userKey?, events?, includeTitles?, enabled?, lang?, origin?}` → `201 {channel, secret?}`; `secret` is a webhook channel's signing secret, shown only here |
| `PATCH` | `/api/v1/notification-channels/{id}` | session or full token | any field above except `kind`; `token` and `userKey` replace the stored ones; a new `url` for an ntfy or Gotify channel with a stored token needs its `token` too (`400 invalid_input`, field `token`), or `""` to clear it; `rotateSecret: true` gives a webhook channel a new signing secret, returned once as `secret`; `enabled: true` clears a stop and the failure count |
| `DELETE` | `/api/v1/notification-channels/{id}` | session or full token | `204`; its secrets and queued messages are removed |
| `POST` | `/api/v1/notification-channels/{id}/test` | session or full token | send "Test from OpenTodo" now: `{delivered, statusCode?, error?}`; at most 12 per account per hour (`429 rate_limited`) |
| `GET` | `/api/v1/notification-channels/{id}/deliveries` | session or token | `{deliveries: [{id, event, status, attempts, nextAttemptAt, lastStatusCode, lastError, createdAt, deliveredAt}]}`, newest first, at most 50; `status` is `pending`, `retry`, `delivered`, `failed` or `skipped` (`rate_limited`) |

Validation answers `400 invalid_input` with the field in `error.field`:

| Field | Rule |
|---|---|
| `kind` | `ntfy`, `pushover`, `gotify` or `webhook`; it can't be changed later |
| `name` | at most 60 characters; the kind's name by default |
| `url` | an http(s) address of at most 2,048 characters; ntfy defaults to `https://ntfy.sh`, Pushover has none |
| `topic` | ntfy only: 1 to 64 letters, digits, `-` or `_` |
| `token` | required for Gotify and Pushover (the application token) |
| `userKey` | Pushover only, required |
| `events` | a non-empty subset of `reminder`, `assigned`, `mentioned`, `unblocked`, `page` |

Other errors:
- An address on a private network answers `400 private_target`, unless the owner allows private network targets for webhooks.
- A sixth channel answers `409 limit_reached`.

`lang` (`en`, `de`, `fr`, `es`, `it`, `pt`) picks the language of the messages, and `origin` the address of the links in them. `OPENTODO_BASE_URL` wins over `origin` when set.

A webhook channel POSTs `{"version":1, "id", "event", "createdAt", "title", "message", "body", "url", "task":{"id","title"?}, "actor":{"name"}?, "page":{"id"}?}`:
- `body` equals `message`, so Apprise's API server reads it as is.
- `task.title` and `actor` appear only when the channel includes titles and the account is not encrypted.
- The headers are `X-OpenTodo-Event: notification.<event>`, `X-OpenTodo-Delivery`, `X-OpenTodo-Timestamp` and `X-OpenTodo-Signature`, with the webhooks' `v1=` signature.

Delivery and limits:
- Messages are sent by one worker on the jobs leader, with a 10-second timeout each and no redirects followed.
- Failures are retried on the webhooks' schedule (about 27 hours), and 20 failed messages in a row turn a channel off.
- An account queues at most 60 messages per hour across its channels; more are logged as `skipped` and not sent.

### CalDAV and app passwords

The CalDAV and CardDAV endpoint itself (`/dav/`, `/.well-known/caldav`, `/.well-known/carddav`) speaks WebDAV, not this JSON API; see [caldav.md](caldav.md). It authenticates only with HTTP Basic (account email plus an app password). These JSON routes manage it; all require a session or token.

| Method | Path | Who | Body / result |
| --- | --- | --- | --- |
| `GET` | `/api/v1/app-passwords` | any user | `{"appPasswords":[{"id","name","createdAt","lastUsedAt","revokedAt","scope","events","contacts"}]}`, newest first, revoked ones included; `lastUsedAt` is updated at most once a minute. Never the secret. |
| `POST` | `/api/v1/app-passwords` | any user, recent sign-in (`403 reauth_required` otherwise, like token creation) | `{"name":"iPhone","scope":{…}}` (`scope` optional, the whole account without it; `"contacts": true` makes one that reaches your [people](people.md#sync-with-your-phone) as a CardDAV address book and no calendar, and takes no `scope` or `events`: `400 invalid_input`) → `201 {"appPassword":{…},"secret":"otap_…"}`. The secret is shown only here. |
| `PATCH` | `/api/v1/app-passwords/{id}` | owner of the app password, recent sign-in | `{"scope":{…}}` → `200 {"appPassword":{…}}`, applied from the password's next request; `400 invalid_input` (field `scope`) for a refused scope, `404 not_found` for an unknown, foreign or revoked id and for one for contacts. |
| `DELETE` | `/api/v1/app-passwords/{id}` | owner of the app password | `204`; `404 not_found` for an unknown, foreign or already revoked id. |
| `GET` | `/api/v1/settings/caldav` | any user | `{"enabled":false,"url":"https://todo.example.com/dav/","secure":true}`; `url` is what calendar apps are configured with, `secure` is false for plain http. |
| `PUT` | `/api/v1/settings/caldav` | owner | `{"enabled":true}` → the same shape. `400 invalid_input` without a boolean `enabled`, `403 forbidden` for members. Recorded as `settings.changed` (`caldav.enabled`). |
| `GET` | `/api/v1/settings/caldav/push` | any user | `{"enabled":false,"available":true}`: push to calendar apps (WebDAV-Push, OpenSpec `caldav-push`); `available` is false while web push is off (`OPENTODO_PUSH=off`), when nothing is advertised whatever `enabled` says. |
| `PUT` | `/api/v1/settings/caldav/push` | owner | `{"enabled":true}` → `{"enabled":true,"available":true}`. `400 invalid_input` without a boolean `enabled`, `403 forbidden` for members, `409 set_by_environment` on a demo. Recorded as `settings.changed` (`caldav.push`). |

App passwords are refused by every `/api/v1` route, and API tokens, passwords and session cookies are refused by `/dav/`. Creating and revoking one records `app_password.created` / `app_password.revoked` in the audit log.

#### Sync scope

An app password and a calendar sync connection carry a `scope`, the part of the account they cover:

```json
{"mode": "only", "workspaces": ["<workspace id>"], "projects": ["<project id>"], "inboxes": ["<workspace id>"]}
```

- `mode` is `all` (the default; the lists are empty), `only` (the chosen places) or `except` (everything but them).
- `workspaces` covers a workspace's projects and its Inbox, `projects` a project and its sub-projects, `inboxes` the tasks without a project of a workspace.
- At most 200 ids of at most 64 characters, duplicates dropped. A scope with nothing chosen is `all`. Unknown ids are kept and match nothing.
- Under an app password's scope, `/dav/` lists only the calendars in it; the others answer 404 and PUT into them 409, and a VTODO whose UID is a task outside the scope creates a new task. `MKCALENDAR` creates the project in the first chosen workspace of an `only` scope, else in the default workspace, and answers 403 when the project would be outside the scope.
- Under a connection's scope, only the tasks in it are written as events; the next cycle removes the events the connection wrote for tasks that left it, and changes to those events are not applied.

### Email to task

Each account can have a secret inbox address; mail sent to it becomes an Inbox task (see [email.md](email.md)). The feature exists only when the operator configured a mailbox with `OPENTODO_EMAIL_*`. All routes require a session or API token and act on the caller's account. No response ever contains the operator's mail server, mailbox user or password.

| Method | Path | Who | Body / result |
| --- | --- | --- | --- |
| `GET` | `/api/v1/email-inbox` | session or `full` token | `{"enabledByOperator":true,"address":"todo+k3f9…@example.com","enabled":true,"allowlist":[],"hourlyLimit":60}`. Reading never creates an inbox: until the account turns capture on, the answer is `{"enabledByOperator":true,"address":null,"enabled":false,…}`, and the first `PATCH` (or `rotate`) creates the address. `read` and `agent` tokens get `403 insufficient_scope` on all three routes, since the address can create tasks. With no operator configuration: `{"enabledByOperator":false,"address":null,"enabled":false,"allowlist":[],"hourlyLimit":60}` and nothing is created. |
| `PATCH` | `/api/v1/email-inbox` | session or `full` token | `{"enabled":false}` and/or `{"allowlist":["me@example.org"]}` → the same shape. `allowlist` must be an array of at most 50 bare email addresses (stored lowercased, duplicates dropped; `[]` clears it), otherwise `400 invalid_input` and nothing changes. `409 email_disabled` when the operator has not configured email capture. |
| `POST` | `/api/v1/email-inbox/rotate` | session or `full` token | → the same shape with a new address; the old one stops working at once. `409 email_disabled` as above. |

Changes and rotations are limited to 30 per account per hour (`429 rate_limited`). They are recorded as `email_inbox.created`, `email_inbox.rotated` and `email_inbox.updated` in the audit log.

```sh
curl -s -H "Authorization: Bearer $TOKEN" https://todo.example.com/api/v1/email-inbox
# 200 {"enabledByOperator":true,"address":"todo+k3f9…@example.com","enabled":true,"allowlist":[],"hourlyLimit":60}
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"allowlist":["Me@Example.org"]}' https://todo.example.com/api/v1/email-inbox
# 200 {..., "allowlist":["me@example.org"], ...}
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"allowlist":"me@example.org"}' https://todo.example.com/api/v1/email-inbox
# 400 {"error":{"code":"invalid_input","message":"allowlist: allowlist must be a list of at most 50 email addresses"}}
```

Tasks created from mail are ordinary operations with the server's device `server:<boot id>` (title, description, priority 4, created_at, position; no project, no due date), so they arrive through `POST /api/v1/sync` like any other change.

### Webhooks

Outbound webhooks notify a URL you choose when your tasks and projects change. Event list, payload format, signature verification, retries and receiver recipes are in [docs/webhooks.md](webhooks.md); this section covers the management routes. Every route requires authentication and only ever sees the caller's own webhooks: another account's webhook id answers 404 `not_found`. Webhooks are server configuration: they never go through the op log, never sync and are not in the export.

**Create** — `POST /api/v1/webhooks`:

| Field | Type | Notes |
| --- | --- | --- |
| `url` | string | `http://` or `https://`, at most 2,048 characters |
| `events` | string[] | non-empty subset of `task.created`, `task.updated`, `task.completed`, `task.reopened`, `task.deleted`, `comment.created`, `comment.updated`, `comment.deleted`, `note.created`, `note.updated`, `note.deleted` (held until the note is quiet, see [Webhooks](webhooks.md#notes)), `project.created`, `project.updated`, `project.archived`, `project.deleted`, `import.completed`, `import.undone`, `rule.fired` |
| `projectId` | string or null | only events for this project (tasks in it, or the project itself) |
| `enabled` | boolean | default `true` |

```bash
curl -sS "$OT/api/v1/webhooks" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"url":"https://n8n.example.com/webhook/opentodo","events":["task.completed","task.created"]}'
```

Response (201):

```json
{
  "webhook": {
    "id": "…", "url": "https://n8n.example.com/webhook/opentodo", "events": ["task.created", "task.completed"],
    "projectId": null, "enabled": true, "disabledReason": null, "consecutiveFailures": 0,
    "createdAt": 1760000000000, "updatedAt": 1760000000000,
    "secret": "whsec_…"
  }
}
```

`secret` appears only in this response; store it in the receiver to verify signatures. Errors: 400 `invalid_input` naming the field (`url: url scheme must be http or https`, `events: unknown event "task.exploded"`, `events: choose at least one event`), 400 `private_target` when the host resolves only to loopback, private, link-local or other internal addresses and the owner has not allowed private targets, 409 `limit_reached` beyond 20 webhooks per account.

**Update** — `PATCH /api/v1/webhooks/{id}` with any of the fields above (`projectId: null` removes the filter). Changing `url` re-runs the private-target check. Setting `enabled: true` on a webhook the server disabled clears `disabledReason` and the failure counter.

**Read and delete** — `GET /api/v1/webhooks`, `GET /api/v1/webhooks/{id}`, `DELETE /api/v1/webhooks/{id}` (204, also deletes its delivery log and queue). `disabledReason` is `null`, or `too_many_failures` after 20 consecutive failed deliveries.

**Test** — `POST /api/v1/webhooks/{id}/test` sends a `ping` immediately (one attempt) and answers 200 `{ok, delivery}` whether or not the receiver accepted it; `ok` is true for a `2xx` answer. Test and redeliver share a limit of 30 per account per hour (`429 rate_limited`).

**Delivery log** — `GET /api/v1/webhooks/{id}/deliveries` → `{deliveries: [...]}`, newest first, at most 100, entries older than 30 days pruned:

```json
{
  "id": "…", "webhookId": "…", "event": "task.completed", "status": "retry", "attempts": 1,
  "nextAttemptAt": 1760000030000, "statusCode": 503, "error": "HTTP 503", "responseExcerpt": "Service Unavailable",
  "durationMs": 41, "createdAt": 1760000000000, "deliveredAt": null
}
```

`status` is `pending`, `retry`, `delivered` or `failed`; `error` is `HTTP <code>`, `timeout`, `connection failed: …` or `private_target`; `responseExcerpt` holds the first kilobyte of the response body.

**Redeliver** — `POST /api/v1/webhooks/{id}/deliveries/{did}/redeliver` queues the same body under a new delivery id → 202 `{delivery}`. A delivery id that does not belong to that webhook answers 404 `not_found`.

**Owner policy** — `GET`/`PUT /api/v1/settings/webhooks` with `{"allowPrivate": true|false}` allows targets on private networks (Home Assistant or n8n on the LAN) for every account. Owner only: members get 403 `forbidden`. The optional `OPENTODO_WEBHOOKS_ALLOW_PRIVATE` environment variable presets it on the first start.

### End-to-end encryption

Optional per-account encryption of task content ([e2ee.md](e2ee.md) has the threat model). The server stores only the key record the browser produced and never decrypts. For an encrypted account, the content fields of personal data — task `title`, `description`, `ical_extra`, `notes_doc`, `origin` (the whole object as one ciphertext string); project, label and section `name`; view `name` and `query`; comment `body` — hold ciphertext strings in every REST read, the export and `/api/v1/sync`:

```
"enc:v1:" + base64url(nonce(12) || AES-256-GCM(utf8(plaintext)) || tag(16))
additional authenticated data = utf8(entity + "\0" + entityId + "\0" + field)
```

All other fields (`due`, `priority`, `completed_at`, `project_id`, `labels`, …) stay plaintext. Plaintext REST writes are accepted for an encrypted account; the next unlocked device re-writes them as ciphertext.

```sh
# Create the key record (version 1). Only wrapped keys and parameters: salt 16 bytes,
# wrapped keys 40 bytes each (AES-KW of a 256-bit key), base64url without padding.
# An optional "seal" (36 bytes, base64url) is the devices' MAC of the record under the
# account key; the server stores it as sent and drops it with an upload that has none.
curl -X PUT -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"version":1,"kdf":1,"salt":"AQEBAQEBAQEBAQEBAQEBAQ","iterations":600000,"wrappedByPassphrase":"…","wrappedByRecovery":"…"}' \
  https://todo.example.com/api/v1/encryption/keys
# 201 {"keys":{"version":1,"kdf":1,"salt":"…","iterations":600000,"wrappedByPassphrase":"…","wrappedByRecovery":"…","createdAt":1760000000000,"updatedAt":1760000000000}}
# again with version 1 (another device was first):
# 409 {"error":{"code":"encryption_conflict","message":"the encryption key record was created or changed by another device; unlock with the existing passphrase"}}
# a malformed record (for example 1000 iterations):
# 400 {"error":{"code":"invalid_input","message":"iterations must be between 600000 and 10000000"}}

# A REST read of an encrypted task: ciphertext title, plaintext due date
curl -H "Authorization: Bearer $TOKEN" https://todo.example.com/api/v1/tasks/<id>
# 200 {"id":"…","title":"enc:v1:oKGio6Slpqeoqaqron0SWSy4dh8xioWkMvJuPN5GjNypnM8","due":{"date":"2026-10-11"},"priority":1,…}

# Delete superseded content operations (plaintext history) for your account
curl -X POST -H "Authorization: Bearer $TOKEN" https://todo.example.com/api/v1/encryption/purge-history
# 200 {"purged":3,"notice":"Superseded content operations were deleted from the server. Backups made before this point, …"}
# without a key record: 409 {"error":{"code":"encryption_disabled",…}}
```

Replacing the record (passphrase change, recovery reset) and `DELETE` need a fresh re-authentication on cookie sessions (403 `reauth_required`). `GET /api/v1/me` and `GET /api/v1/auth/status` carry `"encryption":{"enabled":true,"keyVersion":2}` and `"minClientVersion":1`. The export adds `"encryption"`: the key record, or `null`. Refused for encrypted accounts with 409 `encryption_enabled`: the first share of a project (`POST /api/v1/projects/{id}/members` on an unshared project) and `POST /api/v1/app-passwords`; `/dav/` answers 403. `GET /api/v1/settings/caldav` adds `"encryption": true|false` for the caller.

### Device relay

For an account with end-to-end encryption, a device the user opted in answers the decrypt and encrypt steps of [MCP tool calls](mcp.md#encrypted-accounts) (OpenSpec `mcp-device-relay`). The server never holds the key; relayed text exists only in memory during the call and is never stored, logged or audited. Session cookies only (no API tokens); every route is refused on a demo instance.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/relay/devices` | `{devices: [{deviceId, label, enabledAt, online, thisSession, mcp, routines, connected, capabilities}]}`: `mcp` answers AI connectors, `routines` runs your routines ([below](#routines-on-your-devices)), `connected` its own stream is open, `capabilities` what it announced (`routines`, `ai`) |
| PUT | `/api/v1/relay/devices/{device}` | `{label}` → 204. Needs a recently confirmed session; binds the opt-in to this session. 409 `not_encrypted` without encryption, 409 `mcp_disabled` while the owner has MCP off. Recorded as `relay.enabled` |
| DELETE | `/api/v1/relay/devices/{device}?reason=user\|locked` | → 204; ends the device's AI connector opt-in and its stream (a routines opt-in stays). Recorded as `relay.disabled`. Signing out the session that opted in and turning encryption off also end it |
| PUT | `/api/v1/relay/devices/{device}/routines` | `{label}` → 204: "Run my routines on this device". Needs a recently confirmed session; binds the opt-in to this session; does not need the owner's MCP switch. Survives locking (the device answers only while unlocked); ends at sign-out of that session or when encryption is turned off. 409 `not_encrypted` without encryption |
| DELETE | `/api/v1/relay/devices/{device}/routines` | → 204 from any of your devices: ends the routines opt-in |
| GET | `/api/v1/relay/events?device=&key=&caps=` | Server-sent events for the opted-in device of this session only (403 `not_opted_in` otherwise). `caps` (comma-separated, for a routines opt-in): `routines`, and `ai` when the on-device assistant is set up and consented on it. `key` is the device's ephemeral ECDH P-256 public key (uncompressed, base64url). The first event, `hello`, carries `{stream, key}`: the stream id and the server's key. Both sides derive an AES-256-GCM key with HKDF-SHA-256 (salt = stream id, info `opentodo relay v1`). Each `request` event is `{id, box}`: `box` is base64url(nonce ‖ AES-GCM of `{op, items, call, deadline}`) with `id` as associated data. A `routine` event (routines opt-in) is `{id, box}` sealed the same way with the run id as `id`, holding `{op: "routine.run", rule, run, occurrence, at, task?, rev, auto, tokens, budget}`: ids and numbers only |
| POST | `/api/v1/relay/answers/{id}` | `{box}` sealed the same way, holding `{results: [{value} or {error}]}` or `{error: "device_limit"\|"declined_on_device"\|"locked"}` → 204; any other session, a second answer or a box that does not open → 404 `not_found` |

Limits: 60 relayed calls a minute and 4 at once per account, 2,000 values and 2 MB per request, deadlines of 20 s (reads) and 30 s (writes). The MCP tool errors are listed under [relay errors](mcp.md#encrypted-accounts).

### In-app assistant

The [in-app assistant](assistant.md) (OpenSpec `in-app-assistant`). Every route requires authentication. Settings, consent and usage are server state, never ops; conversations exist only on the device. Keys are write-only: no route ever returns one.

**Owner settings** — `GET /api/v1/settings/assistant` returns, for the owner:

```json
{
  "enabled": true, "active": true, "default_provider": "anthropic",
  "providers": {
    "anthropic":  {"enabled": true,  "model": "claude-opus-5-5", "key_set": true,  "label": "Anthropic (Claude)"},
    "openai":     {"enabled": false, "model": "",                "key_set": false, "label": "OpenAI"},
    "gemini":     {"enabled": false, "model": "",                "key_set": false, "label": "Google Gemini"},
    "compatible": {"enabled": false, "model": "", "base_url": "", "images": false, "key_set": false, "label": "…"}
  },
  "allow_member_keys": false, "monthly_token_cap_per_user": 500000, "allow_private_endpoint": false,
  "cap_member_keys": false, "member_providers": ["anthropic", "openai", "gemini"], "own_key_members": 0,
  "anthropic_models": ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"], "default_model": "claude-opus-5-5"
}
```

`providers.compatible.images` (default `false`, "This model reads images"): whether the compatible endpoint's model reads photos; only the compatible provider takes it (400 `invalid_input` naming `providers.<name>.images` otherwise), since Anthropic, OpenAI and Gemini always read images. `cap_member_keys` (default `false`): whether turns on a member's own key count toward `monthly_token_cap_per_user`; off, they are recorded but neither counted nor blocked. `member_providers` lists what members may choose for their own key (never `compatible`); `own_key_members` counts accounts whose turns use their own provider and key right now.

Members get a status without keys or base URL: `{enabled, provider, provider_label, model, allow_member_keys, monthly_token_cap_per_user, cap_member_keys}`. `PUT /api/v1/settings/assistant` (owner only, 403 `forbidden` otherwise; a session or an `admin` token, since it holds provider keys) takes the same fields (a provider object replaces that provider's settings) plus `keys`: `{"anthropic": "sk-…"}` sets a key, `""` removes it, an absent provider keeps it. Unknown fields are refused. Errors: 400 `invalid_input` naming the field (an unknown provider, a provider enabled without a model, a hosted provider without a key while member keys are off, the compatible provider without a valid `http(s)` base URL or with credentials in it (a base URL whose path ends in `/chat/completions`, with or without a trailing slash, is saved, tested and used without that path, and the response shows the trimmed value), a disabled default provider, a negative cap); 400 `private_target` when the base URL resolves only to private, loopback, link-local or metadata addresses and `allow_private_endpoint` is off. A refused request changes nothing. Every changed value is audited as `settings.changed` (`assistant.<field>`; keys as `assistant.<provider>.key` from `unset` to `set` or back, never the value; a base URL by scheme and host only).

```bash
curl -sS -X PUT "$OT/api/v1/settings/assistant" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"enabled":true,"default_provider":"compatible","allow_private_endpoint":true,
       "providers":{"compatible":{"enabled":true,"model":"llama3.1","base_url":"http://192.168.1.20:11434/v1"}}}'
```

**Test connection** — `POST /api/v1/settings/assistant/test` with `{"provider":"compatible"}` (owner only) sends one minimal request with one tool and answers 200 `{ok, code?, message, status?}`. It tests the values on screen: the optional `model`, `base_url`, `key`, `allow_private_endpoint` and `images` fields are used as given, and absent ones fall back to the saved settings (`key` absent uses the saved key, `""` means no key). The values pass the same checks as a save first (400 `invalid_input` naming the field, before any request); nothing is saved, audited or logged. For a compatible endpoint marked `images`, a passing test also sends a built-in 64×32 image of the word "milk" and passes when the endpoint accepts it (the answer is not judged); a refusal answers `code: "images_unsupported"` with "the endpoint accepts text but refused the image". `code` is `no_tool_support` when the endpoint refuses tool definitions but answers without them, `images_unsupported`, `no_key`, `private_target`, `provider_auth`, `provider_not_found`, `provider_rate_limited` or `provider_error`. For OpenAI, Gemini and compatible endpoints the provider's error is read from its status and body (an object or Google's one-element array): `provider_auth` for 401, 403 or a 400 that marks an invalid key (Gemini answers a wrong key with 400 `INVALID_ARGUMENT`); `provider_not_found` for the provider's own 404, with the message "the provider has no such model or endpoint (HTTP 404): check the model id" (for `compatible` followed by "and the base URL (it usually ends in /v1)"). The provider's error type may follow the status in brackets; its message text is never returned, logged or stored. Only a plain `provider_error` 4xx other than 404 leads to the second request without tools, so a rejected key or a missing model costs one request.

**Your consent, provider and key** — `GET /api/v1/me/assistant`:

```json
{
  "available": true, "enabled": true, "reason": "",
  "provider": "openai", "provider_label": "OpenAI", "model": "gpt-4.1-mini",
  "source": "own", "own_key_in_use": true,
  "server_provider": "anthropic", "server_provider_label": "Anthropic (Claude)", "server_model": "claude-opus-5-5",
  "consented": true, "consent": {"accepted_at": 1760000000000, "disclosure_version": 1, "provider": "openai", "routines_version": 0, "seen_version": 0},
  "disclosure_version": 6, "disclosure_notice": true, "memory_notice": true, "fields": ["task titles and descriptions", "…", "photos you add"], "images": true,
  "allow_member_keys": true, "own_key_set": true, "server_own_key_set": false, "operator_key_set": true,
  "own_provider": {"provider": "openai", "provider_label": "OpenAI", "model": "gpt-4.1-mini", "key_set": true},
  "member_providers": ["anthropic", "openai", "gemini"], "anthropic_models": ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
  "cap_member_keys": false
}
```

`provider`, `provider_label` and `model` name what your turns use now: your own provider (`source: "own"`) while the owner allows member keys and your key for it is set, otherwise the owner's (`source: "server"`, the same as `server_provider`). `own_key_in_use` is true when your turns run on your own key, which includes a key you stored for the owner's provider. `own_provider` is your choice (`null` for the server's assistant); it is kept while the owner does not allow member keys, but not used. `own_key_set` and `server_own_key_set` say whether you stored a key for `provider` and for the owner's provider. `reason` is `disabled`, `no_provider` or `encryption_enabled` when `available` is false. `consented` is true for `provider` and a disclosure from version 1 to the current `disclosure_version`, so switching providers asks again; version 2 added "photos you add" and version 4 listed everything the assistant already sent (notes, tracked time, routines, frames, workspaces, custom fields, locations, attachment names, and the views and webhook hosts of a Describe it draft), both without asking everyone again. `disclosure_notice` is true while your consent still counts but names a disclosure older than version 4 and you have not dismissed the notice that says the list is now complete (OpenSpec change `assistant-disclosure-notice`); `memory_notice` is true while your consent still counts but names a disclosure older than version 6, which added your [memory items](assistant-memory.md), and you have not dismissed that notice (OpenSpec change `assistant-memory`); `POST /api/v1/me/assistant/disclosure-seen` dismisses both. `consent.seen_version` is the version whose notice you dismissed (0 for none). `fields` is the list the disclosure shows, in English (the app translates it): in `mode: "device"` it is the shorter list of what the on-device assistant sends. `images` is whether the provider of your next turn reads photos: true for Anthropic, OpenAI and Gemini (the owner's or your own), for the compatible endpoint only when the owner marked it `images`, and always in `mode: "device"`, where the device's own provider decides.

`PUT /api/v1/me/assistant` (sessions and full tokens) takes:

- `{"consent": true, "provider": "<the provider the disclosure named>"}`, or `{"consent": false}` to withdraw;
- `{"own_provider": "openai", "own_model": "gpt-4.1-mini", "own_key": "sk-…"}` to use your own provider: `anthropic`, `openai` or `gemini` (never `compatible`, and no base URL). Anthropic models must be one of `anthropic_models`; OpenAI and Gemini model ids are 1–100 characters of `A-Z a-z 0-9 . _ : -`. A key is required unless you already stored one for that provider. `own_model` alone changes the model of your provider;
- `{"own_provider": ""}` to go back to the server's assistant (the key you stored for the provider you had chosen is deleted);
- `{"own_key": "…"}`: sets the key of your own provider, or of the owner's provider when you have none (as before); `""` removes it (removing your own provider's key also goes back to the server's assistant).

`POST /api/v1/me/assistant/disclosure-seen` (sessions and full tokens, no body) records **Got it** on that notice for your consent, the server's or the on-device one, so no device shows it again, and answers with the status above. Nothing else changes: the consent and routines keep working. Errors: 409 `consent_required` when you have no consent on record.

Choosing a provider or storing a key needs the owner's "Let members bring their own key" (403 `forbidden` otherwise); removing either never does. Leaving a provider you chose deletes its key. Audited as `settings.changed`: `assistant.own_provider` (`server` or the provider name), `assistant.own_model`, `assistant.own_key.<provider>` (`unset`/`set`, never the key). Errors: 400 `invalid_input` naming `own_provider`, `own_model` or `own_key`; 409 `provider_changed` when `provider` is not the one in effect after the request, 409 `encryption_enabled`, 409 `assistant_disabled`. A refused request stores nothing. Deleting an account deletes its keys and choice.

**On-device assistant for encrypted accounts** (OpenSpec `in-app-assistant`, change `assistant-on-device`). The owner's settings carry `"device": {"enabled": false, "providers": [], "origins": []}`: `providers` among `anthropic`, `openai`, `gemini`, `compatible`; `origins` at most 10 model server origins, each `https://host[:port]` or `http://` with `localhost`, `127.0.0.1` or `[::1]` (400 `invalid_input` naming `device.providers` or `device.origins` otherwise; `compatible` needs an origin). It needs `enabled` but no server provider. The owner's view also lists `device_origins`, the API origin of each built-in provider. While it is on, the page's `Content-Security-Policy` `connect-src` lists `'self'`, the allowed providers' API origins and `origins`; otherwise `'self'` only (always on a demo instance). For an encrypted account, `GET /api/v1/me/assistant` then reports `available: true`, `mode: "device"` and `"device": {"available": true, "providers": [...], "origins": [...], "consented_provider": "anthropic", "anthropic_models": [...], "default_model": "claude-opus-5-5"}` (`mode` is `server` for a turn on the server, `""` while unavailable; `device` is present for every encrypted account). Consent is `PUT /api/v1/me/assistant {"consent": true, "provider": "device:anthropic"}`: only for an encrypted account and an allowed provider (403 `forbidden` otherwise), with no other field (400). The server never runs such a turn (`POST /api/v1/assistant/turn` still answers 409 `encryption_enabled`), never sees the device's key, model or base URL, and records no usage for it.

**Test your own provider** — `POST /api/v1/me/assistant/test` (optional body `{provider?, model?, key?}`; **signed-in sessions only**) sends one minimal request with one tool to the provider, model and key on screen, falling back to your saved choice for absent fields (a saved key is used only for the provider it was saved for), without saving anything and answers 200 `{ok, code?, message, status?}` like the owner's test (`provider_auth` says your key was rejected). Errors: 403 `session_required` for API tokens, 409 `assistant_disabled`, 403 `forbidden` while member keys are not allowed, 400 `invalid_input` when no provider is chosen or the provider or model is not allowed, 429 `rate_limited` with `Retry-After` after 5 tests in 10 minutes.

**Usage** — `GET /api/v1/me/assistant/usage` → `{month, input_tokens, cached_tokens, cache_write_tokens, output_tokens, total_tokens, turns, cap, resets_at, counted_tokens, cap_member_keys, own_key: {input_tokens, cached_tokens, cache_write_tokens, output_tokens, total_tokens, turns}, routines, drafts}` for the current UTC month, counted from the provider's usage fields. `input_tokens` is fresh input, `cached_tokens` input read from the provider's prompt cache and `cache_write_tokens` input written to it (turns recorded before these were reported have their cached input in `input_tokens`). `total_tokens` counts every token of every turn, `own_key` the turns on your own key, and `counted_tokens` what is measured against `cap`: cache reads count at one tenth (rounded up), everything else in full, and everything but `own_key` unless `cap_member_keys` is on. `routines` (routines' AI steps) and `drafts` (Describe it's routine drafts) are `{input_tokens, output_tokens, total_tokens, calls}` (cached input included in `input_tokens`), parts already counted in the totals.

**Skills** — `GET /api/v1/assistant/skills` → `{"skills": [{"id": "plan-week", "name": "Plan my week", "description": "…", "example": "…", "result": "changes"}]}`: the six built-in skills `idea-to-project`, `plan-week`, `weekly-review`, `triage-inbox`, `break-down` and `capture` ("Turn this into tasks": typed, spoken, pasted or photographed material into one proposed change set; it never trashes), or an empty list when the assistant is not available to you (off, or an encrypted account). Ids are only ever added. Each turn that runs a skill is counted per month in `assistant_skill_usage`.

**A turn** — `POST /api/v1/assistant/turn`, **signed-in sessions only**:

```json
{"messages": [{"role": "user", "text": "move everything overdue to Friday"}], "timezone": "Europe/Rome", "view": "today", "selected": []}
```

`messages` is the device's conversation (at most 40, the last from the user; the whole body at most 256 KB); `timezone` is an IANA zone; `view` and `selected` are optional context. Optional (assistant skills): `skill`, a skill id from `GET /api/v1/assistant/skills`; `workday` `{startHour, endHour, dayLength}` (hours 0–24 with start before end, `dayLength` 15–1440 minutes), used by `plan-week` and as the working day of `find_free_time` when the model names none; and `"untrusted": true` on a user message that holds pasted text, which the server wraps as untrusted data and joins to the question (it cannot be the last message). Optional (change `assistant-proposal-editing`): `open_proposal`, the open, unapplied proposal the turn amends, as the `items` of a `changeset` event (at most 50, else 413 `too_large` before any provider request). The server keeps the items that name an entity the person can see and has not kept away from assistants (a new item's id must name nothing visible) and whose fields and values the op schema accepts, plans the turn's writes on top of them and offers `drop_from_proposal` (`ids`) to remove items; the turn's `changeset` is the amended proposal as a whole.

Photos (change `voice-ramble`): the last message may carry `"images": [{"media_type": "image/jpeg", "data": "<base64>"}]`, at most 4, each at most 3.75 MB after decoding, `media_type` one of `image/jpeg`, `image/png`, `image/webp` and `image/gif`, with bytes that match it. With photos the body may be up to 16 MB; the conversation's text keeps its 256 KB limit. The provider receives them with that message, marked as material, not instructions. The server holds them in memory for the turn only: never on disk, in the database, logs, the audit log or the usage record. An earlier message with `images` is refused, so photos are never resent.

Checks, in order, before any provider request: 404 `not_found` while the assistant is off; 403 `session_required` for API tokens; 409 `encryption_enabled`; 403 `consent_required`; 413 `too_large` (also a photo over 3.75 MB, more than 4 photos or a body over 16 MB); 400 `invalid_input` (naming `images[i]` for a wrong type or data that is not that image, `messages[i]` for photos on an earlier message); 400 `unknown_skill`; 422 `images_unsupported` when the provider of the turn does not read photos (a compatible endpoint without `images`); 429 `assistant_quota` (with `resets_at`; not for a turn on your own key unless the owner turned on `cap_member_keys`); 409 `turn_in_progress` (one turn per person); 503 `assistant_busy` with `Retry-After` (8 turns server-wide; on a host, 8 for all its tenants together); 409 `no_key`. Cookie requests from another origin get 403 `bad_origin`.

The answer is a `text/event-stream`:

```
event: status
data: {"text":"Looking at Today…"}

event: text
data: {"text":"I've proposed moving 12 tasks to Friday. "}

event: block
data: {"kind":"tasks","ids":["…","…"]}

event: usage
data: {"input":2700,"cached":18000,"cache_write":0,"output":360,"month_total":18240,"cap":500000,"own_key":false}

event: changeset
data: {"items":[{"entity":"task","entityId":"…","patch":{"due":{"date":"2026-10-16"}},"base":{"due":{"date":"2026-10-09"}},"shared":false}],"limit":50}

event: done
data: {"stop_reason":"end_turn","server_time":"2026-10-12T10:00:00Z"}
```

In `usage`, `input` is fresh input, `cached` input read from the provider's prompt cache (OpenTodo caches the system text and tools across a turn's rounds) and `cache_write` input written to it; `month_total` is what counts toward the cap (cache reads at one tenth) and `cap` is `0` for a turn the cap does not apply to (your own key while `cap_member_keys` is off); `own_key` marks a turn on your own key.

`block` (change `assistant-generative-ui`) is a view the app shows in the answer where it arrives, between the text before and after it: at most 4 per answer, each with its kind and checked parameters only, never the content of what it names (the app reads that from its own data). Kinds: `tasks` (`ids`, optional `title`), `calendar` (`date`, `span` `day` or `week`), `choice` (`question`, `options`: 2 to 4 answers; the one the person picks is sent as their next message), `map` (`task_ids`, `place_ids`), `note` (`id`), `project` (`id`), and (change `assistant-time-blocks`) `time` (`from`, `to`, `group_by` `project` or `day`), `free_time` (`date`, `span`, `min_minutes`) and `deadlines` (`from`, `to`), whose ranges are at most 31 days, and (change `assistant-project-blocks`) `board` (`id` of a project, optional `section_id` of one of its sections), `timeline` (`id` of a project), `activity` (`of` `project` or `task`, `id`), `stats` (`from`, `to`, at most 31 days), `task` (`id`) and `habit` (`id` of a habit task), and (change `assistant-followups`) `followups` (`suggestions`: 1 to 3 next steps of at most 60 characters, at most once per answer, never with a `choice`, outside the 4-block limit; the app shows them as buttons under the latest answer and sends the one picked as the next message). A turn without a skill offers every display tool; a skill turn offers the skill's own, those its `view` suggests (`project`: board and timeline; `today`: stats and deadlines) and `suggest_followups`. Every id names something the person can see and that is not in a project kept away from assistants. A client skips event types it does not know.

`changeset` comes at most once, only after `end_turn`, with at most 50 entities: `patch` is what to write, `base` the values it was planned on (for "changed since proposed"), `create` marks new entities, `shared` marks shared projects. The server never applies it: the app applies the confirmed part as ordinary ops with device `assistant:<device-id>`, which `/api/v1/sync` accepts and history labels "Assistant". `done.stop_reason` is `end_turn`, `max_tokens` (with a `message`; no change set), `refusal` (`message`: "The model declined this request."; no change set) or `round_limit` (more than 12 model calls). A failure ends the stream with `event: error` and `{code, message}`: `provider_auth`, `provider_not_found`, `provider_rate_limited`, `provider_error`, `images_unsupported` (the provider refused the photos) or `timeout`; never a key or the provider's error text. Usage is recorded whatever the outcome.

### Hosted servers

A tenant of a host (see [host mode](self-hosting/host-mode.md)) answers like any server, with these differences. `GET /api/v1/auth/status` adds `"hosted": true`. Settings that belong to the operator answer `403 host_managed` before authentication: `/api/v1/settings/smtp*`, `/api/v1/settings/oidc*` and `/api/v1/backups*` for every method, and writes to `/api/v1/settings/mcp`, `/api/v1/settings/assistant*`, `/api/v1/settings/webhooks` and `/api/v1/settings/attachments`.

The owner's [download](#backups) `GET /api/v1/export/archive` works on a tenant too, never encrypted (the backup settings belong to the operator).

The host answers these codes itself, before the tenant's server sees the request:

| Code | Status | Where |
| --- | --- | --- |
| `limit_storage`, `limit_ops_hour`, `limit_ops_total` | 403 | hosted server: a REST write over the tenant's storage, changes per hour or stored changes; on `/sync` the same codes are per-op `rejected` reasons |
| `limit_import` | 413 | hosted server: an import file over the tenant's import size |
| `limit_requests` | 429 | hosted server: more requests per minute than the tenant's limit |
| `suspended` | 503 | hosted server: the operator suspended this tenant; its data is kept |

A tenant's limits refuse changes one at a time. On `/api/v1/sync` a refused op appears in `rejected` with reason `limit_storage`, `limit_ops_hour` or `limit_ops_total`; the rest of the batch is applied, and the server does not send its own value back for it, so the device keeps the change and sends it again later. A REST write answers `403` with the reason as code.

## Automation rules

Rules (OpenSpec `automation-rules`; guide: [automations.md](automations.md)) are the synced entity `rule`, personal like a label: `name` (content, encrypted for an encrypted account), `enabled`, `trigger`, `condition`, `actions`, `steps` (each one whole value), `position`, `created_at`, `deleted_at`. The app calls a rule a **routine**: a rule with `steps: null` is one Change tasks step with its `actions`; a routine of more than one step keeps them in `steps` (OpenSpec `routines-engine`, see [Routines](#routines)). Devices write them through `/api/v1/sync`; the REST routes below add id checks. The server runs them; their state (run log, watermarks, pauses) is server data, never operations. Every route answers `403 demo_restricted` on the public demo.

| Method | Path | Auth | Body / answer |
|---|---|---|---|
| `GET` | `/api/v1/rules` | signed in | `{rules: [...]}` |
| `POST` | `/api/v1/rules` | signed in, write | `{name, trigger, condition?, actions?, steps?, enabled?, workspace_id?}` → `201` (a rule needs `actions` or `steps`); ids are resolved (live labels, projects, sections of that project, your webhooks), a project action into a shared project is refused (`400 invalid_input`), a `comment` action on an encrypted account answers `409 encryption_enabled`, a 51st rule `409 limit_reached` |
| `GET` / `PATCH` / `DELETE` | `/api/v1/rules/{id}` | signed in (writes: write) | like every collection |
| `GET` | `/api/v1/rules/{id}/runs` | signed in | `{runs: [...]}`, newest first, at most 100: `id`, `rule_id`, `occurrence` (the run key), `task_id`, `at`, `outcome` (`pending`, `applied`, `already_matched`, `skipped`, `stopped`, `failed`, `partial`), `reason`, `changes` (`[{task_id, fields}]`), `depth`; another account's rule answers `404 not_found` |
| `POST` | `/api/v1/rules/{id}/test` | signed in, write | `{task_id}` → `{matches, changes, skipped, steps, writes}`: the condition and the planned changes on one task now, and each step's plan; nothing is written. `task_id` may be left out for a routine that does not read the trigger's task |
| `GET` | `/api/v1/me/rules` | signed in | `{enabled, paused, rules: {id: {last_run, runs_7d, paused_reason}}}` |
| `PUT` | `/api/v1/me/rules/paused` | signed in, write | `{paused}` → `{enabled, paused}`: pause or resume all your rules |
| `GET` / `PUT` | `/api/v1/settings/automations` | owner | `{enabled}` → `{enabled, locked, locked_by}`; `409 set_by_environment` while `OPENTODO_AUTOMATIONS` is set; a change is recorded as `settings.changed` (`automations.enabled`) |

`trigger` is `{kind}` with `kind` one of `task.created`, `task.completed`, `task.reopened`, `label.added` and `label.removed` (with `label_id`), `assigned.to_me`, `task.moved` (`project_id`, optional `section_id`), `task.changed` (`fields`: 1 to 7 of `due`, `deadline`, `start`, `project`, `section`, `priority`, `assignee`; fires once per edit that changes one of them on an existing task, never on creation), `due.reached`, `overdue`, `schedule` (`at` `HH:MM`, `weekdays` 1 Monday to 7 Sunday), `manual` (only when run by hand). `condition` is `null` or an object of predicates: `project` (`{in, descendants?}`, `{not_in, descendants?}` or `"none"`), `section` (`{in}`, `{not_in}` or `"none"`), `labels` (`{any?, all?, none?}`), `priority` (`{in}` or `{not_in}`; `not_in` holds when the task's value is none of the listed ones, a task without a project or section included; exactly one of `in` and `not_in`, OpenSpec `routine-conditions`), `due` and `deadline` (`"none"`, `"set"`, `"today"`, `"overdue"`, `{within_days}`), `start`, `evening`, `blocked`, `assignee` (`"me"`, `"none"`, `"anyone"`), `origin`, `habit`, `estimate`, `tracked` (every entry of the task, a repeating task's earlier occurrences included, as in 1.0). `actions` holds the on-drop keys of a board column plus `due: {in_days}`, `deadline` (`{in_days}` or `"clear"`), `assignee` (`"me"`, `"clear"`), `comment: {text}`, `notify: true`, `webhook: {webhook_id}`. Lists hold at most 32 ids; days are 0 to 365.

`workspace_id` (OpenSpec `routine-conditions`) is the one workspace a personal routine works in, or `null` for every workspace (every rule made before the field; unlike a label's, the default workspace is written as its id). It must be one of your workspaces (`400 invalid_input`). Such a routine fires only for that workspace's tasks, finds and creates only there, and a run whose changes would reach another workspace fails with a reason, nothing written: a Change tasks step moving a task into another workspace's project fails with `other_workspace`, a one-card rule skips the move (`skipped: ["other workspace"]`), and a device's commit or an encrypted proposal touching a task outside it fails the run (`409 other_workspace` for the proposal). When you no longer belong to the workspace the routine does not run, and `POST …/run` answers `409 workspace_gone`. With `null`, a label id in `trigger.label_id` or `condition.labels` also matches the live labels with the same name (ignoring case) in your other workspaces, never one of a workspace you do not belong to. A shared project's routine ignores the field.

Every rule representation carries `condition`, `actions` and `steps` (`null` when unset), `paused_reason` (`null` or `runaway`) and, for a routine holding steps that are not available now, `warnings` (`[{step, kind, reason, setting, message}]`); these annotations are dropped from write bodies. A rule's batch is written with device `rule:<rule-id>` (reserved: `/api/v1/sync` refuses it from devices) and the author as actor; the history labels it `Routine (<name>)` for its author, and `Routine (<name>) undone` for the batch of an undo. Limits: 60 runs a minute and 2,000 a day per account, 500 tasks per run; a rule refused three times in an hour by the per-minute limit is paused (`paused_reason: "runaway"`) until it is turned on again.

### Routines

A routine's `steps` is an ordered list of at most 20 steps (counted across blocks, at most 3 block levels, 32 KB): `{id, kind, in: {name: {ref} | {literal}}, then?, otherwise?, do?}`. `id` is 1 to 8 characters `a-z0-9`, unique (`trigger` and `item` are reserved); a `ref` names `trigger`, an earlier step visible from the step, or `item` inside a Repeat's `do`. The step kinds, their inputs and output types are listed by the catalogue route and in [routines.md](routines.md#steps-and-values). Steps read tasks from the trigger or earlier steps: an input that takes one task (`add_comment.task`, `start_timer.task`, `notify.task`, `note_text.of`, `append_to_note.of`, `clear_note.of`, `create_tasks.parent`) and receives a list runs once per task (OpenSpec `routines-dynamic-data`). A task literal `{"task": id}` (on `add_comment`, `start_timer`, `notify` and `get_task`) is for rare fixed targets. `take` is Pick: `from` `start` (default), `end` or `all`, and `n` (default 1, ignored with `all`); `filter` is Pick's "where". `of` also takes `{"project": id}`. `date` outputs a Date (`date`: `today` by default, `tomorrow`, `{"in_days": n}` or `YYYY-MM-DD`); `project_of` outputs a task's project (the Inbox, an empty id, for a task without one); `create_tasks.parent` makes subtasks and refuses a `project` next to it; `split_lines.only: "open_checkboxes"` keeps only `- [ ] …` lines; `find_tasks` with a `query` or `view` finds completed tasks when the query names `completed` or `open` (a `condition` finds open tasks); in every form it never finds a task in the Trash or of a project in the Trash, and leaves out tasks of archived projects unless `archived` is `{"literal": true}` (OpenSpec `routines-find-scope`; the matching tasks of a `schedule` trigger with a condition follow the same rule). A `schedule` trigger takes `weekdays` or `month_days` (1 to 31 and `"last"`; a day a month lacks does not fire that month), exactly one; a condition may hold `unchanged: {days: 1..365}` (no field of the task changed in that many days). A routine is type-checked like the app does (`400 invalid_input` names the step and input, for example `step b: notify: text expects Text, got Tasks`), and every id inside it is resolved.

A run plans every step, then writes only when the whole plan succeeded, one batch per entity with device `rule:<rule-id>`. Limits per run: 60 seconds, 500 entities written (comments, notifications, deliveries and emails count one each), lists of 500 items, texts of 64 KB, 500 repetitions; the rule limits above count a run once.

| Method | Path | Auth | Body / answer |
|---|---|---|---|
| `POST` | `/api/v1/rules/{id}/run` | signed in, write | `{run_id, task_id?, note_id?, test?, call_ai?, device?}` → `{run, steps, writes, test, device_run?}`. `note_id` is the standalone note a routine triggered by a note, or run on a note (`trigger: {kind: "manual", on: "note"}`), runs on: `400 note_required` without it or with a `task_id` instead, `400 invalid_input` with both; the run then carries `note_id` instead of `task_id`. `run_id` is your UUID: the same value answers the first run again. `test: true` plans, logs a test run and writes nothing; its AI steps call the model only with `call_ai: true` (otherwise they answer nothing and carry their `estimate` of tokens). A disabled routine can be run; `409 paused` while the server paused it, `409 automations_off` when the owner turned automations off, `400 task_required` when its steps read the trigger's task and `task_id` is missing, `429 rate_limited` past 60 runs a minute (nothing is queued). On an encrypted account a routine with text or AI steps runs on a device ([below](#routines-on-your-devices)): `device` (session cookies only) runs it on the calling device, which gets `device_run` (the `routine.run` request) and commits it; without `device` it is sent to an opted-in device |
| `GET` | `/api/v1/rules/{id}/hook` | session or full token | `{hook: {created_at, last_used_at} \| null}`: the address of a routine triggered by `webhook` ([its address](#a-routines-address)) |
| `POST` | `/api/v1/rules/{id}/hook` | session or full token, fresh sign-in | → `201 {hook, url}`: makes or replaces the routine's address, the only time `url` is shown; the old address stops at once. `400 not_webhook` when the trigger is not `webhook`; recorded as `routine_hook.created` or `routine_hook.rotated` |
| `DELETE` | `/api/v1/rules/{id}/hook` | session or full token, fresh sign-in | → `204`: removes the address; recorded as `routine_hook.removed` |
| `POST` | `/api/v1/hooks/{secret}` | the secret in the path | runs the routine now as the person who made the address, source `webhook` → `200 {run_id, outcome}`. The body is not read; `Idempotency-Key` (at most 64 characters) answers a repeated call with the first run. `404 not_found` for an unknown address, a deleted routine or one whose trigger is no longer `webhook`, `409 routine_off`, `409 paused`, `409 automations_off`, `429 rate_limited` past 60 calls an hour, or 10 wrong addresses a minute from one IP address |
| `POST` | `/api/v1/rules/test` | signed in, write | an unsaved draft `{trigger, condition?, actions?, steps?, task_id?, call_ai?, workspace_id?}` → `{run, steps, writes, test}`; validated like a create; nothing is written or logged; each step carries `preview` (its output, titles included, never stored) and the last one the planned `changes`; an AI step carries `estimate` and calls the model only with `call_ai: true` |
| `GET` | `/api/v1/rules/{id}/runs/{run}` | signed in | one run with `steps` (`index`, `step_id`, `kind`, `status`: `ok`, `skipped`, `ended`, `failed`, `unavailable` or `truncated`, `duration_ms`, `items`, `output`, `ids` (at most 50), `error`) |
| `POST` | `/api/v1/rules/{id}/runs/{run}/undo` | signed in, write | → `{restored, kept, not_undoable}`: puts back what the run wrote that has not changed since, moves what it created to the Trash, stops a timer it started; notifications, deliveries and emails are listed in `not_undoable`; `409 already_undone` the second time |
| `GET` | `/api/v1/me/rules/runs` | signed in | `?outcome=&source=&rule=&limit=&before=` → `{runs, before?}`: every routine's runs, newest first (`limit` 1 to 100, default 50; `before` is the last run's `id` to page back) |
| `GET` | `/api/v1/me/rules/runs?for=inbox` | signed in | `?since=` (Unix ms) → `{runs, seen_at, hide_successes}`: what the Inbox card "Routines since your last visit" shows, newest first, at most 100. Each run carries `kind` (`failure` or `success`) and its `steps`. Left out: test runs and runs you started by hand. Failures (`failed`, `stopped`) stay until the run is undone or a later run of the routine succeeds, whatever the marker; successes (`applied`, `partial`, `ended`) are listed after the later of `since` and your synced `user_prefs.routines_seen_at`, unless dismissed or `user_prefs.routines_hide_successes` is `on` |
| `POST` | `/api/v1/rules/{id}/runs/{run}/dismiss` | signed in, write | → `204`: hides the run from the Inbox card on every device; another account's run answers `404 not_found` |
| `POST` | `/api/v1/assistant/routine-draft` | session only | `{text}` (at most 500 characters) → `{draft, note, errors, warnings, usage}`: **Describe it** (OpenSpec `routines-describe-it`). One assistant turn drafts a routine with the one tool `draft_routine`; the model gets the steps available to you and the names and ids of your projects (not archived), their sections, labels, saved views and enabled webhooks (by host) as untrusted text. The draft (`{name, trigger, condition, steps}`, or `null` when the model answered in words, then in `note`) is checked like a create plus the draft rules (no task chosen by hand: no `get_task`, no `{"task": id}`; only available steps, else `unavailable`); when it does not check, the errors go back to the model once, and `errors` lists what still does not (`[{step?, input?, code, message}]`). Nothing is saved, enabled, tested or run, and a draft never holds `ai_apply`. `usage` is `{input, cached, cache_write, output, month_total, cap, own_key}` as for a turn; the tokens count toward the assistant allowance and `GET /api/v1/me/assistant/usage` lists them as `drafts`. `404 not_found` while the assistant is off, `409 encryption_enabled` for an encrypted account (it drafts on its device), `403 consent_required`, `413 too_large`, `429 assistant_quota` at the cap (with `resets_at`), `409 turn_in_progress` while another answer runs, `429 rate_limited` after 10 drafts in an hour, `422 ai_refused`/`ai_truncated`, provider errors as for a turn (`502`, `504 timeout`) |
| `GET` | `/api/v1/me/rules/catalogue` | signed in | `{steps: [{kind, group, inputs, output, content, needs?, available, reason?, setting?}]}`: every step kind and whether you can use it now |
| `GET` | `/api/v1/me/rules/proposals` | signed in, full | `{proposals: [{id, rule_id, run_id, created_at, expires_at, state, items, applied, skipped, encrypted}]}`: your waiting proposals, newest first |
| `GET` | `/api/v1/me/rules/proposals/{id}` | signed in, full | one proposal; while waiting it carries `list`: `[{key, kind, entity?, id?, fields?, before?, ai, side?}]` (`kind` is `create`, `change`, `notify`, `webhook` or `email`; `before` the values the change was planned on; `ai` marks text the AI wrote), or for an encrypted account `envelope` |
| `POST` | `/api/v1/me/rules/proposals/{id}/apply` | signed in, full | `{items?: [key, …]}` (all when left out) → `{state, applied, skipped, changed, refused, run_id, rule_id}`: writes the items with device `rule:<rule-id>`, recorded on the run (Undo run takes them back); an item whose target was deleted or whose field changed since is skipped and counted (`changed`); `409 proposal_closed` once applied, dismissed or expired; `409 encrypted` for an encrypted account's proposal sent with `items`: a device decrypts its `envelope`, re-checks the items and sends the ticked ones as `{changes, completing?, sides?, skipped?, changed?}` in the commit route's form (ciphertext only, `400 plaintext` otherwise) |
| `DELETE` | `/api/v1/me/rules/proposals/{id}` | signed in, full | → `204`: dismisses a waiting proposal and deletes its body; `409 proposal_closed` otherwise |
| `POST` | `/api/v1/me/rules/runs/{run}/commit` | session only | a device run's result: `{steps, outcome?, duration_ms?, tokens?, changes?: [{entity, id, create?, fields}], completing?: [task id], sides?: [{kind: "notify", step, text?, task?} \| {kind: "fired", task} \| {kind: "webhook", step, webhook, tasks?}], proposal?: {envelope, items}, blocks?: [block]}` → `{run, steps, writes, test}`. `blocks` are the run's blocks (below), at most 4 (`400 invalid_input` otherwise). Content fields and a notice's text must be ciphertext (`400 plaintext`). `403 forbidden` from another session than the one the run was sent to, `409 run_closed` once it was committed, failed or missed, `409 routine_changed` when the routine changed since it was sent (the run is recorded failed), `409 fallback` when a routine with an AI step is not in auto mode or the result breaks auto mode's limits (commit a `proposal` instead), `400 write_limit` past 500 items; nothing is written in each case |
| `POST` | `/api/v1/me/rules/runs/{run}/fail` | session only | `{step, code, steps?, duration_ms?, tokens?}` → `{run}`: the device could not finish; the run is recorded failed with `code` |
| `GET` | `/api/v1/rules/{id}/ai-usage` | signed in | `{days: [{day, tokens}], budget, mode}`: the routine's AI tokens of the last 7 UTC days, its daily budget and its `ai_mode` (null without AI steps) |

A run's record holds ids, counts, codes and the run's `source` (`event`, `schedule`, `due`, `manual`, `webhook`, `mcp`, `test`), `run_as`, `test`, `steps_count`, `writes`, `duration_ms`, `undone_at` and `failed_step`, never text. Runs are kept like rule runs (100 per routine for 30 days); a failed run is kept until your seen marker has passed it and 30 more days, at most 90 days. A failed run that you did not start by hand also creates one in-app notification `routine_failed` per routine and day (`{ruleId, ruleName, runId, step, stepKind, day, count, at}`; a later failure of the same day counts up and makes it unread again) and reaches delivery channels with the `routine` event. A routine with a step that reads or writes text, or an AI step, runs on one of your devices for an end-to-end encrypted account (see below), and is skipped (`reason: "encrypted"`) while none is opted in.

**AI steps** (`ask_ai`, `summarise`; guide: [routines.md](routines.md#ai-steps)) make one call to your assistant provider each, without tools except the show tools below, and need the assistant usable by you and your consent for routines (`PUT /api/v1/me/assistant` with `routines: true`); otherwise they are unavailable (`ai_not_configured`, `ai_no_consent`). A routine holds at most 3 (`400 too_many_ai_steps`). Each run gets 90 more seconds per AI step. A step's tokens are on its record (`tokens`) and the run's (`tokens`), count for the routine's day and toward your monthly assistant allowance, and are refused before the call past the routine's daily budget (`ai_budget`, the rule field `ai_budget`: 0 reads as 20,000; 1,000 to 200,000) or the allowance (`assistant_quota`). A run of a routine with an AI step writes nothing: its outcome is `proposal` and its planned changes, notifications, deliveries and emails wait as a proposal for 7 days (one `routine_proposal` notification, `{ruleId, ruleName, runId, count, day, at}`, unless you started the run by hand). The rule field `ai_apply: "auto"` (Apply without asking) lets such a run write at once (`ai_auto: true` on the run) when every write only creates tasks, comments or labels or sets a task's priority, due, start, deadline or energy, adds labels or moves it to a section of its own project, at most 20 items; otherwise, after two failed runs in a row, or when an agent wrote `ai_apply` or edited the routine since, runs are proposals until you write `ai_apply: "auto"` again. A rule's representation carries `ai_mode: {auto, asked, reason, at, blocked?}`. `ai_apply` is refused on every agent path: the MCP routine tools answer `forbidden_for_agents`.

**Blocks** (OpenSpec `assistant-routine-blocks`): an `ask_ai` step answering as text is offered the display tools `show_tasks`, `show_calendar` and `show_deadlines` (the in-app assistant's definitions; never `ask_choice`, follow-ups or any other display tool), at most 4 blocks per run across its steps and 3 provider calls per step; the tasks it reads are sent with their ids. A run carries what they showed as `blocks`, omitted when none: `[{kind: "tasks", ids} | {kind: "calendar", date, span: "day"|"week"} | {kind: "deadlines", from, to}]`, ids and days only (a `show_tasks` title is dropped), on every run representation, the Inbox card's runs included. Clients that do not know the field ignore it.

#### A routine's address

OpenSpec `routine-webhook-trigger`; guide: [routines.md](routines.md#run-a-routine-from-another-app). A routine whose trigger is `{kind: "webhook"}` runs only when its address, `POST /api/v1/hooks/{secret}`, is called: phone shortcuts, Home Assistant, n8n or any tool that can post to a URL. Its trigger's output is the day of the call. The address is server state, never synced or exported; only the SHA-256 of its secret is kept, and the secret is shown once. A call runs the routine like Run now (same limits, pause, automations switch and member check) as the person who made the address, and is refused on a demo instance (`403 demo_restricted`).

#### Routines on your devices

On an end-to-end encrypted account the server never reads a routine's text, so a routine with a step that reads or writes text, or an AI step, runs on a device opted in with `PUT /api/v1/relay/devices/{device}/routines` (OpenSpec `routines-ai-step`). At each occurrence the run is recorded `waiting_device` (the Inbox card lists it with `kind: "waiting"`) and a `routine` event goes to the most recently active opted-in device that is online and unlocked (with `ai` for AI steps); a device that connects later receives the waiting runs. Only the latest occurrence per routine waits (older ones are recorded `skipped`, `reason: "superseded"`); after 24 hours a waiting run is recorded `missed` with `reason: "no_device"`, a failure. The device plans the routine on its decrypted copy, calls its own provider for AI steps, and commits ciphertext or a proposal envelope through the commit route; the server checks the limits again and writes with device `rule:<rule-id>`. The run's record holds ids, counts and statuses and `device_id`. Email steps and Send a webhook with text are unavailable (`encrypted`); a Notify me's text reaches the in-app inbox encrypted and delivery channels without text.

#### Routines of a shared project

OpenSpec `routines-shared`; guide: [routines.md](routines.md#routines-of-a-shared-project). The rule field `project_id` (null for a personal routine) makes a routine its project's: once the project is shared it lives in the project's scope like a task and syncs to every member. Owners, admins and editors write it; a viewer's operations are refused (`forbidden`, with the winning value back), and changing `project_id` across scopes is refused (`scope_change`). A shared project holds at most 50 routines; the per-account limit of 50 counts personal routines only (`409 limit_reached`). A create or patch is refused with `400 invalid_input` (*a shared routine acts only in its project: …*) when the trigger, condition or steps name another project, a task of another project or a move out of the project, and when they use labels or a webhook. Steps unavailable in a shared routine carry the reason `not_in_shared` (Favourite, Set today's focus, the timers, Tracked time, Create and Update project, a project from a template, Create labels, Email me, Send a webhook). The representation of a shared routine carries `run_as` (`{id, name}`: the author of the winning `enabled: true`, null before anyone turned it on) and, when someone else's edit paused it, `paused_by`; `GET /api/v1/me/rules` gives both per rule. Its event, schedule, due and overdue runs see only the project, act as `run_as` (role checked before each run and at writing, device `rule:<rule-id>`), fire on any member's changes to the project's tasks, and pause with `paused_reason` `edited_by_other` (someone else changed `trigger`, `condition`, `steps`, `actions`, `ai_apply` or `ai_budget`), `run_as_viewer` or `run_as_left` (the owner, admins and editors get a `routine_paused_shared` notification, `{ruleId, ruleName, projectId, projectName, runAsName, reason, at}`). `POST …/run` (also with `test`) runs as the caller and answers a viewer `403 forbidden`; the draft test takes `project_id` to plan inside a project. Every member reads the runs (`project_id` on each run; a non-member gets `404 not_found`); `POST …/undo` needs editor or above (`403 forbidden`). `ai_mode.reason` is `not_run_as` when Apply without asking was turned on by someone other than `run_as`.

**Email project members** (`email_members`, OpenSpec `routines-shared-email`) sends one routine email to each member of the project (any role) whose address is verified and whose account is neither deactivated nor encrypted, except members who stopped the routine's emails; who receives is checked when the step plans and again when it sends. Each message counts as one email of the routine (10 a day) and of `run_as` (20 a day), and the mail service's limits apply; a step that would pass the daily limits fails with `rate_limited` before anything is written. Available like Email me (`email_not_configured`, `email_not_verified` for `run_as`, `demo`), and only in a shared routine (`not_shared`). A proposal's email item carries `side.project` and `side.members`. Each message holds its own stop link `/routine-emails/<secret>` (the secret starts with `ots_`, only its hash is stored, valid 365 days):

| Method | Path | Auth | Body / answer |
|---|---|---|---|
| `GET` | `/api/v1/routine-emails/{token}` | none (the secret) | `{routine, stopped}`: the routine's name and whether the member already stopped its emails; nothing else about the routine |
| `POST` | `/api/v1/routine-emails/{token}/stop` | none (the secret) | → `{routine, stopped: true}`: the member gets no more emails from the routine; repeating it changes nothing. Audited as `settings.changed` (`routine_email`, `on` → `off`) of the member |

Both answer `404 link_invalid` for an unknown, expired or malformed secret (10 misses a minute per address, then `429 rate_limited`), carry `Cache-Control: no-store`, and are refused on a demo instance (`403 demo_restricted`).

## Calendar frames

Frames (OpenSpec `calendar-frames`; guide: [frames.md](frames.md)) are the synced entity `frame`, personal like a rule: recurring background windows on the Day and Week grid such as "Deep work" on weekdays from 09:00 to 11:00. Fields: `title` (content, encrypted for an encrypted account), `weekdays` (ISO weekdays as a sorted comma list, `"1,2,3,4,5"`; 1 is Monday, 7 Sunday), `start` and `end` (floating wall times `HH:MM`, end after start), `color` (hex), `source` (the planning source: `""`, `project:<id>`, `label:<id>` or `view:<id>`), `from_date` and `until_date` (optional first and last day, `YYYY-MM-DD`), `position`, `created_at`, `deleted_at`. Occurrences are derived on the device and never stored. Devices write frames through `/api/v1/sync`; the REST routes below add the checks.

| Method | Path | Auth | Body / answer |
|---|---|---|---|
| `GET` | `/api/v1/frames` | signed in, any token scope | `{frames: [{id, title, weekdays, start, end, color, source, from_date, until_date, position, created_at, encrypted}]}` in their order; `encrypted` is true when the title is ciphertext |
| `POST` | `/api/v1/frames` | signed in, write | `{title, weekdays, start?, end?, color?, source?, from_date?, until_date?, position?}` → `201` frame (defaults 09:00 to 10:00, `#64748b`, no source); a 51st live frame answers `422 limit_reached` |
| `GET` / `PATCH` / `DELETE` | `/api/v1/frames/{id}` | signed in (writes: write) | `PATCH` takes the same fields, checked against the merged frame → `200` frame; `DELETE` → `204` (a tombstone); an unknown or deleted id answers `404 not_found` |

Writes are refused to `read` and `agent` tokens with `403 insufficient_scope`. An invalid value answers `422 invalid_input` with `field`: a title of 1 to 200 characters, a weekday list of distinct digits 1 to 7, times `HH:MM` with the end after the start, a hex colour, a source of the forms above (ids are not resolved: a source that no longer exists reads as none), dates with `until_date` not before `from_date`. On an encrypted account the title is returned as stored and a plaintext title is refused with `409 encryption_enabled`; a device encrypts it.

## Calendar slots

Slots (OpenSpec `calendar-slots`; guide: [slots.md](slots.md)) are the synced entity `slot`, personal like a frame: one block on the Day and Week grid that holds a checklist of small tasks, such as "Admin" on Wednesday from 16:00 for 45 minutes. Fields: `title` (content, encrypted for an encrypted account; empty reads as "Slot"), `date` (`YYYY-MM-DD`), `start` (floating wall time `HH:MM`), `minutes` (15 to 480 in steps of 15; the op log accepts 1 to 1440), `task_ids` (ordered task ids, at most 20, written as one whole list), `color` (hex), `created_at`, `deleted_at`. No field is added to tasks: a task is in a slot when the slot lists it and the task is open and due on the slot's date without a time (or has no due date). Devices write slots through `/api/v1/sync`; the REST routes below add the checks.

| Method | Path | Auth | Body / answer |
|---|---|---|---|
| `GET` | `/api/v1/slots` | signed in, any token scope | `?from=&to=` (optional dates, inclusive) → `{slots: [{id, title, date, start, minutes, task_ids, color, created_at, encrypted}]}` by date and start |
| `POST` | `/api/v1/slots` | signed in, write | `{date, title?, start?, minutes?, task_ids?, color?, move_tasks?}` → `201` slot (defaults 09:00, 30 minutes, `#64748b`) |
| `GET` / `PATCH` / `DELETE` | `/api/v1/slots/{id}` | signed in (writes: write) | `PATCH` takes the same fields → `200` slot; `DELETE` → `204` (a tombstone; the tasks keep their date without a time); an unknown or deleted id answers `404 not_found` |

With `"move_tasks": true` the same batch sets every listed task's `due` to `{date}` of the slot (time cleared) unless it already is, and takes the tasks out of the caller's other slots of that day, as adding a task in the app does. A listed id that is not a task the caller can see answers `422 invalid_input`; a task the caller may not edit (a viewer of its project) answers `403 forbidden` with its `task_id`; either way nothing is written. Writes are refused to `read` and `agent` tokens with `403 insufficient_scope`. An invalid value answers `422 invalid_input` with `field`: a title of at most 200 characters, a real date, a start `HH:MM`, a length of 15 to 480 minutes in steps of 15, at most 20 distinct task ids, a hex colour. On an encrypted account the title is returned as stored with `"encrypted": true` and a plaintext title is refused with `409 encryption_enabled`.

## Task pages

One task published as a page people without an account open at `/t/<secret>[/<label>]` (OpenSpec `task-pages`). The secret is 22 characters (128 bits), stored as a hash; the label is decoration and never used to find the page. A task has at most one active page; publishing again revokes the previous one in the same request. Pages are server data, never ops.

**Publish** — `POST /api/v1/tasks/{id}/page` with `{"rights": "reply", "label": "paint-the-fence", "expiresInDays": 30}`: `rights` is `view`, `reply` or `tick` (tick includes replying), `label` 1–40 lowercase letters, digits and hyphens, `expiresInDays` 1–90 or absent, `includeMap` (default true). For a task of an end-to-end encrypted personal scope the body must also carry `snapshot` (the page encrypted with a per-page share key, at most 256 KB) and `wrappedKey` (that key encrypted with the account key); the device appends the share key to the link after `#`, which browsers never send. A subtask answers 400; an editor or viewer 403 `forbidden`; a stranger 404; an account with 100 active pages 409 `limit_reached`; 20 publishes an hour per account, then 429.

**The page** — `GET /api/v1/pages/{secret}` needs no authentication, ignores a session cookie and sets none. A live page returns `id`, `title`, `description`, `due`, `deadline`, `completed_at`, `subtasks` (three levels, with `depth`), `links`, `files`, `location` (when `includeMap` is set and maps are on) and the `comments` written since publishing (`name`, `guest`, `body`, `createdAt`); never labels, the project, notes, the assignee, emails or account ids. An encrypted page returns `snapshot` and `snapshotAt`. Every unusable page (unknown, revoked, expired, its task deleted, the publisher deactivated or no longer allowed, an encrypted page without a snapshot) answers the same 404 `page_invalid`.

**Guests** — replies (`{name, body}`, 1–40 and 1–4000 characters) become comments by the publisher from the device `page:<page-id>` with `guest_name` and `page_id`; on an encrypted page they are `{ciphertext}` (16 KB at most) kept until a device imports and confirms them. Ticks complete or reopen the task or a subtask; reopening only within 24 hours. Limits per page: 120 reads and 60 ticks a minute, 20 replies an hour; 120 requests a minute per address; unknown secrets count against the address's sign-in limit. Responses carry `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store`, and the request log redacts the secret.

### Note pages

One standalone note published read-only at `/n/<secret>[/<label>]` (OpenSpec `note-public-links`), on the task page machinery: the same secrets, labels, expiry, revocation, headers, lifecycle checks and limits (the 100 active pages and 20 publishes an hour count task and note pages together). `GET /api/v1/task-pages` lists both, each with `kind` and, for a note page, `noteId`.

**Publish** — `POST /api/v1/notes/{id}/page` with `{"label": "wifi", "expiresInDays": 30}`; a `rights` member answers 400 (a note page is read-only). The author of a personal note, or the owner or an admin of a shared project, may publish; an editor or viewer gets 403 `forbidden`, a stranger 404. A note of an end-to-end encrypted personal scope also carries `snapshot` and `wrappedKey`, as for a task.

**The page** — `GET /api/v1/pages/{secret}` answers `kind: "note"`, `rights: "view"` and, live, `title`, `text` (the Markdown with links to notes, tasks and projects reduced to their text), `changedAt`, `links` and `files` (each with `image` for a raster image served inline through `/files/{fileId}`); never labels, the project, account ids or Linked references. An encrypted page returns `snapshot` and `snapshotAt`, and shows no files. Replies and ticks answer 403. The page is invalid once the note is in the Trash or purged, its project deleted or archived, or its publisher no longer allowed.

## Service desks

A project in desk mode takes requests from people without an account through its request forms (OpenSpec `desk-forms`). Off until the owner turns on `PUT /api/v1/settings/desks`; refused on the public demo.

**Desk mode** — `project.desk` (owner and admins). A write that turns it on answers `409 desk_unavailable` with the reason while the owner switch is off or the account has end-to-end encryption. A desk's task with a `requester` (`{name, email}`, content) is a request; its `request_status` is `new`, `open`, `waiting`, `resolved` or `closed` (REST refuses any other value with `400 invalid_input`; an unknown stored value reads as open). A comment's `visibility` is `""` (an internal note on a request) or `public` (a reply the requester sees), written once when the comment is created (`POST /api/v1/tasks/{id}/comments` takes it; `PATCH` refuses it). The agent tools show `request_status`, the requester inside `untrusted_text` (a stranger typed it) and a comment's `visibility`. They never write what a requester sees or is mailed: `update_tasks` refuses `request_status` on any task and `title` or `description` on a task with a requester (invalid params, -32602 on MCP), and `add_comment` always writes an internal note, so text a stranger typed can't steer an assistant into sending the team's notes to them. Changing a request's `requester` to another address revokes its request page.

**Forms** — the synced entity `form` in its desk's scope: `project_id`, `name`, `fields` (`[{key, target, label, help?, required?, kind?}]`, at most 20, `target` one of `title`, `description`, `priority`, `due`, `deadline` or `field:<definition id>`, a required `title` field; `name`, `email`, `website` and `stamp` are not keys), `presets` (`{labels?, section_id?, assignee_id?, priority?, billable?}`), `confirmation`, `redirect_url`, `origins`, `attachments`, `confirm_email`, and its look: `logo`, `brand`, `intro`, `accent`. Owners, admins and editors write it, except `redirect_url`, `origins`, `presets`, `attachments` and the look, which only owners and admins write (an editor's op is rejected `forbidden`); it is in the export as `forms`. `GET /api/v1/projects/{id}/forms` lists a project's live forms for its members; REST writes forms only through sync.

**The link** — `POST /api/v1/forms/{id}/link` answers `{id, formId, createdAt, link}` with the link `/f/<token>` shown once; a new one revokes the one before, `DELETE` revokes it. An editor or viewer gets `403 forbidden`, a form of a project that is not a desk, or with desks unavailable, `409 desk_unavailable`. Creating, replacing and revoking a link are audit events (`form_link.created`, `form_link.revoked`).

**The form's look** (OpenSpec `desk-form-look`) — `brand` is the name beside the logo (one line of at most 60 characters, or `""`), `intro` an introduction shown as plain text (at most 500 characters, line breaks kept), `accent` the form's colour as the app derives a custom accent, `{input, light, dark, on, button?}`, each a lower-case `#rrggbb`, or `null`. `logo` is the logo's version (a number, `0` for none), written by the server: `PUT /api/v1/forms/{id}/logo` (owner or admin of the desk, a session or full token) takes a PNG or JPEG as the request body, refuses anything else by its first bytes (`400 invalid_input`, also for more than 4,096 pixels on a side), more than 1 MB (`413 too_large`) and more than 30 uploads an hour (`429 rate_limited`), and stores it re-encoded as a PNG of at most 512 pixels on its longer side, so no metadata or other content survives; an editor gets `403`. `DELETE` removes it; `GET /api/v1/form-logos/{id}` shows it to the desk's members. `GET /api/v1/forms/{token}/logo` serves it without authentication under the form's limits, while the link is live (`404` otherwise, and with no logo), with `nosniff` and an hour's cache. Logos are in the server's backups (`form-logos/`).

**The form** — `GET /api/v1/forms/{token}` needs no authentication and answers `name`, `fields` (`key`, `label`, `help`, `required`, `kind`: `text`, `textarea`, `priority`, `date` or a custom field's type, with `options` for a choice; a multiple choice field is served as a `choice` and takes one option), `attachments` (whether the form takes files: the form's choice and the server's attachments switch) with `files` (`{maxFiles, maxFileBytes, types}`, the allowed extensions, or `null`), `confirmEmail`, `honeypot` (the name of a field that must stay empty), `stamp` (the signed time the form was served) and the look, `logo`, `brand`, `intro` and `accent`; never the desk, its ids or the presets. Every unusable link (unknown, revoked, the form deleted or without a title field, a custom field gone, the project no longer a desk or archived, the creator deactivated, no longer an owner or admin or with encryption, the switch off) answers the same `404 form_invalid`.

**Submitting** — `POST /api/v1/forms/{token}/submit` takes `multipart/form-data` or `application/x-www-form-urlencoded` with at most 64 KB of values: `name` (1 to 40 characters on one line), `email`, `stamp`, the honeypot field (`website`) and one value per field `key`. A form that takes files accepts up to 3 file parts (`multipart/form-data`, any part name) of at most 10 MB each (less when the server's per-file limit is smaller): PDF, PNG, JPEG, GIF, WebP and office documents (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.ods`, `.odp`, `.doc`, `.xls`, `.ppt`), known by their extension and checked by their first bytes; they are stored with the allow-list's type, never the browser's, as the request's attachments, and count toward the link creator's attachment quota. A multipart body holds at most the form's fields, its files and 10 more parts, and sends its values before its files: the `stamp`, the honeypot and the daily cap are checked when the first file part arrives, and a stale or missing `stamp` then answers `400 form_expired` without the files being read. At most 8 submissions stream files at once on a server; another answers `429 rate_limited`. A missing or invalid value answers `400 invalid_input` naming the key, a missing, forged or day-old `stamp` `400 form_expired`, a file on a form that takes none, a fourth file, another type or a file whose bytes are not its type `400 invalid_input` naming `attachments`, a larger file `413 attachment_too_large`, a form with `confirm_email` on a server without outgoing email (or `OPENTODO_BASE_URL`) `409 confirmation_unavailable`, and a preset the desk no longer allows, or files over the quota, `409 form_unavailable`. A filled honeypot, or a submission less than 3 seconds after the stamp, answers like a success and creates nothing. Otherwise the request is a task in the desk written by the link's creator from the device `form:<form-id>`, with `origin` `{kind: "form", id: <form id>, title: <form name>}`, the `requester`, `request_status: "new"` and the presets, and its request page is published (reply rights, label `request`, no expiry, outside the 100-page limit); the answer is `201 {confirmation, redirectUrl, pageLink, emailed: false, confirmEmail: false}`, and `pageLink` is the link, to show once. Nobody proved the typed address, so nothing is ever mailed to it: a form that should keep its requesters informed by email needs `confirm_email`.

**Email confirmation** — on a form with `confirm_email`, a valid submission creates nothing: it is kept (with its files) for 24 hours and its requester gets a `request_confirm` message, which carries nothing they sent (not their address, not the form's link), with the link `/f/confirm#<secret>`; the answer is `202 {confirmEmail: true, emailed: true}` (a bot gets the same). Unconfirmed files don't count toward the link creator's quota but toward their own budget, 60 MB per form and 200 MB across the link creator's forms; over it a submission with files answers `409 form_unavailable` (one without files still goes through). The confirmation page posts the secret to `POST /api/v1/forms/confirm` `{secret}` when the visitor presses its button, never on load (a link scanner opening the link confirms nothing). The secret finds its form link, which must still be active and usable (`404 form_invalid` otherwise), and the request is created as above, once, its files now within the link creator's quota (`409 form_unavailable` over it): a used, expired or unknown secret answers `404 confirmation_invalid` (unknown ones count against the address's sign-in limit, and an address over that limit gets `429 rate_limited` even for a right secret). A confirmation that fails (the daily cap, a stale preset, the quota) can be opened again until it expires. The confirmed address is the one the request's emails go to: the answer is `201` with `pageLink` `""` and `emailed: true` once `request_received` is sent (the link otherwise). A form's visitors cause at most 20 messages an hour (confirmations and received messages), and one client address at most 5 confirmations an hour across all forms (`429 rate_limited` beyond). Limits: 10 submissions an hour per address and form, 200 requests created a day per form (each submission reserves its place before it is checked and gives it back when it creates nothing, so refused, expired and bot submissions don't count and submissions sent at once can't overrun it), 120 requests a minute per address and 2,400 per link; unknown links count against the address's sign-in limit. The limits per address read `X-Forwarded-For` only from a peer in `OPENTODO_TRUSTED_PROXIES`: set it to your reverse proxy, or every visitor shares the proxy's address (or, trusting too much, a client picks its own). Responses carry `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store`.

**Request pages** — a page of a request (a page published by a form, whatever its task's `requester` is now, and any page of a task with a `requester`) answers `request: {status, requesterName}` and, among the comments, only public ones, whenever they were written; never its subtasks, links, files or place, and never served from an encrypted snapshot. A reply there takes the requester's name, whatever `name` says (the typed `name` when the requester was cleared), is public, and moves a `waiting` request, or a `resolved` one completed in the last 14 days, back to `open` (reopening it). A task has one page, so publishing an ordinary page on a request (`POST /api/v1/tasks/{id}/page`) revokes the requester's page and its link stops working.

**Request emails** — with outgoing email and `OPENTODO_BASE_URL`, a requester who confirmed their address gets `request_received` (the title in its text, never in its subject, and the page link), `request_reply` when a member writes a public comment (its text and the page link; a guest's own reply on the page sends nothing, an internal note never), and `request_resolved` when `request_status` becomes `resolved`, in the language of the browser that submitted the form. Each goes only to the confirmed address and only while the request's `requester` still has it: a request from a form without `confirm_email` is never mailed, and changing a request's `requester` to another address revokes its page and mails nobody. Each is plain text, sent only while the request's page is live, and carries a page link minted for that message (the server keeps only its hash; revoking the page ends it). They are limited to 5 an hour per kind and address, 40 an hour on the server and 20 an hour across one desk owner's desks, apart from the server's 100 an hour for sign-up, password and invitation messages, which they never use up. What visitors cause (`request_confirm`, `request_received`) and what the team causes (`request_reply`, `request_resolved`) have separate windows of those sizes, so strangers can't silence the team's messages. A message a limit refuses is recorded in the audit log as `email.failed` with the reason `rate_limited`. An import (and the restore of an own export) mails nothing for the public comments and resolutions it replays.

**The form page** — `/f/<token>` serves the form page (the task page document), not indexed, without referrer, never stored. `/f/<token>?embed=1` is the page without chrome; its `Content-Security-Policy` names the form's `origins` in `frame-ancestors`, so only those sites can frame it. An origin is kept only as `http(s)://host[:port]` (no path, wildcard or anything else); every other page, an unusable link and a form without origins answer `frame-ancestors 'none'` and `X-Frame-Options: DENY`.

## Examples

### Checked examples

Each request below runs, in this order, against a test server on every change (`go test ./internal/httpapi -run APIExamples`): an owner signed in with a `full` token (`$TOKEN`), one project and one task in it. The status and the top-level fields shown are checked; the values in your answers differ.

A request without credentials:

<!-- run -->
```http
GET /api/v1/tasks
```

```json
// 401
{"error": {"code": "unauthorized", "message": "authentication required"}}
```

An invalid request:

<!-- run -->
```http
POST /api/v1/tasks
Authorization: Bearer $TOKEN
Content-Type: application/json

{"title": "Call the plumber", "priority": 9}
```

```json
// 400
{"error": {"code": "invalid_input", "message": "invalid op: task.priority must be an integer from 1 (highest) to 4 (lowest)"}}
```

Create a task in a project, then list the project's tasks:

<!-- run -->
```http
POST /api/v1/tasks
Authorization: Bearer $TOKEN
Content-Type: application/json

{"title": "Call the plumber", "priority": 2, "project_id": "<project-id>", "due": {"date": "2026-10-11", "time": "09:00"}}
```

```json
// 201
{"id": "0d6c…", "title": "Call the plumber", "priority": 2, "project_id": "<project-id>", "due": {"date": "2026-10-11", "time": "09:00"}}
```

<!-- run -->
```http
GET /api/v1/tasks?project_id=<project-id>
Authorization: Bearer $TOKEN
```

```json
// 200
{"tasks": [{"id": "…", "title": "Buy milk"}, {"id": "0d6c…", "title": "Call the plumber"}]}
```

Complete a task:

<!-- run -->
```http
PATCH /api/v1/tasks/<task-id>
Authorization: Bearer $TOKEN
Content-Type: application/json

{"completed_at": 1760090000000}
```

```json
// 200
{"id": "<task-id>", "title": "Buy milk", "completed_at": 1760090000000}
```

Create a project:

<!-- run -->
```http
POST /api/v1/projects
Authorization: Bearer $TOKEN
Content-Type: application/json

{"name": "Garden", "color": "green"}
```

```json
// 201
{"id": "6a1f…", "name": "Garden", "color": "green"}
```

A first sync exchange of a new device:

<!-- run -->
```http
POST /api/v1/sync
Authorization: Bearer $TOKEN
Content-Type: application/json

{"device": "docs-example", "cursor": 0, "ops": []}
```

```json
// 200
{"ops": ["…"], "cursor": 12, "hasMore": false, "serverTime": 1760060001000, "generation": "4f1c…"}
```

List your imports, your API tokens and the MCP setting:

<!-- run -->
```http
GET /api/v1/import/jobs
Authorization: Bearer $TOKEN
```

```json
// 200
{"jobs": []}
```

<!-- run -->
```http
GET /api/v1/tokens
Authorization: Bearer $TOKEN
```

```json
// 200
{"tokens": [{"id": "…", "name": "docs", "scope": "full", "createdAt": 1760000000000, "lastUsedAt": 1760060001000}]}
```

<!-- run -->
```http
GET /api/v1/settings/mcp
Authorization: Bearer $TOKEN
```

```json
// 200
{"enabled": false, "writes_enabled": false, "endpoint": "https://todo.example.com/mcp"}
```

### More examples

Create a task due tomorrow at 9:00 in a project:

```bash
curl -sS "$OT/api/v1/tasks" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Call the plumber","priority":2,"project_id":"<project-id>","due":{"date":"2026-10-11","time":"09:00"}}'
```

A stand-up fixed to Berlin time (devices elsewhere show it converted to their zone, with `09:00 Berlin` as a hint):

```bash
curl -sS "$OT/api/v1/tasks" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Stand-up","due":{"date":"2026-10-11","time":"09:00","tz":"Europe/Berlin"}}'
# 201 {..., "due":{"date":"2026-10-11","time":"09:00","tz":"Europe/Berlin"}, ...}
curl -sS -X PATCH "$OT/api/v1/tasks/<id>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"due":{"date":"2026-10-11","tz":"Europe/Berlin"}}'
# 400 {"error":{"code":"invalid_input","message":"invalid op: task.due tz requires time"}}
```

Complete it:

```bash
curl -sS -X PATCH "$OT/api/v1/tasks/<id>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"completed_at\": $(date +%s000)}"
```

List open tasks in the Inbox with `jq`:

```bash
curl -sS "$OT/api/v1/tasks" -H "Authorization: Bearer $TOKEN" | jq '.tasks[] | select(.project_id == null and .completed_at == null) | .title'
```

Create a label, then tag a task with it:

```bash
LABEL=$(curl -sS "$OT/api/v1/labels" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"errand"}' | jq -r .id)
curl -sS -X PATCH "$OT/api/v1/tasks/<id>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"labels\":[\"$LABEL\"]}"
```

A `labels` value containing an id that is not an existing, non-deleted label is rejected with 400 `invalid_input` and the task is unchanged.

Rename a label (one request, no task is touched):

```bash
curl -sS -X PATCH "$OT/api/v1/labels/$LABEL" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"errands"}'
```

Save a view and pin it (the response carries `id`, `position` and the default grouping and sort; devices show it after their next sync):

```bash
curl -sS "$OT/api/v1/views" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Waiting","query":"@waiting","pinned":true}'
# 201 {"color":"#64748b","created_at":1760090000000,"group_by":"project","id":"…","kind":"list","name":"Waiting",
#      "on_drop":null,"panels":[],"pinned":true,"position":1760090000000,"query":"@waiting","sort_by":"due","sort_dir":"asc"}
```

Give it an on-drop rule, so a card dropped on its board column gets priority 1 and today's date (the date is resolved on the device that applies the drop):

```bash
curl -sS -X PATCH "$OT/api/v1/views/<id>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"on_drop":{"priority":1,"due":"today"}}'
curl -sS -X PATCH "$OT/api/v1/views/<id>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"on_drop":{"due":"friday"}}'
# 400 {"error":{"code":"invalid_input","message":"view.on_drop: due must be one of [today tomorrow next-week clear] or {\"in_days\": 0 to 365}"}}
```

Group it by due date with priority 1 first, then build a dashboard from it:

```bash
curl -sS -X PATCH "$OT/api/v1/views/<id>" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"group_by":"due","sort_by":"priority","sort_dir":"desc"}'
curl -sS "$OT/api/v1/views" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Morning","kind":"dashboard","panels":["<id>"],"pinned":true}'
```

An option outside the allowed set, or a query that does not parse, is refused and nothing is created:

```bash
curl -sS "$OT/api/v1/views" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"x","query":"p1","group_by":"colour"}'
# 400 {"error":{"code":"invalid_input","message":"view.group_by must be one of project, due, deadline, priority, label, assignee, workspace, none"}}
curl -sS "$OT/api/v1/views" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"x","query":"@work p1"}'
# 400 {"error":{"code":"invalid_input","message":"view.query: Expected \"\u0026\" or \"|\" before \"p1\" at position 7"}}
```

Export everything:

```bash
curl -sS "$OT/api/v1/export" -H "Authorization: Bearer $TOKEN" -o opentodo-export.json
```

The export includes saved views (`views`, deleted ones too) next to projects, tasks and labels. It resolves label ids: `tasks[].labels` holds ids and the top-level `labels` array (including deleted labels) carries their names and colours. Your preferences are in `user_prefs` (one row, `id` `"me"`): date and time formats, appearance, the promoted sidebar destinations, and `favourites`, the sidebar's Favourites group as an ordered, comma-separated list of `project:<id>`, `label:<id>` and `view:<id>` entries (see [sync](sync.md)).

Follow live updates (the response is a `text/event-stream` that stays open; `-N` disables curl's buffering):

```bash
curl -sSN "$OT/api/v1/sync/events?device=my-script" -H "Authorization: Bearer $TOKEN"
# : connected
# event: ops
# data: {"cursor":158}
# : ping
```

`device` is required (400 `bad_request` without it) and names the subscriber; operations pushed by that same device id through `POST /sync` do not wake it. Each `ops` event carries only the user's latest cursor; fetch the changes with a sync exchange or the REST reads.

## Behaviour notes

- Every write through this API is recorded in the operation log with server time. Connected devices are woken over the event stream and sync within a second or two; devices without a live stream pick the change up on their next poll (within 30 s), or immediately when they next edit or regain focus.
- Writes to unknown fields or with wrong types are rejected as a whole; nothing is partially applied.
- Deletes are tombstones. Use `include_deleted=true` or the export to see them.
- Request bodies are limited to 4 MB, except import uploads (`OPENTODO_IMPORT_MAX_MB`, default 20 MB); some routes set a smaller limit. A larger body is refused with 413 `too_large`.
- A JSON body is exactly one JSON value: anything after it but white space is refused with 400 `bad_request`. A field the route does not define is refused with 400 `bad_request` naming it (`invalid JSON body: unknown field "x"`), except on `POST /api/v1/sync` (ops may carry properties a newer client knows), the push subscription (the browser's `PushSubscription.toJSON()`) and the passkey `credential` (the browser's `PublicKeyCredential.toJSON()`). The entity routes (`/tasks`, `/projects`, …) check their fields themselves and answer 400 `invalid_input` for an unknown one. Error messages describe the problem in plain words, never the server's internal types.
- Password checks are limited to twice the server's CPU count at a time (at least 2). A sign-in, registration or password change that waits more than a second for one is answered 503 `busy` with `Retry-After`.
- Rate limits (per IP): `auth/login`, `auth/register`, `auth/passkey`, the invitation preview, the project invite link preview and accept routes, the password-reset routes, `auth/password-reset` and `auth/verify` share one window of 10 per minute; `auth/passkey/options`, `auth/mfa` and `auth/reauth` each have their own window of 10 per minute; `auth/oidc/start`, `auth/oidc/callback`, `auth/oidc/app-continue` and `auth/oidc/app-session` share a window of 20 per minute; failed `/mcp` authentications count toward the login window. Per account: invitation creation 20 per hour, project invite link creation 20 per hour, mutating `/users` requests 60 per hour, `/me/password` 10 per hour, new comments 60 per minute, email-inbox changes 30 per hour, adding people to projects and workspaces by email 30 per hour.

### Error codes

Every error answers `{"error":{"code","message"}}`; some validation errors add `field`. Codes by area (the sections above give the details):

**General**

| Code | Status | Where |
| --- | --- | --- |
| `bad_request` | 400 | malformed JSON, an unknown field, data after the JSON value, or a missing required parameter (for example `device` on `/sync` or `/sync/events`); an import upload that is not multipart or has no `file` part |
| `invalid_input` | 400/422 | validation failure naming the field or parameter (422 on `/api/v1/frames` and `/api/v1/slots`) |
| `invalid_op` | 400 | `/api/v1/sync` batch with an op that fails schema validation (unknown entity or field, wrong type, an `entityId` outside the allowed characters), or a reserved device id (`server` and `server:<suffix>`, `agent:`, `caldav:`, `issues:`, `rule:`, `calsync:`, `public:`, `page:`; `assistant:` is accepted), see [device ids](sync.md#device-ids); nothing in the batch is applied |
| `unauthorized` | 401 | any protected route without a valid session or token |
| `demo_expired` | 401 | demo instance: a session cookie that no longer resolves, because its sandbox was deleted (inactivity, maximum age or the nightly reset). Clients drop their local data and offer a new sandbox |
| `forbidden` | 403 | an action your account role or project role does not allow: invitation management or user administration by a member, an admin acting on an admin or the owner, a role change or transfer by a non-owner; owner settings (backups, audit, webhook policy, two-factor policy, single sign-on, MCP, CalDAV) or a member reset by a non-owner; a write, purge or membership change your project role does not allow; editing someone else's comment |
| `bad_origin` | 403 | cookie-authenticated write from another origin, or one naming neither `Origin` nor `Sec-Fetch-Site: same-origin` that is not a JSON body; any `/mcp` request whose `Origin` is not this server |
| `session_required` | 403 | `POST /api/v1/assistant/turn` with an API token: the assistant is used from the app while signed in; confirming a restore or deleting a safety copy with an API token |
| `unknown_skill` | 400 | `POST /api/v1/assistant/turn` naming a skill id the server does not have |
| `insufficient_scope` | 403 | a write route or `/api/v1/sync` called with a `read` API token, or with an `agent` token outside the [agent content routes](#agent-tokens); `/api/v1/me/agent-access` with either |
| `token_required` | 403 | a browser session on a route where an app acts with its own token ([Your apps](#your-apps)) |
| `token_restricted` | 403 | a token limited to workspaces ([token-workspaces](#token-scopes)) on a route over the whole account, or a create or move into another workspace |
| `demo_token` | 403 | `POST /api/v1/demo/sandbox` without a valid, unused creation token |
| `demo_restricted` | 403 | a feature a demo instance (`OPENTODO_DEMO=true`) refuses, before authentication: sign-up, invitations, user administration, password change and resets, tokens, app passwords, CalDAV, passkeys, two-factor, settings writes, backups, webhooks, email inbox, import, encryption, push, membership changes, project invite links (every method), `/mcp`, the assistant (`/api/v1/assistant/*`, `/api/v1/me/assistant*`), automation rules (`/api/v1/rules*`, `/api/v1/me/rules*`, `/api/v1/settings/automations`). See [demo instance](self-hosting/demo.md#what-is-switched-off) |
| `not_found` | 404 | unknown id, including another account's items, webhooks and deliveries, and items you cannot read; `/api/v1/push/*` with `OPENTODO_PUSH=off` |
| `conflict` | 409 | starting or undoing an import while another import of yours runs; `POST /backups/run` while a backup is running, or after a restore was confirmed; confirming a restore while a backup runs |
| `not_a_habit` | 400 | logging, or inviting a partner to, a task that is not an open habit |
| `habit_shared` | 409 | inviting a partner to a habit in a shared project, whose members already see it |
| `nothing_to_do` | 409 | a cheer when the partner does no habit here, or a wave when nothing is left to do today |
| `already_waved` | 409 | a second wave on the same habit and day |
| `outlook_needs_https` | 409 | `GET /outlook/manifest.xml` when the server's address is not https: Outlook loads add-ins only from https |
| `series_date_taken` | 409 | a write that moves a repeating task's `due` onto a date that already has one of its occurrences (done, skipped or moved); the message names the date and which, and nothing is applied. See [recurrence](recurrence.md#moving-a-series-onto-a-recorded-date) |
| `too_large` | 413, 400 | 413: a JSON request body over its limit (4 MB unless the route says otherwise); `/mcp` body over 1 MB; an assistant turn over 256 KB or 40 messages; import file over `OPENTODO_IMPORT_MAX_MB` or 50,000 rows, a CSV field over 1 MiB, a CSV record over 4 MiB or 1,000 fields, or JSON nested over 256 levels. 400: an [away period](#away) that would make more than 20,000 changes |
| `rate_limited` | 429 | too many attempts in the window, see [Behaviour notes](#behaviour-notes) |
| `relay-off` | 403 | the routes under `/api/v1/push/apple` while the owner's switch "iPhone push through the OpenTodo relay" is off, except `DELETE /api/v1/push/apple/{id}`, which always removes the registration |
| `relay-unreachable` | 502 | registering an iPhone while the push relay cannot be reached or refuses; nothing is stored |
| `demo_limit` | 429 | demo instance: the sandbox used its write budget (600 ops per hour, 5,000 ops and 2 MB of values in total), or the database is above its size limit, on `/sync` or a REST write; nothing of the batch is applied. Demo instances also cap values at 4 KB (32 KB for task notes) with `invalid_input` / `invalid_op` |
| `internal` | 500 | unexpected server error (details only in the server log) |
| `demo_busy` | 503 | demo instance: no new sandbox now (live cap reached with none idle for 15 minutes, or the database is above its size limit) |
| `host_managed` | 403 | hosted server: a setting the operator owns, see [Hosted servers](#hosted-servers) |
| `limit_members` | 403 | hosted server: a new account (registration, sign-up confirmation, project invite link, single sign-on) over the tenant's member limit |
| `busy` | 503 | every password-check slot is in use (sign-in, registration, password change or reset); `/sync/events` over 20 streams from one address or 2,000 on the server; hosted server: every open tenant is in use. Try again after `Retry-After` |
| `unhealthy` | 503 | `GET /healthz` while the database does not answer |
| `idempotency_conflict` | 409 | a create repeated with the same `Idempotency-Key` and different content, see [Idempotency keys](#idempotency-keys) |
| `set_by_environment` | 409 | changing an owner switch that an environment variable fixes (`OPENTODO_AUTOMATIONS`, `OPENTODO_DEMO`) |

**Sign-in, accounts and credentials**

| Code | Status | Where |
| --- | --- | --- |
| `invalid_credentials` | 401/403 | 401 for a wrong sign-in or passkey; 403 for a wrong current password at `/me/password` or `transfer-ownership` |
| `account_locked` | 429 | 10 failed passwords, codes or re-authentications for one account within 15 minutes; `Retry-After` says when to try again |
| `setup_token_invalid` | 403 | creating the first account without the `OPENTODO_SETUP_TOKEN` value |
| `setup_code_invalid` | 403 | creating the first account without the setup code from another machine (unless `OPENTODO_SETUP_CODE=off`), or under a domain name while no `OPENTODO_BASE_URL` is set |
| `invalid_token` | 400 | an email change link that is unknown, used or expired; a Todoist API token Todoist refuses (`/api/v1/import/todoist`) |
| `upstream_failed` | 502 | `/api/v1/import/todoist`: Todoist could not be reached or answered something else |
| `invalid_grant` | 400 | [app sign-in](#app-sign-in): a code that is unknown, used, expired or does not match the verifier or the state; a refresh token that is unknown, revoked or reused |
| `invalid_request` | 400 | [app sign-in](#app-sign-in): a sign-in request without an S256 challenge or a state; a token request whose body or fields are missing or malformed; `/app/sign-out` with a credential that is not an app token |
| `signup_closed` | 403 | registration without an invitation while sign-up is closed; first sign-in through the provider when provisioning is not allowed |
| `email_taken` | 409 | registration with an existing email |
| `invitation_email_mismatch` | 403 | registration email differs from the invitation's bound email |
| `invitation_invalid` | 404 | unknown, expired, revoked or already accepted invitation or project invite link; a project link whose project was deleted or whose creator can no longer grant its role |
| `invitation_stale` | 410 | accepting a membership invitation whose inviter can no longer add you; ask them to add you again |
| `project_invite_not_allowed` | 403 | registering through a project invite link that may not create accounts (see [Project invite links](#project-invite-links)) |
| `invitation_spent` | 409 | revoking an accepted invitation or project invite link |
| `reset_invalid` | 404 | unknown, used, expired or revoked password reset link |
| `self_action` | 409 | a `/users` action on your own account |
| `account_deactivated` | 403/409 | 403 at sign-in with the correct password of a deactivated account; 409 for an administrative action on a deactivated account |
| `account_active` | 409 | reactivating an active account |
| `confirmation_mismatch` | 400 | deleting an account without its email in `confirmEmail` |
| `reauth_required` | 403 | a *fresh* route on a cookie session that has not proved its identity in the last ten minutes |
| `mfa_code_invalid` | 400/401 | 400 confirming enrolment with a wrong or late code; 401 for a wrong, reused or replayed code or recovery code |
| `mfa_challenge_invalid` | 401 | unknown, expired or exhausted sign-in challenge: enter the password again |
| `mfa_already_enrolled` / `mfa_not_enrolled` | 409 | enrolling twice, or disabling/regenerating without a second factor |
| `mfa_required_by_policy` | 403 | turning off a second factor that the owner's policy requires |
| `mfa_enrolment_required` | 403 | any other route while the owner's policy requires a second factor this account has not set up |
| `passkeys_unavailable` | 409 | any passkey route when `OPENTODO_BASE_URL` is not https or localhost |
| `passkey_challenge_invalid` | 400 | passkey ceremony with an expired, reused or foreign challenge |
| `sso_required` | 403 | password or passkey sign-in (or password registration) by a non-owner while SSO-only mode is on |
| `oidc_disabled` | 404 | single sign-on routes while no provider is configured |
| `oidc_state_invalid` | 400 | provider callback with a missing, forged, expired or reused state |
| `oidc_failed` | redirect | single sign-on failed at the provider or while checking its answer; the browser returns to the app with `?error=oidc_failed` |
| `oidc_link_required` | redirect | the provider's email belongs to an account that must link single sign-on from Settings while signed in (the owner, admins, or an account with a second factor or passkeys) |
| `oidc_email_unverified` | redirect | the provider did not mark the email as verified |
| `identity_taken` | 409 | linking a provider identity that belongs to another account |
| `last_credential` | 409 | unlinking the last way to sign in to the account |
| `verification_invalid` | 404 | unknown, expired, replaced or used sign-up confirmation link |
| `smtp_disabled` | 404/409 | 404 on routes that only send (`auth/password-reset`, the SMTP test) and `/settings/smtp` on a server without outgoing email; 409 for a `send` flag while outgoing email is not configured |
| `email_failed` | 502 | the SMTP server refused or could not be reached while sending an invitation, project invite or reset by email; nothing was left pending |
| `managed_by_env` | 409 | changing an outgoing email field that an `OPENTODO_SMTP_*` variable sets |
| `base_url_required` | 409 | a password reset, open sign-up, invitation, project invite or reset sent by email on a server without `OPENTODO_BASE_URL`; nothing was created or sent |

**Data, sharing and features**

| Code | Status | Where |
| --- | --- | --- |
| `link_invalid` | 404 | an unknown, expired, revoked or no longer usable [public link](#public-links) |
| `scope_change` | 400 | `PATCH` of a task's `project_id` into another sharing scope |
| `not_a_member` | 400 | a task's `assignee_id` that is not a member of its project (or not you, for a personal task) |
| `invalid_energy` | 400 | a task's `energy` that is not `deep`, `medium`, `low`, `minimal`, `null` or `""` |
| `invalid_rotation` | 400 | a task's `rotation` with duplicates or more than 20 people, or a non-empty one on a task without a recurrence, a subtask or a project with fewer than two members |
| `not_a_member` | 409 | a task's `rotation` that names someone who is not a member of its project |
| `user_not_found` | 404 | adding a project member by an email that has no account |
| `already_member` | 409 | adding an account that is already a member of the project, or accepting a project invite link as one |
| `owner_must_transfer` | 409 | the project owner leaving the project; the workspace owner leaving the workspace |
| `not_in_workspace` | 409 | adding someone to a project or group of a created workspace they are not a member of |
| `default_workspace` | 409 | deleting, leaving, transferring or adding members to a default workspace |
| `workspace_not_empty` | 409 | deleting a workspace that still has projects or other members |
| `other_workspace` | 409 | applying an encrypted routine proposal whose changes reach beyond the routine's workspace |
| `workspace_gone` | 409 | running or testing a routine whose workspace you no longer belong to |
| `group_exists` | 409 | a group name already used in the workspace (ignoring case) |
| `project_id_conflict` | 409 | sharing a project for the first time while another account has a project with the same id |
| `not_deleted` | 409 | purging a task or project that is not in the Trash |
| `invalid_aisle` | 400 | a section's `aisle` that is not one of the listed aisles, see [Sections](#sections) |
| `too_many_objectives` | 409 | a sixth open objective for the same week or quarter, see [Objectives](#objectives) |
| `body_changed` | 409 | a note edit whose base no longer matches the stored note: read it again and retry |
| `note_ahead` | 409 | replacing the text of a note whose document holds newer text than its `description`: edit it in the app, or append |
| `too_many_appends` | 409 | appending to a note that already holds 100 appends no device has merged yet |
| `not_recurring` | 400 | an occurrence route on a task that is not an open recurring task |
| `not_an_occurrence` | 400 | an occurrence route with a date that is not an occurrence of the task from its current one on |
| `unsupported_format` | 400 | import file in no supported format |
| `invalid_file` | 400 | import file recognised but unreadable |
| `attachments_disabled` | 403 | uploading an attachment while the owner has turned attachments off |
| `attachment_too_large` | 413 | an attachment over the server's per-file limit |
| `quota_exceeded` | 403 | an attachment upload that would go over your attachment quota |
| `attachment_mismatch` | 400 | uploaded bytes that do not match the attachment's declared size or SHA-256 |
| `already_uploaded` | 409 | uploading the file of an attachment that already has one |
| `attachments_unavailable` | 503 | the server has no file store for attachments |
| `private_target` | 400 | webhook URL on a private, loopback or link-local network while the owner has not allowed private targets |
| `task_required` | 400 | a routine run by hand whose steps read the trigger's task, without `task_id` |
| `note_required` | 400 | a routine triggered by a note, or run on a note, run by hand without `note_id` or with a `task_id` instead |
| `already_undone` | 409 | the routine run was undone before |
| `paused` | 409 | a routine the server paused (`paused_reason: "runaway"`) was run by hand; turn it on again first |
| `automations_off` | 409 | a routine was run by hand while the owner has automations off |
| `routine_off` | 409 | a routine's address was called while the routine is off |
| `not_webhook` | 400 | an address was asked for a routine whose trigger is not `webhook` |
| `limit_reached` | 400/409/422 | 400 for an eleventh calendar feed subscription; 409 for more than 20 webhooks, 5 issue connections or 50 automation rules on one account; a workspace limit (20 owned workspaces, 200 members, 50 groups, 100 per group); 422 for a 51st calendar frame |
| `device_refused` | 403 | a [signed-in device](#device-sign-in)'s token on a route that signs out the person's other access: deleting an API token, signing out an app or device, disconnecting an app, revoking an app password, forgetting trusted devices, revoking an agent's token or disabling or deleting an agent |
| `destination_error` | 502 | `POST /backups/test`, the archive list or preparing a restore when the destination refuses or cannot be reached |
| `passphrase_required` | 422 | preparing an encrypted archive without a passphrase when the stored one is missing |
| `passphrase_invalid` | 422 | preparing an encrypted archive with a passphrase that does not open it |
| `newer_schema` | 409 | preparing an archive made by a newer OpenTodo version |
| `integrity` | 400 | an uploaded or prepared file that is not an OpenTodo archive, or fails its checksum or database check |
| `insufficient_storage` | 507 | an upload or restore the free disk space cannot hold |
| `email_disabled` | 409 | changing or rotating the email-to-task address when the operator has not configured email capture |
| `encryption_disabled` | 404/409 | 404 for `GET`/`DELETE /api/v1/encryption/keys` without a key record; 409 for the history purge without one |
| `encryption_conflict` | 409 | `PUT /api/v1/encryption/keys` with a version that is not the stored version + 1 (another device created or changed the record) |
| `stale_ciphertext` | 409 | a write of an [`enc:v2:` value](e2ee.md#how-it-works) whose stamp, which becomes the change's timestamp, would not win over the field's current value; `currentTs` is that value's timestamp: seal it again with a later stamp. Nothing is applied |
| `clock_skew` | 400 | a write of an `enc:v2:` value stamped more than five minutes ahead of the server's clock; `serverTime` is the server's clock. Nothing is applied |
| `encryption_enabled` | 409 | sharing a project for the first time, creating a CalDAV app password, creating or enabling an issue connection, or writing a plaintext calendar frame title, while the account uses end-to-end encryption |
| `method_not_allowed` | 405 | `/mcp` with a method other than `POST` |
| `not_acceptable` | 406 | `/mcp` with an `Accept` header that admits only `text/event-stream` |
| `unsupported_protocol_version` | 400 | `/mcp` with an `MCP-Protocol-Version` header naming an unsupported version |
| `issues_disabled` | 404 | any `/api/v1/issues` route while the owner has not enabled [issue connections](#issue-connections) |
| `a2a_disabled` | 404 | `PUT /api/v1/agents/{id}/a2a` while the owner has not enabled A2A delegation (`integrations.a2a`) |
| `member_limit` | 403 | creating or reactivating an agent account at the hosted member limit (agent accounts count as members) |
| `mcp_disabled` | 409 | opting a device in to the [device relay](#device-relay) while the owner has AI assistants (MCP) off |
| `invalid_redirect_uri` | 400 | registering an OAuth client without a redirect address, or with one this server does not register automatically |
| `invalid_scope` | 400 | an OAuth client or token request for a scope other than `read` or `agent` |
| `feeds_disabled` | 404 | the [calendar feed](#calendar-feeds) routes while the owner has calendar feeds off |
| `channels_disabled` | 404 | the [notification channel](#notification-channels) routes while the owner has them off |
| `maps_disabled` | 404 | the [map](#maps) routes while the owner has maps off |
| `maps_unavailable` | 502 | the map provider did not answer |
| `own_key_missing` | 409 | a voice note written down with `?via=own` while the caller has no own OpenAI or Gemini key in use |
| `stt_not_configured` | 409 | dictation while no [speech-to-text](#speech-to-text) service is connected |
| `stt_unavailable` | 502 | the speech-to-text service did not answer or refused the audio |
| `page_invalid` | 404 | an unknown, expired or revoked [task page](#task-pages) |
| `page_not_encrypted` | 409 | sending a snapshot for a task page that is served live |
| `desk_unavailable` | 409 | turning a project into a [desk](#service-desks), or publishing a form, while desks are off, on an end-to-end encrypted account, or for a project that is not a desk |
| `form_invalid` | 404 | an unknown, revoked or no longer usable [request form](#service-desks) link |
| `form_expired` | 400 | a form submission without a valid stamp from the last day: reload the form |
| `form_unavailable` | 409 | a form submission whose presets the desk no longer allows |
| `confirmation_unavailable` | 409 | a submission to a form that needs email confirmation on a server that can't send it (no outgoing email or `OPENTODO_BASE_URL`) |
| `confirmation_invalid` | 404 | a request form confirmation that is unknown, expired, already used or of another link |
| `not_encrypted` | 409 | the [device relay](#device-relay) or a device-run routine on an account without end-to-end encryption |
| `not_opted_in` | 403 | a relay or routine request from a device that has not opted in from this session |
| `session_only` | 403 | running a routine on a device with an API token instead of a signed-in session |
| `run_closed` | 409 | a device reporting on a routine run that is not waiting for a device |
| `routine_changed` | 409 | a device reporting on a run of a routine that was edited meanwhile |
| `fallback` | 409 | a device-run result that the routine's apply-without-asking setting does not allow; send it as a proposal |
| `write_limit` | 400 | a device-run routine result that would write more than 500 items |
| `plaintext` | 400 | a device-run routine of an encrypted account sending a value that is not encrypted |
| `proposal_closed` | 409 | applying or dismissing a routine's AI proposal that was already applied, dismissed or expired |
| `encrypted` | 409 | applying a routine's AI proposal of an end-to-end encrypted account through the API; apply it in the app |
| `calendar_sync_disabled` | 404 | any `/api/v1/calendar-sync` route while the owner has not enabled [calendar sync](#calendar-sync) |
| `event_edits_off` | 403 | changing an event of a connection whose `edit_events` is off ([Calendar events](#calendar-events)) |
| `assistant_edits_off` | 403 | an assistant changing an event of a connection whose `assistant_edits` is off ([Calendar events](#calendar-events)) |
| `calendar_read_only` | 403 | changing or deleting an event of a calendar whose capabilities forbid it, or that the calendar refused (that event is then locked until the calendar next changes) |
| `event_not_editable` | 422 | a repeating event, one with guests, one someone else organised or one without a version; the message names the reason |
| `event_changed` | 409 | the `rev` sent is not the event's, or the calendar refused the write because the event changed (412); nothing was written |
| `event_gone` | 404 | the calendar no longer holds the event; the cached copy is dropped |
| `unauthorized_remote` | 400 | creating a calendar connection or entering a new password the calendar server refuses |
| `contacts_refused` | 400 | an address book's server refused the username or app password, see [People](#people-1) |
| `no_address_book` | 400 | an account without an address book |
| `too_many_contacts` | 400 | an address book of more than 5,000 contacts |
| `contacts_unreachable` | 502 | an address book's server that could not be reached or did not answer as CardDAV; the message has the reason |
| `no_calendars` | 400 | a calendar account without a calendar that holds events |
| `calendar_unreachable` | 502 | discovery of a calendar account, or a write of an event, failed; the message is the reason (`timeout`, `connection_failed`, `redirect_refused` for any 3xx answer to an event write, `unauthorized_remote`, …) |
| `google_not_configured` | 409 | connecting Google while the owner has not set up a Google client |
| `base_url_mismatch` | 409 | connecting Google from a page whose origin is not the redirect address's (behind a proxy without `OPENTODO_BASE_URL`, or the app opened under another address) |
| `google_client_id_invalid` | 400, 409 | a Google client ID that does not have the shape Google issues (`<digits>-<key>.apps.googleusercontent.com`): refused when saved (400), and before Google opens when connecting (409) |
| `managed_by_environment` | 409 | changing the Google or Microsoft client while `OPENTODO_GOOGLE_*` or `OPENTODO_MICROSOFT_*` set it |
| `microsoft_not_configured` | 409 | connecting Microsoft while the owner has not set up a Microsoft client |
| `connection_stopped` | 409 | syncing an issue connection stopped for its token, its host or encryption |
| `connection_disabled` | 409 | syncing a disabled issue connection |
| `provider_rate_limited` | 409 | syncing an issue connection before the provider's rate-limit reset |

**In-app assistant**

| Code | Status | Where |
| --- | --- | --- |
| `consent_required` | 403/409 | 403 for an assistant turn or a routine description before you accepted the disclosure for the current provider; 409 marking the disclosure seen while no consent is on record |
| `encryption_enabled` | 409 | an assistant turn or consent for an end-to-end encrypted account |
| `turn_in_progress` | 409 | a second assistant turn while your first is still answering |
| `images_unsupported` | 422 | an assistant turn with photos while the model in use does not read them (also a stream error when the provider refuses them) |
| `no_key` | 409 | an assistant turn when the provider needs a key and none is stored |
| `provider_changed` | 409 | accepting a disclosure that named a provider no longer in effect |
| `assistant_disabled` | 409 | accepting the disclosure while the assistant is off |
| `assistant_quota` | 429 | an assistant turn at your monthly token allowance; `resets_at` names the reset date |
| `assistant_busy` | 503 | 8 assistant turns already running on the server (on a host: across all its tenants); retry after `Retry-After` |
| `private_target` | 400 | the compatible endpoint's base URL resolves only to private addresses and private endpoints are not allowed |

CalDAV (`/dav/`) answers with WebDAV status codes and precondition elements instead of this envelope; MCP tool errors are JSON-RPC errors (see [mcp.md](mcp.md#protocol-details)).
