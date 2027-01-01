# account-access Specification

## Purpose
Controls who can use a server: owner bootstrap on first run, sign-up policy, sign-in with sessions, API tokens for non-browser clients, and protection of cookie sessions against cross-site requests.

## Requirements

### Requirement: First-run owner setup
A server with no accounts SHALL let the first visitor create an account, and that account SHALL receive the owner role. The setup state SHALL be discoverable without authentication so the client can show the setup screen. When the operator configured a setup token, creating the first account SHALL require that token from every address; the token SHALL have no effect once an owner exists. The one-time setup code SHALL be on by default: unset, empty or `required` turns it on, the optional `OPENTODO_SETUP_CODE=off` turns it off, and any other value SHALL stop startup with a message naming the variable. With the code off and no token, the first registration SHALL need nothing more, and while no account exists the server SHALL log one warning at startup saying that the first person to open the server becomes its owner and naming `OPENTODO_SETUP_CODE=off`. With the code on and no setup token, a first registration over a loopback connection that carries no forwarding header (`X-Forwarded-For`, `Forwarded`, `X-Real-IP`, `CF-Connecting-IP`, `True-Client-IP`) SHALL need nothing more; any other registration, including one from a private address or through a proxy, SHALL require the setup code, because behind a NAT, a port forwarder or a rootless container every client can arrive from a private address. A configured setup token SHALL always be required instead of the code. A tenant served by a host SHALL always have the code on behind its setup token. While no `OPENTODO_BASE_URL` is set, a first registration addressed to an unverified host SHALL also require the setup code, whatever `OPENTODO_SETUP_CODE` says and also over a loopback connection, unless a setup token is configured, which it then requires instead. The host is the request's `Host`, or `X-Forwarded-Host` from a trusted proxy; it is verified when it is an IP address, a name without a dot, or a name ending in `.localhost`, `.local`, `.lan`, `.home`, `.home.arpa`, `.internal`, `.corp` or `.test`, and unverified otherwise, because a page under any other name may belong to whoever controls that name and points it at the server (DNS rebinding). Refused for this reason, the error SHALL be 403 `setup_code_invalid` with a message naming the setup code in the server log and `OPENTODO_BASE_URL`, and the authentication status SHALL report `setupCodeForHost` so the setup screen can say why the code is asked for and offer the IP address or `OPENTODO_BASE_URL` instead. The server SHALL generate the code at startup only while no account exists, no token is configured, and either the code is on or no `OPENTODO_BASE_URL` is set (80 random bits, shown as four groups of four base32 characters), print it once in its log at warning level with a sentence saying what it is for (with the code off, inside the warning about the first visitor, saying it is asked for under a domain name until `OPENTODO_BASE_URL` is set), accept it in the setup-token field ignoring case, spaces and dashes, compare it in constant time, count attempts against the registration rate limit, keep it only in memory and discard it once the owner exists. The authentication status SHALL say when the requesting client needs the setup code. Setup creates no ops, so offline behaviour and convergence are unaffected.

#### Scenario: Fresh server reports setup required
- **WHEN** a client asks for the authentication status of a server with zero accounts
- **THEN** the response states that setup is required and that sign-up is currently allowed

#### Scenario: First account becomes owner
- **WHEN** the first account is created with a valid email and password
- **THEN** the account has the role `owner`, a session is started for it, and the server no longer reports setup required

#### Scenario: Setup token required
- **WHEN** `OPENTODO_SETUP_TOKEN` is set and a client asks for the authentication status of a server with zero accounts
- **THEN** the response states that setup is required and that a setup token is required

#### Scenario: Wrong or missing setup token
- **WHEN** `OPENTODO_SETUP_TOKEN` is set, no account exists, and someone registers without the token or with a different one
- **THEN** the request is refused with a `setup_token_invalid` error, no account is created, and the attempt counts against the registration rate limit

#### Scenario: Correct setup token
- **WHEN** `OPENTODO_SETUP_TOKEN` is set, no account exists, and someone registers with a valid email, password and the configured token
- **THEN** the account has the role `owner` and a session is started for it

#### Scenario: Token ignored after setup
- **WHEN** an owner exists and someone registers with or without the setup token
- **THEN** the sign-up policy and invitations decide, exactly as without a token

#### Scenario: Setup code printed at startup
- **WHEN** the server starts without `OPENTODO_SETUP_CODE` or with `required`, no account and no setup token
- **THEN** its log has one warning line with the setup code and how to use it, and no code is generated when a token is configured or an owner exists

#### Scenario: Code on by default
- **WHEN** the server starts without `OPENTODO_SETUP_CODE`, no account and no setup token, and a client on a public address registers without a code through an IP address
- **THEN** the status says a setup code is required, and the registration is refused with 403 `setup_code_invalid` and creates no account

#### Scenario: Code turned off
- **WHEN** the server starts with `OPENTODO_SETUP_CODE=off`, no account and no setup token, and a client on a public address registers without a code through an IP address or a local name
- **THEN** the log has one warning that the first visitor becomes the owner, the status says no setup code is required, and the account becomes the owner

#### Scenario: Domain name without a base URL
- **WHEN** no `OPENTODO_BASE_URL`, no setup token and no account exist, and a browser registers the first account with `Host: rebind.example` and `Origin: http://rebind.example`, without the code
- **THEN** the status says a setup code is required and that the host is the reason, the registration is refused with 403 `setup_code_invalid` naming `OPENTODO_BASE_URL`, and no account is created; with the code printed in the warning at startup, the same registration creates the owner

#### Scenario: Local names need no code
- **WHEN** no `OPENTODO_BASE_URL`, no setup token and no account exist, `OPENTODO_SETUP_CODE=off`, and the first registration is addressed to `192.168.1.20:8080`, `localhost`, `nas:8080` or `nas.local:8080`
- **THEN** it needs no code and the account becomes the owner

#### Scenario: Rebound name over loopback
- **WHEN** the setup code is on, no `OPENTODO_BASE_URL`, no setup token and no account exist, and a registration over a direct loopback connection is addressed to `rebind.example`
- **THEN** it needs the setup code like one from another machine

#### Scenario: Base URL set
- **WHEN** `OPENTODO_BASE_URL` is set and `OPENTODO_SETUP_CODE=off`
- **THEN** no code is generated, and the base URL's host check in cross-site request protection decides which names may register

#### Scenario: Invalid setting
- **WHEN** the server starts with `OPENTODO_SETUP_CODE=yes`
- **THEN** it exits with a message naming `OPENTODO_SETUP_CODE` and its accepted values

#### Scenario: Token wins over the code
- **WHEN** `OPENTODO_SETUP_CODE=required` and `OPENTODO_SETUP_TOKEN` are both set and no account exists
- **THEN** no code is printed, the status asks for the token, and only the token admits the first registration

#### Scenario: Setup from a public address
- **WHEN** the setup code is on, no account exists, no setup token is set, and a client with a public address asks for the authentication status or registers without the code or with a wrong one
- **THEN** the status says a setup code is required, and the registration is refused with 403 `setup_code_invalid` and creates no account

#### Scenario: Setup from the local network
- **WHEN** the setup code is on, no account exists, no setup token is set, and a client with a private address, or any client through a proxy (a forwarding header), registers without a code
- **THEN** the status says a setup code is required, and the registration is refused with 403 `setup_code_invalid` and creates no account, as from a public address

#### Scenario: Setup from this machine
- **WHEN** the setup code is on, no account exists, no setup token is set, and a client connected over loopback without a forwarding header registers without a code
- **THEN** the account becomes the owner, and the status for that client says no setup code is required

#### Scenario: Correct setup code
- **WHEN** a client from another machine registers the first account with the code from the log, in any case and with or without its dashes
- **THEN** the account becomes the owner and the code no longer exists

### Requirement: Sign-up policy
After the owner exists, creating further accounts SHALL be refused unless the operator enabled open sign-up through configuration or the registration carries a valid, unspent invitation. The policy SHALL be enforced on the server, not only hidden in the client.

#### Scenario: Sign-up closed by default
- **WHEN** an owner exists, open sign-up is not enabled, and someone attempts to register without an invitation
- **THEN** the request is refused with a `signup_closed` error and no account is created

#### Scenario: Operator opens sign-up
- **WHEN** the operator sets `OPENTODO_ALLOW_SIGNUP=true`, outgoing email is not configured, and someone registers with an unused email
- **THEN** an account with the role `member` is created

#### Scenario: Registration with a valid invitation
- **WHEN** open sign-up is not enabled and someone registers with an unused email and a valid, unspent invitation secret
- **THEN** an account with the role `member` is created and the invitation becomes spent, with no verification even when outgoing email is configured

#### Scenario: Duplicate email
- **WHEN** someone registers with an email that already has an account, compared case-insensitively, and verification does not apply
- **THEN** the request is refused with an `email_taken` error

### Requirement: Open sign-up is verified by email
When open sign-up is on and outgoing email is configured, a registration without an invitation SHALL create no account: the server stores a pending sign-up, mails a verification link valid 24 hours, and answers 202 whether or not the address already has an account.

#### Scenario: Open sign-up with verification
- **WHEN** open sign-up is on, outgoing email is configured, and someone registers with an unused email and a valid password
- **THEN** the response is 202 `{"verificationRequired": true}` with no session, no account exists yet, and a `verify_signup` message with a link to `/verify/<token>` is sent to the address

#### Scenario: Verification for an address that has an account
- **WHEN** open sign-up with verification is on and someone registers with an email that already has an account
- **THEN** the response is the same 202, no pending sign-up is stored, and the message sent instead says the address already has an account on this server and how to reset the password

### Requirement: Password policy and storage
Passwords SHALL be at least 10 characters and SHALL be stored only as a salted, memory-hard hash. The plaintext SHALL never be logged or returned.

#### Scenario: Short password rejected
- **WHEN** an account is created or a password is set with fewer than 10 characters
- **THEN** the request is refused with an `invalid_input` error naming the minimum length

### Requirement: Sign-in and sessions
A user SHALL sign in with email and password and receive a session delivered as an HttpOnly cookie with `SameSite=Lax`, marked `Secure` when the public base URL is https and whenever the request arrived over https (TLS on the connection, or `X-Forwarded-Proto: https` from a trusted proxy). Every cookie the server sets or clears SHALL follow the same rule. Sessions SHALL expire after the configured lifetime and SHALL be revocable by signing out. A deactivated account SHALL NOT sign in or be authenticated by any session or token; deactivation and password changes revoke sessions as `user-administration` defines.

#### Scenario: Successful sign-in
- **WHEN** valid credentials are submitted
- **THEN** the response sets the session cookie and returns the user's public profile

#### Scenario: Wrong credentials
- **WHEN** an unknown email or a wrong password is submitted
- **THEN** the response is a 401 with an `invalid_credentials` error that does not reveal whether the email exists

#### Scenario: Sign-out
- **WHEN** a signed-in user signs out
- **THEN** the session is deleted on the server, the cookie is cleared, and the old cookie value no longer authenticates

#### Scenario: Deactivated account signs in
- **WHEN** the correct email and password of a deactivated account are submitted
- **THEN** the response is a 403 `account_deactivated` error, no session cookie is set, and the user's last sign-in time is unchanged

#### Scenario: Deactivated account with a wrong password
- **WHEN** a deactivated account's email is submitted with a wrong password
- **THEN** the response is the same 401 `invalid_credentials` error as for any wrong password, so deactivation is revealed only to someone who knows the password

#### Scenario: Credentials of a deactivated account stop working
- **WHEN** a session cookie or API token belonging to an account that has since been deactivated is presented
- **THEN** the request is refused with a 401 `unauthorized` error

#### Scenario: Successful sign-in records the time
- **WHEN** an active account signs in with valid credentials
- **THEN** the account's last sign-in time is set to the time of that sign-in

#### Scenario: Secure cookie over https without a base URL
- **WHEN** no base URL is set and a sign-in arrives over TLS, or from a trusted proxy that sends `X-Forwarded-Proto: https`
- **THEN** the session cookie is marked `Secure`, while the same header from an untrusted peer is ignored

### Requirement: Brute-force protection
Anonymous authentication routes SHALL be rate limited per client address, with one window per purpose: failed password sign-ins (successful sign-ins SHALL NOT count), registration and sign-up links, password reset requests and links, invitation and project-invite links, unknown public links, MCP requests without a valid token, and passkey sign-in, 10 per minute each. IPv6 client addresses SHALL be counted per /64 in every per-address limit. In addition, 10 failed passwords, second-factor codes or re-authentications for one account within 15 minutes SHALL lock that account's password sign-in, second step and re-authentication from every address until the window ends, checked before the credential is verified; a sign-in for an email without an account SHALL be counted and locked the same way. A successful sign-in SHALL clear the account's count. Limits are counted in server memory and kept in the server's database within a second of each change and when it stops, so a restart, an upgrade or a crash does not reset them (a crash may lose the last second of counts); they are not synced, so offline behaviour and convergence are unaffected. Stored keys are hashes, never the client address or email.

#### Scenario: Repeated failures
- **WHEN** a client exceeds 10 failed sign-in attempts or 10 registration attempts within one minute
- **THEN** further attempts of that kind in that window are refused with a 429 `rate_limited` error

#### Scenario: Successful sign-ins do not count
- **WHEN** a client signs in successfully 15 times within one minute
- **THEN** every sign-in succeeds

#### Scenario: Separate windows
- **WHEN** a client uses up its window guessing password-reset or invitation links
- **THEN** its password sign-in is still answered normally

#### Scenario: Account locked
- **WHEN** an account has 10 failed passwords, codes or re-authentications within 15 minutes, from any addresses
- **THEN** the next sign-in, second step or re-authentication for it is refused with 429 `account_locked` and a `Retry-After` header, even with the correct password, until the window ends, and one `rate_limited` failure is recorded in the audit log

#### Scenario: Success clears failures
- **WHEN** an account with 9 failures signs in successfully
- **THEN** its count starts again from zero

#### Scenario: IPv6 neighbours
- **WHEN** two addresses in the same IPv6 /64 make attempts
- **THEN** they share one window

#### Scenario: Restart keeps the account locked
- **WHEN** an account is locked after 10 failed passwords and the server restarts within the 15 minutes
- **THEN** the next sign-in for it is still refused with 429 `account_locked` until the window ends

#### Scenario: Restart keeps an address's window
- **WHEN** a client used up its sign-in window and the server restarts within the minute
- **THEN** its next failed sign-in is still refused with 429 `rate_limited`

### Requirement: Authentication required by default
Every API route except the health check and the authentication bootstrap routes SHALL require a valid session or API token.

#### Scenario: Anonymous request to a protected route
- **WHEN** a request without credentials reaches any `/api/v1/` route other than `auth/status`, `auth/register` or `auth/login`
- **THEN** the response is a 401 `unauthorized` error

### Requirement: API tokens
A signed-in user SHALL be able to create named API tokens with a scope of `full` (default), `read`, `agent` or `admin`, list them with scope, creation and last-use times, and revoke them. The list (`GET /api/v1/tokens`) SHALL answer a session, a `full` or an `admin` token, and refuse `read` and `agent` tokens with 403 `insufficient_scope`. The secret SHALL be shown once and stored only as a hash. A bearer token SHALL act as its user; `read` tokens SHALL be refused on every write route, including `/api/v1/sync`, and `agent` tokens too except on the agent content routes and gated MCP write tools. A `full` token SHALL be refused on the credential routes; an `admin` token SHALL be accepted everywhere a `full` token is and on the credential routes. An `admin` token SHALL only be created from a signed-in session. Tokens are server state, not ops.

#### Scenario: Create and use a token
- **WHEN** a user creates a token and a script sends a request with it as a bearer token
- **THEN** the request is authenticated as that user and the token's last-use time is updated

#### Scenario: Revoked token
- **WHEN** a token is revoked and later presented
- **THEN** the request is refused with a 401 `unauthorized` error

#### Scenario: Read token on a write route
- **WHEN** a `read` token is presented on `POST /api/v1/tasks`, `PATCH`, `DELETE` or `POST /api/v1/sync`
- **THEN** the response is a 403 `insufficient_scope` error and nothing changes

#### Scenario: Agent token on a REST write route
- **WHEN** an `agent` token is presented on `POST /api/v1/tokens`, `PUT /api/v1/settings/mcp`, `POST /api/v1/sync` or `DELETE /api/v1/projects/{id}` (routes outside the agent content routes)
- **THEN** the response is a 403 `insufficient_scope` error and nothing changes

#### Scenario: Create an agent token
- **WHEN** a user creates a token with scope `agent`
- **THEN** the token list shows it with scope `agent` and the `token.created` audit event records `token_scope: agent`

#### Scenario: Invalid scope
- **WHEN** a user creates a token with scope `superuser`
- **THEN** the response is a 400 `invalid_input` error naming the allowed scopes and no token exists

#### Scenario: Existing tokens keep full access
- **WHEN** a token created before scopes existed is presented on a write route
- **THEN** the request is processed as before

#### Scenario: Admin token created from a session only
- **WHEN** a session that re-authenticated within ten minutes creates a token with scope `admin`, and later a bearer token (even an `admin` one) asks for another `admin` token
- **THEN** the first request answers 201 with scope `admin` and the second a 403 `session_required` error with no token created

#### Scenario: Admin token stored safely for older servers
- **WHEN** an `admin` token is created
- **THEN** it is stored as a `read` scope row plus an admin marker row, so a server without the marker treats it as read-only

#### Scenario: Read and agent tokens cannot list tokens
- **WHEN** a `read` or an `agent` token is presented on `GET /api/v1/tokens`
- **THEN** the response is a 403 `insufficient_scope` error, while a session and a `full` token get the list

### Requirement: Cross-site request protection
A state-changing request authenticated by a session cookie SHALL be refused when its `Origin` header is present and does not match the server's public origin. With `OPENTODO_BASE_URL` set, an `Origin` that is not the base URL's origin SHALL be accepted only when it names the request's host and that host is the base URL's host, so a page under another name that resolves to the server (DNS rebinding) is cross-site. The same check guards registration and sign-in. A state-changing request authenticated by a session cookie that carries no `Origin` SHALL be refused with 403 `bad_origin` when its `Sec-Fetch-Site` header is present and is not `same-origin`, and, when it carries neither header, unless it declares `Content-Type: application/json` (any parameters allowed): a browser too old to send either header can send a cross-site write only as a form or a navigation, which cannot declare that type without a CORS preflight, and a browser that sends a preflight also sends `Origin` (the server grants preflights only to the origins of `OPENTODO_CORS_ORIGINS`, and never lets them use the cookie, see http-api "Cross-origin requests with an API token"), while non-browser clients such as earlier `ot` releases send JSON. The refusal's message SHALL say to use an API token for scripts or to update the browser. `GET` and `HEAD` requests are not subject to this check, and requests authenticated by a bearer token are not subject to it either. The check creates no ops, so offline behaviour and convergence are unaffected.

#### Scenario: Cross-site POST with cookie
- **WHEN** a browser on another origin sends a POST that carries the session cookie
- **THEN** the response is a 403 `bad_origin` error and nothing changes

#### Scenario: Same-origin POST with cookie
- **WHEN** the app on the server's own origin sends a POST that carries the session cookie
- **THEN** the request is processed normally

#### Scenario: Rebound host name with a base URL
- **WHEN** `OPENTODO_BASE_URL` is `https://todo.example.com` and a request carries `Host: rebind.example` and `Origin: http://rebind.example`
- **THEN** it is refused with 403 `bad_origin`

#### Scenario: Cookie form write with neither Origin nor Sec-Fetch-Site
- **WHEN** a POST, PATCH, PUT or DELETE carries the session cookie, no `Origin`, no `Sec-Fetch-Site`, and a form, multipart, plain-text or no content type
- **THEN** it is refused with 403 `bad_origin` naming API tokens, and nothing changes

#### Scenario: Fetch Metadata from another site
- **WHEN** a cookie write carries no `Origin` and `Sec-Fetch-Site` is `cross-site`, `same-site` or `none`
- **THEN** it is refused with 403 `bad_origin`

#### Scenario: The app's own pages without Origin
- **WHEN** a cookie write carries no `Origin` and `Sec-Fetch-Site: same-origin`
- **THEN** it is processed normally

#### Scenario: A non-browser client with a session
- **WHEN** a client signed in with a password sends `POST /api/v1/tokens` with the session cookie, `Content-Type: application/json` and neither header
- **THEN** the token is created, as before

#### Scenario: Bearer tokens are unaffected
- **WHEN** a request authenticated by a bearer token carries neither `Origin` nor `Sec-Fetch-Site`
- **THEN** it is processed normally

### Requirement: Agent content routes
An `agent` token SHALL write only on `POST /api/v1/tasks|projects|labels|sections|reminders`, `POST /api/v1/tasks/{id}/comments`, `PATCH /api/v1/tasks/{id}` (not `assignee_id`, `parent_id`, `position` or a restore), `PATCH /api/v1/projects/{id}` (`name`, `color`, `icon`, `parent_id`, `description`, or `archived` alone), `PATCH /api/v1/sections/{id}` (`name`, `color`, `icon`, `position`), `PATCH /api/v1/labels/{id}` (`name`, `color`, `position`), `PATCH /api/v1/reminders/{id}` (`offset_minutes`, `fire_at` of an absolute reminder), `DELETE /api/v1/reminders/{id}`, `POST /api/v1/time-entries`, `POST /api/v1/time-entries/stop`, `PATCH /api/v1/time-entries/{id}` (entries the same token created) and `DELETE /api/v1/tasks/{id}` (own creations), while both assistant switches are on, through the agent tool registry with MCP's limits, audit, E2EE refusal and mention suppression. On the task routes the accepted fields SHALL be `title`, `description`, `project_id`, `section_id`, `parent_id` (create only), `priority`, `due`, `labels`, `estimate_minutes`, `recurrence`, `fields`, `origin`, `deadline`, `start`, `evening`, `blocked_by` and `location`, plus `completed_at` and `deleted_at` on PATCH (a non-null `completed_at` completes the task at the server's time, and on a task already completed SHALL answer 403 `insufficient_scope` rather than change nothing), each validated by the registry exactly as the sync path validates it and answered with the registry's codes (400 `invalid_input` naming the field, 404 `not_found`, 403 `forbidden`, 409 `encryption_enabled`). A project PATCH carrying `archived` together with another field SHALL be 400 `invalid_input`. `POST /api/v1/time-entries` with `taskId` alone SHALL start a timer and SHALL answer 409 `timer_running` while another entry of the user runs, unless the body carries `stopRunning: true`. Other write routes and fields, including `DELETE` of sections, labels, projects and time entries, SHALL answer 403 `insufficient_scope`. A task in a project kept away from AI assistants (OpenSpec `agent-project-exclusion`) SHALL be `not_found` on these routes, as SHALL its sections, reminders and time entries, and a create into such a project SHALL be refused the same way.

#### Scenario: Agent creates a task through REST
- **WHEN** both switches are on and an `agent` token POSTs `{"title":"Water plants"}` to `/api/v1/tasks`
- **THEN** the response is 201, an `agent.write` audit event is recorded, and devices show the task after sync

#### Scenario: Agent defers a task through REST
- **WHEN** both switches are on and an `agent` token PATCHes `/api/v1/tasks/{id}` with `{"start": "2026-10-31", "deadline": "2026-11-06", "evening": true}`
- **THEN** the response is 200 with the task carrying those three values, one operation per field is written with device `agent:<token-id>`, and devices show the task deferred after sync

#### Scenario: Agent sets blockers through REST
- **WHEN** an `agent` token PATCHes a task with `{"blocked_by": ["<other-task-id>"]}` naming an open task of the same project
- **THEN** the response is 200 and the task shows as waiting for that task on every device after sync

#### Scenario: Invalid planning value through REST
- **WHEN** an `agent` token PATCHes a task with `{"start": "later"}` or a `blocked_by` that names an Inbox task from a shared project
- **THEN** the response is 400 `invalid_input` naming the field and nothing changes

#### Scenario: Switch off
- **WHEN** the user's switch is off and an `agent` token POSTs to `/api/v1/tasks`
- **THEN** the response is 403 `writes_disabled_by_user` and nothing is created

#### Scenario: Forbidden field
- **WHEN** an `agent` token PATCHes a project with `{"workspace_id": "…"}` or a task with `{"assignee_id": "…"}`
- **THEN** the response is 403 `insufficient_scope` and nothing changes

#### Scenario: Limits shared with MCP
- **WHEN** an `agent` token made 30 write calls in a minute through MCP and REST together and sends another REST write
- **THEN** the response is 429 `rate_limited` with `Retry-After` and nothing changes on any device

#### Scenario: Only its own creations go to the Trash
- **WHEN** an `agent` token sends `DELETE /api/v1/tasks/{id}` for a task the user created in the web app
- **THEN** the response is 403 `not_permitted` and the task stays

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials POSTs to `/api/v1/tasks/{id}/comments`
- **THEN** the response is 401 `unauthorized`

#### Scenario: Encrypted account
- **WHEN** an `agent` token of an encrypted account POSTs a task with a title, or PATCHes one with a plaintext `location`
- **THEN** the response is 409 `encryption_enabled` and no op is written

#### Scenario: Project kept away from assistants
- **WHEN** an `agent` token PATCHes a task of a project whose owner switched on "Keep away from AI assistants"
- **THEN** the response is 404 `not_found`, indistinguishable from a deleted task, and nothing changes

#### Scenario: Archive a project through REST
- **WHEN** both switches are on and an `agent` token of the project's admin PATCHes `/api/v1/projects/{id}` with `{"archived": true}`
- **THEN** the response is 200, the project and its sub-projects are archived on every device after sync, and one `agent.write` event for `archive_projects` is recorded

#### Scenario: Archive mixed with a rename
- **WHEN** an `agent` token PATCHes a project with `{"archived": true, "name": "Old"}`
- **THEN** the response is 400 `invalid_input` saying archiving goes on its own, and nothing changes

#### Scenario: Field values through REST
- **WHEN** an `agent` token PATCHes a task with `{"fields": {"<cost-id>": 120}}` where the task's project defines Cost as a number
- **THEN** the response is 200 with `"fields": {"<cost-id>": 120}` and one operation for that field is written with device `agent:<token-id>`

#### Scenario: Section and project note through REST
- **WHEN** an `agent` token POSTs `{"name":"Doing","project_id":"<p>"}` to `/api/v1/sections` and PATCHes `/api/v1/projects/<p>` with `{"description":"Budget approved."}`
- **THEN** both answer with the usual shapes (201 and 200), the section and the note reach every device after sync, and two `agent.write` events are recorded

#### Scenario: Reminder through REST
- **WHEN** an `agent` token POSTs `{"task_id":"<id>","kind":"relative","offset_minutes":0}` to `/api/v1/reminders` for a task due today at 10:00
- **THEN** the response is 201 with `fire_at` at 10:00 in the user's time zone

#### Scenario: Timer already running through REST
- **WHEN** the person's entry runs and an `agent` token POSTs `{"taskId":"<id>"}` to `/api/v1/time-entries`
- **THEN** the response is 409 `timer_running` and the person's entry keeps running; the same body with `"stopRunning": true` answers 201

#### Scenario: Deleting stays refused
- **WHEN** an `agent` token sends `DELETE /api/v1/time-entries/{id}`, `DELETE /api/v1/labels/{id}` or `DELETE /api/v1/sections/{id}`
- **THEN** the response is 403 `insufficient_scope` and nothing changes

#### Scenario: Reminder on a project kept away
- **WHEN** an `agent` token POSTs a reminder for a task of a project kept away from AI assistants
- **THEN** the response is 404 `not_found` and no reminder is created

#### Scenario: An agent token cannot move a completion
- **WHEN** an agent token sends `PATCH /api/v1/tasks/{id}` with a past `completed_at` for a task completed yesterday
- **THEN** the answer is 403 `insufficient_scope` naming `completed_at`, and the completion time stays as it was

### Requirement: Credential introspection
`GET /api/v1/me` SHALL include `auth: {method, scope}` where `method` is `session` or `token` and `scope` is `full`, `read` or `agent`, plus `token_id` and `token_name` for tokens and, for `agent` tokens, `writes_allowed` and (when false) `writes_denied` naming the switch that is off. The field is additive and SHALL never include the secret. It is server state and needs a connection.

#### Scenario: Agent token introspects
- **WHEN** an `agent` token calls `GET /api/v1/me`
- **THEN** the response contains `auth.method: "token"`, `auth.scope: "agent"`, the token's id and name and `writes_allowed`, and no secret

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials calls `GET /api/v1/me`
- **THEN** the response is 401 `unauthorized`

#### Scenario: Revoked token
- **WHEN** a revoked token calls `GET /api/v1/me`
- **THEN** the response is 401 `unauthorized` and no `auth` object is returned

### Requirement: Verifying a pending sign-up
`GET /api/v1/auth/verify/{token}` SHALL need no authentication and return the pending email and expiry. `POST /api/v1/auth/verify/{token}` SHALL create the account with the stored name and password, role `member`, consume the token and start a session, in one transaction, so a token creates at most one account. Registering the same address again SHALL replace the pending sign-up and invalidate the earlier token. Pending sign-ups are server data, never synced.

#### Scenario: Verification completes the account
- **WHEN** the person posts to the verify route with a pending token
- **THEN** the response is 201 with the user, a session cookie is set, the account has role `member`, and a `login.succeeded` event with method `register` is recorded

#### Scenario: Unknown, expired, replaced or used token
- **WHEN** the token is unknown, older than 24 hours, replaced by a later registration of the same address, or already used
- **THEN** both routes answer a 404 `verification_invalid` error with the same shape in every case

#### Scenario: Policy changed meanwhile
- **WHEN** open sign-up was turned off, or an account with the address was created by an invitation, before the token is used
- **THEN** the response is 403 `signup_closed` or 409 `email_taken` respectively and the pending sign-up is discarded

#### Scenario: Rate limited
- **WHEN** a client address exceeds 10 verify attempts within one minute
- **THEN** further attempts in that window are refused with a 429 `rate_limited` error

### Requirement: Self-service password reset request
`POST /api/v1/auth/password-reset` with `{"email"}` SHALL need no authentication and SHALL always answer 202 with the same body. When the address belongs to an active account and password sign-in is allowed, the server SHALL issue a single-use reset link valid 24 hours, revoking earlier unused links of the account, and mail it as a `password_reset` message. The lookup and the delivery SHALL happen after the answer, so neither the content nor the time of the answer reveals whether the address exists. Reset links are server data, never synced; the request needs a connection.

#### Scenario: Existing account
- **WHEN** someone posts the address of an active account
- **THEN** the response is 202, a reset message with a link to `/reset/<token>` arrives, and `password.reset_issued` is recorded with no actor and the account as target

#### Scenario: Unknown or deactivated address
- **WHEN** someone posts an address with no account, or the address of a deactivated account
- **THEN** the response is the same 202 within a similar time and nothing is sent

#### Scenario: Slow mail server
- **WHEN** the mail server takes seconds to answer and someone posts the address of an active account
- **THEN** the 202 arrives as fast as for an unknown address and the message is sent afterwards

#### Scenario: Outgoing email not configured
- **WHEN** the route is called on a server without outgoing email
- **THEN** the response is a 404 `smtp_disabled` error

#### Scenario: Invalid body or rate limited
- **WHEN** the body is not JSON or has no valid email, or a client address exceeds 10 requests within one minute
- **THEN** the response is 400 `invalid_input` or 429 `rate_limited` respectively and nothing is sent

#### Scenario: SSO-only server
- **WHEN** single sign-on is in SSO-only mode
- **THEN** the response is 202 and nothing is sent, because password sign-in is disabled; the owner keeps the server-shell recovery

### Requirement: Forgot password and verification screens
When the authentication status reports outgoing email, the sign-in screen SHALL show "Forgot password?" leading to `/forgot`, which asks for an email and shows the neutral confirmation. After a 202 registration the sign-up screen SHALL say to check the mailbox and offer a resend. `/verify/<token>` SHALL show the pending email and a "Create my account" action that completes the account, never on load alone. Offline, these screens SHALL say a connection is needed.

#### Scenario: Forgot password flow
- **WHEN** a visitor opens `/forgot`, enters an address and submits
- **THEN** the screen says that if an account exists a message is on its way, and offers the way back to sign-in

#### Scenario: Verification link opened by a scanner
- **WHEN** a mail scanner fetches `/verify/<token>` without activating the action
- **THEN** no account is created and the token stays pending

#### Scenario: Invalid verification link
- **WHEN** the preview answers `verification_invalid`
- **THEN** the screen explains that the link is no longer valid and offers to register again

#### Scenario: No outgoing email
- **WHEN** the authentication status reports `outgoingEmail.enabled: false`
- **THEN** the sign-in screen shows no "Forgot password?" link and `/forgot` shows the explanation that password resets go through an administrator on this server

### Requirement: A refused request from another host of the server is explained

When `OPENTODO_BASE_URL` is set and a browser request is refused because the page was opened at a host other than the base URL's, the server SHALL log one warning per such host, naming the host and the base URL, for at most 32 distinct hosts. The sign-in screen SHALL show the host the server is set up for instead of asking for a reload, when auth/status reports that host and it differs from the page's.

#### Scenario: Demo opened at its new domain with the old base URL
- **WHEN** the base URL is `https://opentodo-demo.pixari.dev` and a visitor on `https://demo.open-todo.app` presses "Try the demo" three times
- **THEN** each request is refused with 403 `bad_origin`, the log has exactly one warning naming `demo.open-todo.app` and the base URL, and the screen says the server is set up for `opentodo-demo.pixari.dev`

#### Scenario: A cross-site page is not reported
- **WHEN** a request to the same host carries an `Origin` of another site
- **THEN** it is refused as before and nothing is logged for it

#### Scenario: Made-up hosts cannot flood the log
- **WHEN** requests arrive for more than 32 different wrong hosts
- **THEN** warnings stop after 32 hosts

### Requirement: Credential and administration routes
The credential and administration routes SHALL accept a session or an `admin` token and SHALL refuse `full`, `read` and `agent` tokens with a 403 `insufficient_scope` error before changing anything. They change the second factor, passkeys, tokens, app passwords, linked identities, the own password, invitations, accounts, two-factor policy and resets, single sign-on, the encryption key record, settings that hold secrets, or the owner's security settings: whether webhooks may reach private networks, the map providers, whether AI assistants may connect and make changes (MCP), and audit log retention and address logging. Sessions keep each route's step-up rule.

#### Scenario: Full token on a credential route
- **WHEN** a `full` token is presented on `DELETE /api/v1/mfa/totp`, `POST /api/v1/tokens`, `POST /api/v1/users/{id}/password-reset` or `PUT /api/v1/settings/oidc`
- **THEN** the response is a 403 `insufficient_scope` error naming the admin scope and nothing changes

#### Scenario: Admin token on a credential route
- **WHEN** an `admin` token is presented on the same routes on an account with a second factor
- **THEN** the request is processed without a re-authentication challenge

#### Scenario: Full token elsewhere
- **WHEN** a `full` token creates a task, reads `GET /api/v1/users` or revokes another token
- **THEN** the request is processed as before

#### Scenario: Secret settings
- **WHEN** a `full` token reads or changes the outgoing-email settings, or changes the backup or assistant settings
- **THEN** the response is a 403 `insufficient_scope` error, while reading the other settings and lists, revoking tokens and app passwords and forgetting remembered browsers keep working with it

#### Scenario: Security settings
- **WHEN** the owner's `full` token changes `PUT /api/v1/settings/webhooks`, `PUT /api/v1/settings/maps`, `PUT /api/v1/settings/mcp` or `PUT /api/v1/settings/audit`
- **THEN** the response is a 403 `insufficient_scope` error and the setting is unchanged; the owner's session or `admin` token changes it as before, and reading these settings still works with a `full` token

#### Scenario: Whole-server archive
- **WHEN** the owner of a hosted tenant downloads `GET /api/v1/export/archive` with a `full` token, an `admin` token, or a recently confirmed session
- **THEN** the `full` token gets a 403 `insufficient_scope` error and the other two get the archive, because it holds every account's credentials

#### Scenario: Anonymous request
- **WHEN** a request without credentials reaches a credential route
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Declared route policy
Every route SHALL be registered with one declared access policy: anonymous with a reason, or signed in with the roles allowed (any, owner, owner and admins), the token scopes accepted, whether a session must have re-authenticated within ten minutes, and whether a demo instance refuses it. The server SHALL enforce it before the handler, role first. A test SHALL fail for a route without a policy and check the demo restrictions against the policies.

#### Scenario: Member on an owner route
- **WHEN** a member with a stale session calls `PUT /api/v1/settings/oidc` or `PUT /api/v1/settings/smtp`
- **THEN** the response is a 403 `forbidden` error, not a re-authentication request

#### Scenario: Route without a policy
- **WHEN** a developer registers a handler on the mux without a policy
- **THEN** the route policy test fails and names the registration

#### Scenario: Demo restrictions follow the policy
- **WHEN** a route's policy says a demo instance refuses it
- **THEN** a demo instance answers it with 403 `demo_restricted` before authentication, and every route that changes credentials, administration or owner settings is among those refused

### Requirement: Sign out everywhere
A user SHALL be able to end every session of their account (this one too), forget every remembered browser and revoke every API token and app password of the account in one step via `POST /api/v1/me/sign-out-everywhere`, from a session re-authenticated within ten minutes only, recorded as one `sessions.revoked` event with counts. Open event streams SHALL close at once. Settings → Account → Session SHALL offer it after a confirmation; it is online only and never queued.

#### Scenario: Sign out everywhere
- **WHEN** a user with a recently confirmed session signs out everywhere
- **THEN** the response is 204 with the session cookie cleared, every other session, API token and app password of the account is refused afterwards, a remembered browser is asked for the second factor again, and the password still signs in

#### Scenario: Token or stale session
- **WHEN** an API token calls the route, or a session older than ten minutes since its last proof
- **THEN** the response is a 403 `session_required` or `reauth_required` error and nothing is revoked

#### Scenario: Other accounts untouched
- **WHEN** one account signs out everywhere
- **THEN** the sessions and tokens of every other account keep working

### Requirement: Policy checked before hashing
The server SHALL check the sign-up policy, a first registration's setup token, an invitation or project invite link, the member limit and a password reset link before it hashes the submitted password, so a refused request costs no hash. These are server-side account checks: no op is written and devices are unaffected, offline or not.

#### Scenario: Closed sign-up costs no hash
- **WHEN** sign-up is closed and someone registers without an invitation
- **THEN** the response is 403 `signup_closed` and no password hash was computed

#### Scenario: Unknown invitation or reset link
- **WHEN** a registration carries an unknown invitation or project invite link, or a password reset uses an unknown link
- **THEN** the request is refused as before and no password hash was computed

### Requirement: Bounded password hashing
Password hashing and checking SHALL run at most twice the server's CPU count at a time (at least two); a request that cannot start within a second SHALL be answered 503 `busy` with `Retry-After` and change nothing. Sign-in SHALL refuse a password longer than 1,024 bytes with the usual 401 `invalid_credentials` without hashing it. No op is involved; devices are unaffected.

#### Scenario: Every hashing slot is busy
- **WHEN** every hashing slot stays in use for more than a second while a sign-in arrives
- **THEN** the response is 503 `busy` with a `Retry-After` header, no session is created, and the same request succeeds once a slot is free

#### Scenario: Over-long password at sign-in
- **WHEN** a sign-in submits a password of more than 1,024 bytes for an existing or an unknown address
- **THEN** the response is 401 `invalid_credentials` and no password hash was computed

### Requirement: Sign-in timing does not reveal password-less accounts
Sign-in with the address of an account that has no password (created by single sign-on or for a demo sandbox) SHALL cost the same password check as an unknown address or a wrong password and SHALL answer the same 401 `invalid_credentials`, so neither the answer nor its timing tells such an account apart.

#### Scenario: Password-less account
- **WHEN** someone signs in with a password for an account that has none
- **THEN** the server runs one password check against a dummy hash and answers 401 `invalid_credentials`

### Requirement: Coarse last-use times
The last-use time of an API token or an app password SHALL be updated when it is used and at most once a minute, so steady use does not cost a database write per request. A credential never used before SHALL get its first time on its first use. Authentication checks that need a request's token scope SHALL use the scope resolved when the request was authenticated instead of resolving the token again.

#### Scenario: Busy script
- **WHEN** a script sends many requests with the same token within a minute
- **THEN** the token's last-use time is written at most once in that minute

#### Scenario: First use
- **WHEN** a new token is used for the first time
- **THEN** its last-use time is set at once

### Requirement: API tokens in Settings
Settings → Integrations → API tokens SHALL list the user's API tokens as rows: the name, a scope badge (Full access, Read only, AI app, Admin), "Created" and "Last used" dates in the user's date format (coarse, as recorded), and a Revoke action that asks for confirmation. Creating a token SHALL use one dialog with the name, the scope as described choices (one line each saying what the scope allows) and the expiry. While the AI app scope is chosen, the dialog SHALL show the What AI may do line (ai-settings). It SHALL show the new token once in a monospace box with Copy and a line saying it will not be shown again. The list SHALL have an empty state naming what a token is for. Revoking or creating SHALL need a connection; offline the list shows its last loaded state with actions disabled.

#### Scenario: Token rows
- **WHEN** a user has a read-only token "Claude" created on 3 October and last used today
- **THEN** its row reads "Claude", the "Read only" badge, "Created 3 Oct · Last used today", and a Revoke action

#### Scenario: Shown once
- **WHEN** the user creates a token
- **THEN** the token is shown in a monospace box with Copy, the dialog says it will not be shown again, and after closing it the list shows the new row without the secret

#### Scenario: AI app scope says what it may do
- **WHEN** a user whose own change switch is off chooses the AI app scope in the token dialog
- **THEN** the dialog reads "Read your tasks" with the user's switch, and creating the token still works

### Requirement: A revoked device removes its local copy
When sessions are ended by **Sign out everywhere**, by deactivating the account or by deleting it, the server SHALL keep, for a year, a record of each ended session that holds only its token hash and its wipe key. `GET /api/v1/auth/status` SHALL return `wipeKey` (a per-session random key) to a signed-in cookie session, and SHALL answer the cookie of a recorded session with `authenticated: false` and `revoked: {proof}`, the HMAC-SHA256 of `opentodo device revoked v1` under that session's key. An expired session, and sessions ended by a password change, a password reset or the device's own sign-out, SHALL get no proof. The web app SHALL keep the key in its local database and, only when a proof matches it, SHALL remove everything sign-out removes (the local database with the outbox and the stored encryption key, the native shell's reminders, geofences, widget and biometric key, and the HTTP cache), end the cookie and show the sign-in screen with "This device was signed out and its data was removed." Device relay opt-ins of the ended sessions SHALL end with them. Unsynced changes on the device are lost. The wipe happens on the device's next contact with the server; a device that never connects again keeps its copy. The wipe removes only a local copy: the server's data and the other devices' convergence are unaffected.

#### Scenario: Signed out everywhere from another device
- **WHEN** a person signs out everywhere on their laptop and later opens the app on their phone
- **THEN** the phone's `auth/status` carries a proof that matches its key, the phone removes its local copy and outbox, and shows the sign-in screen with "This device was signed out and its data was removed."

#### Scenario: Account deactivated
- **WHEN** an admin deactivates an account and one of its devices next contacts the server
- **THEN** that device removes its local copy in the same way, and the account's data stays on the server

#### Scenario: Expired session keeps its data
- **WHEN** a device's session expired, or was ended by a password change elsewhere
- **THEN** `auth/status` carries no proof, the sign-in screen appears and the local copy and outbox stay, uploading after the next sign-in

#### Scenario: Forged answer
- **WHEN** an answer claims `revoked` with a proof that does not match the key the device stored, or the device has no stored key
- **THEN** nothing is removed

#### Scenario: Another account's sessions
- **WHEN** one account signs out everywhere
- **THEN** no session of another account is recorded, and those devices keep working

#### Scenario: Relay opt-ins end with the sessions
- **WHEN** a device opted in to the device relay and its account signs out everywhere
- **THEN** the opt-in is removed and its relay stream closes

#### Scenario: Device that stays offline
- **WHEN** a revoked device never contacts the server again
- **THEN** it keeps its local copy, as the security limits state

### Requirement: Tokens limited to chosen workspaces
Creating an API token (Settings, `POST /api/v1/tokens`, `ot token create --limit-to`) SHALL accept an optional list of workspaces the person belongs to; without one the token covers all workspaces as before. The list SHALL be fixed for the token's life and shown in the token list. A restricted token SHALL read and change only the projects, tasks, sections, custom fields, notes, labels, views and automation rules of those workspaces and the reminders, comments, attachments and time entries of their tasks; anything else SHALL answer as not found. A create without a workspace or project SHALL land in the token's first workspace, and a create or move into another workspace SHALL be refused with 403 `token_restricted`. `GET /api/v1/me` SHALL be workspace-aware and SHALL answer a restricted token with only the user, the credential (`auth`), the encryption state, the minimum client version and the person's own preferences, leaving out everything that may describe other workspaces or the whole account. The routes of the person's apps (see your-apps) SHALL accept a restricted token, which SHALL read the list and change only its own entry in it. Every other route not declared workspace-aware, including `/api/v1/sync`, export, import, settings, members, workspace management, tokens and backups, SHALL refuse a restricted token with 403 `token_restricted`. An unknown workspace id at creation SHALL be refused with 400 `invalid_input`.

#### Scenario: Work only
- **WHEN** a person creates a `full` token limited to the workspace Work and lists tasks with it
- **THEN** only tasks of Work's projects and Work's Inbox are returned, and asking for a task of the workspace Home answers 404 `not_found`

#### Scenario: New task without a project
- **WHEN** the token creates a task with only a title
- **THEN** the task is in Work's Inbox, not the default workspace's

#### Scenario: Sync and export are closed
- **WHEN** the restricted token calls `POST /api/v1/sync` or the export
- **THEN** the response is 403 `token_restricted`

#### Scenario: A token without a restriction
- **WHEN** a token is created without workspaces
- **THEN** it covers every workspace, as before

#### Scenario: Who am I with a restricted token
- **WHEN** an `agent` token limited to Work calls `GET /api/v1/me`
- **THEN** the answer carries the user, the token's scope, the encryption state and the preferences, and no kept-away projects, closed list, attachment usage or MFA state
- **AND** `ot mcp --decrypt` with that token and a key unlocked earlier starts and decrypts only Work's items

#### Scenario: Its own entry among the person's apps
- **WHEN** the restricted token puts its app's address and then tries to change the person's favourites through `POST /api/v1/sync`
- **THEN** the address is stored, and the second write is refused and the favourites are unchanged

### Requirement: App sign-in through the system browser
The server SHALL let the OpenTodo app sign in through the system's authentication sheet with an authorization code and PKCE (S256). `GET /app/sign-in` SHALL require a session, redirecting to sign-in first when there is none, and SHALL ask the user to confirm signing in the app on the named device. On confirmation it SHALL redirect to `opentodo://signed-in` with a single-use code that expires after 60 seconds and is bound to the challenge and `state`. `POST /api/v1/app/token` SHALL exchange the code and verifier for an access token valid for one hour and a refresh token. The same route SHALL exchange a refresh token for a new pair, rotating the refresh token on every use and revoking the grant when a used refresh token is presented again. The token route SHALL be rate limited and refused on a demo instance. App tokens SHALL carry the `app` scope, which is accepted wherever a `full` token is, and refused like a `full` token on credential and administration routes. App sign-in SHALL NOT depend on the owner's MCP switch.

Errors of `POST /api/v1/app/token`:

| Error | When |
|---|---|
| 400 `invalid_grant` | the code is unknown, used, expired, or does not match the verifier or the `state`; or the refresh token is unknown, revoked or reused |
| 400 `invalid_request` | a required field is missing or malformed |
| 403 `demo_restricted` | the server is a demo instance |
| 429 `rate_limited` | too many exchanges from this address |

#### Scenario: Signed in on the web already
- **WHEN** the user has a browser session and starts sign-in in the app
- **THEN** the sheet shows only the confirmation, and after Confirm the app holds an app token without the password being typed again

#### Scenario: Sign-in with a passkey
- **WHEN** the user has no session and signs in with a passkey in the sheet
- **THEN** the passkey ceremony runs as on the web, and the app receives its code after the confirmation

#### Scenario: Intercepted code
- **WHEN** another app receives the redirect and presents the code without the verifier
- **THEN** the response is 400 `invalid_grant`, no token is issued, and the code can no longer be used

#### Scenario: Not signed in at the confirmation
- **WHEN** `/app/sign-in` is opened without a session
- **THEN** the server shows its sign-in page and returns to the confirmation afterwards

#### Scenario: Reused refresh token
- **WHEN** a refresh token that was already exchanged is presented again
- **THEN** the response is 400 `invalid_grant` and every token of that grant stops working

#### Scenario: Administration route with an app token
- **WHEN** the app calls a route that requires an `admin` token or a recent session
- **THEN** the response is the same refusal a `full` token receives

### Requirement: App sessions alongside other sessions
App grants SHALL be listed with the user's sessions, showing "OpenTodo app", the device name sent at sign-in and the time of last use. Devices signed in through device sign-in SHALL be listed with them under their cleaned name, or as "Unnamed device", with their access and the time of last use, and SHALL NOT be shown as the OpenTodo app. Revoking one, a sign-out from the app (`POST /api/v1/app/sign-out`) or from the device (`POST /api/v1/device/sign-out` with its refresh token), signing out everywhere, a password change or reset or deactivation SHALL end the grant, and its tokens SHALL be refused from the next request.

#### Scenario: Revoke from the web
- **WHEN** the user revokes "OpenTodo app · iPhone" in the sessions list
- **THEN** the app's next request is refused with 401

#### Scenario: Sign out everywhere
- **WHEN** the user chooses Sign out everywhere on the web
- **THEN** the app's grant is revoked with the other sessions

#### Scenario: Revoke a device
- **WHEN** the user signs "Kitchen" out in the sessions list
- **THEN** the device's next request is refused with 401 and its refresh token with 400 `invalid_grant`

#### Scenario: Devices end with the other sessions
- **WHEN** the user signs out everywhere, changes or resets the password, or is deactivated
- **THEN** every device of that user is refused from its next request

#### Scenario: A read-only device signs itself out
- **WHEN** a device with the scope `read` posts its refresh token to `POST /api/v1/device/sign-out`
- **THEN** the response is 204 and the device is no longer listed

### Requirement: Signing out at an old address
`POST /api/v1/auth/logout` with a session cookie SHALL be accepted when its `Origin` is the request's own host (over http or https), even when `OPENTODO_BASE_URL` names another host, so an app still open at a server's former address can sign out after a domain move. An `Origin` of any other site, and `Sec-Fetch-Site` other than `same-origin` without an `Origin`, SHALL still be refused with 403 `bad_origin`. Every other cookie write SHALL keep "Cross-site request protection" unchanged.

#### Scenario: A domain move
- **WHEN** the base URL became `https://todo.new.example` and the app still open at the old address signs out
- **THEN** the session ends and the cookie is cleared

#### Scenario: Another site
- **WHEN** a page on another site sends the sign-out with the session cookie
- **THEN** it is refused with 403 `bad_origin` and the session stays

### Requirement: A code to connect an app

Settings SHALL show this server's address as text and as a QR code, for an app or a companion to connect to. It carries no
secret, and it is shown only to a signed-in member. It touches no synced data, so it has no offline or convergence behaviour.

#### Scenario: Scanned
- **WHEN** Ari opens Settings → Sessions → Connect an app and scans the code with OpenTodo Family
- **THEN** OpenTodo Family has the server's address and asks Ari to sign in

#### Scenario: Signed out
- **WHEN** someone who is not signed in opens the settings address
- **THEN** they see the sign-in screen and no address code

### Requirement: Device sign-in
The server SHALL let a device without a browser or a keyboard be signed in by a person on another device. `POST /api/v1/device/sign-in` SHALL accept the device's name, a scope, `read` or `full` (`read` when none is given), and optionally the workspaces it asks for, 1 to 50 workspace ids (every workspace of the person when none are given), and SHALL answer with a secret device code, a user code of 8 letters, the address of the sign-in page with and without the user code, a lifetime of 10 minutes and a polling interval of 5 seconds. The address SHALL use the configured base URL, and the address the device called when none is configured. A new sign-in SHALL never remove a pending one.

`POST /api/v1/device/token` SHALL answer the device's polls. Once a person has approved, it SHALL return an access token of the approved scope that is valid for one hour, and a refresh token, together with the `scope` and the `workspaces` that were granted (`null` for every workspace), so a narrowed approval is visible to the device. Exactly one poll SHALL collect an approval: when several arrive at the same time, one SHALL be answered with the tokens and every other with 400 `slow_down` and no token. The same route SHALL exchange a refresh token for a new pair, rotating the refresh token on every use and revoking the grant when a used one is presented again, except after a lost answer. A refresh token SHALL stop working 180 days after its last use, so a device that keeps refreshing stays signed in until it is signed out. A device's access token SHALL be accepted and refused exactly like an API token of its scope and workspaces, and SHALL NOT appear among the API tokens of `GET /api/v1/tokens`. An entry the device adds to the person's list of apps (`your-apps`) SHALL belong to the device, not to the access token it was added with: every later access token of the device SHALL change and remove that entry, and ending the device SHALL drop it, as revoking a token does. Where another requirement speaks of signed-in apps, a signed-in device is one; where one says that API tokens are kept, a device's access tokens are not meant.

An answer with tokens SHALL count as received when its access token is first used, when its refresh token is exchanged, or five minutes after the refresh token or the device code was first answered, whichever comes first. Until then, the same refresh token, or the same device code while the server holds it, SHALL get a new pair of the same grant; the pair it got before SHALL stop working, and that pair's refresh token SHALL count as used. Once the answer counts as received, the refresh token SHALL revoke the grant, and the device code SHALL get 400 `invalid_grant` and leave the grant as it is. A used refresh token other than the last one the device exchanged SHALL always revoke the grant. A grant that was ended SHALL NOT come back through the device code. A request whose device hung up SHALL either be finished or change nothing.

The three routes a device calls (`sign-in`, `token` and `sign-out`) SHALL need no session and no API token: what the device holds, its device code or its refresh token, is the credential. They SHALL send no CORS headers.

`POST /api/v1/device/sign-out` SHALL take a refresh token and end the grant it belongs to, also when the token was already exchanged or has expired. It SHALL give the same answer, 204 without a body, for a token it does not know, and SHALL then change nothing, so the answer never tells whether a token exists.

The server SHALL clean the device's name when the sign-in starts: it SHALL remove every character of the Unicode categories Cc (control) and Cf (format), trim the spaces around the name and cut it to at most 100 bytes without splitting a character. Only the cleaned name SHALL be kept, shown, listed and recorded. A name that is missing, or empty after cleaning, SHALL be shown as "Unnamed device".

The device code SHALL be stored only as a hash. Per address, counted as the rate limiters count it, starting SHALL be limited to 10 a minute and to 20 pending sign-ins, polling and refreshing together to 120 a minute, and signing out to 10 a minute in a window of its own; the server SHALL hold at most 500 pending sign-ins. Device sign-in SHALL NOT depend on the owner's MCP switch. `GET /healthz` and `GET /api/v1/health` SHALL carry `"device_sign_in": true`, and `false` on a demo instance.

Every route of device sign-in SHALL be in the demo deny list, the three public ones included: `POST /api/v1/device/sign-in`, `POST /api/v1/device/token`, `POST /api/v1/device/sign-out`, `GET /device`, `POST /api/v1/me/device-sign-in/lookup`, `POST /api/v1/me/device-sign-in` and `POST /api/v1/me/device-sign-in/cancel`. A demo instance SHALL answer each of them with 403 `demo_restricted` before authentication.

A sign-in SHALL be approved or cancelled only during its lifetime. The grant SHALL be created when the device collects its tokens, and only if the person has not signed out everywhere, changed or reset the password or been deactivated since approving; otherwise the poll SHALL be answered 400 `access_denied`. When one of these happens while a device collects or refreshes, the device SHALL be left without a token that is accepted.

Device sign-in needs the server and touches no synced data: offline, a device cannot be signed in, and nothing has to converge between devices.

Errors of `POST /api/v1/device/sign-in`:

| Error | When |
|---|---|
| 400 `invalid_request` | the scope is not `read` or `full`, the workspaces are empty, more than 50 or not ids, or the body is malformed |
| 403 `demo_restricted` | the server is a demo instance |
| 429 `rate_limited` | too many starts from this address, 20 sign-ins pending from it, or 500 pending on the server |

Errors of `POST /api/v1/device/token`:

| Error | When |
|---|---|
| 400 `authorization_pending` | nobody has answered yet |
| 400 `slow_down` | the device polled before its interval was over, and the interval grows by 5 seconds, up to 60; or another poll with the same device code is still being answered |
| 400 `access_denied` | the person cancelled, or ended their sessions before the device collected |
| 400 `expired_token` | the sign-in was not approved in time |
| 400 `invalid_grant` | the device code is unknown, used or forgotten (two minutes after its lifetime, once its refusal was answered, or after a restart), or the refresh token is unknown, expired, revoked or reused |
| 400 `invalid_request` | a required field is missing or malformed |
| 403 `demo_restricted` | the server is a demo instance |
| 429 `rate_limited` | too many requests from this address |

Errors of `POST /api/v1/device/sign-out`:

| Error | When |
|---|---|
| 400 `invalid_request` | the refresh token is missing or the body is malformed |
| 403 `demo_restricted` | the server is a demo instance |
| 429 `rate_limited` | too many sign-outs from this address, whatever the token |

#### Scenario: Signed in by scanning
- **WHEN** a display starts a sign-in as "Kitchen" with the scope `full`, and Ari scans its QR code with a phone that is signed in to OpenTodo and approves
- **THEN** the display's next poll returns an access token with the scope `full` and a refresh token
- **AND** the display can complete a task of Ari's

#### Scenario: Not signed in on the phone
- **WHEN** Ari scans the code in a browser without a session and signs in with single sign-on
- **THEN** the browser returns to the confirmation for the same code

#### Scenario: Started without credentials
- **WHEN** a device without a session or a token posts its name to `POST /api/v1/device/sign-in`
- **THEN** the response is 200 with the codes, and nothing but a person's approval turns them into access

#### Scenario: Nobody has answered
- **WHEN** the device polls before anyone has approved or cancelled
- **THEN** the response is 400 `authorization_pending` and no token is issued

#### Scenario: Polling too fast
- **WHEN** the device polls again after one second
- **THEN** the response is 400 `slow_down`

#### Scenario: Cancelled
- **WHEN** Ari chooses Cancel on the confirmation
- **THEN** the device's next poll is answered 400 `access_denied` and the codes can no longer be used

#### Scenario: Expired
- **WHEN** nobody approves within 10 minutes
- **THEN** the device's next poll is answered 400 `expired_token`, and the user code is refused as unknown

#### Scenario: Forgotten
- **WHEN** a device polls with a device code whose `expired_token` or `access_denied` it already received, or after the server restarted
- **THEN** the response is 400 `invalid_grant`

#### Scenario: Tokens are handed out once
- **WHEN** the device code is presented again after the device used its access token
- **THEN** the response is 400 `invalid_grant`, no further token is issued and the device stays signed in

#### Scenario: Two polls at the same time
- **WHEN** Ari has approved a device and, once its interval is over, two polls with its device code arrive at the same time
- **THEN** exactly one is answered with an access token and a refresh token, and the other with 400 `slow_down` and no token
- **AND** there is one grant, and the device is listed once

#### Scenario: Reused refresh token
- **WHEN** a refresh token that was already exchanged is presented again after the device used the new access token
- **THEN** the response is 400 `invalid_grant` and every token of that grant stops working

#### Scenario: A lost answer to a refresh
- **WHEN** the answer to a refresh never reaches the device, and the device sends the same refresh token again
- **THEN** it gets a new access token and a new refresh token and stays signed in
- **AND** the tokens of the lost answer stop working

#### Scenario: A lost answer to the first poll
- **WHEN** the answer with the first tokens never reaches the device, and the device polls again with the same device code
- **THEN** it gets a new access token and a new refresh token
- **AND** the person's list shows the device once

#### Scenario: A lost answer after five minutes
- **WHEN** a device sends a refresh token again more than five minutes after it was exchanged
- **THEN** the response is 400 `invalid_grant` and every token of that grant stops working

#### Scenario: A copied refresh token before the answer is received
- **WHEN** someone sends a copy of the refresh token after the device exchanged it and before the device used its new access token
- **THEN** the copy gets a pair and the device's own pair stops working
- **AND** every token of the grant stops working as soon as the device sends its refresh token

#### Scenario: The device was signed out after a lost answer
- **WHEN** the answer with the first tokens never reaches the device, the person ends the device in Settings, and the device polls again
- **THEN** the response is 400 `invalid_grant` and the device is not back in the list

#### Scenario: A scope that is not offered
- **WHEN** a device starts a sign-in with the scope `admin`
- **THEN** the response is 400 `invalid_request` and no sign-in is pending

#### Scenario: Malformed workspaces
- **WHEN** a device starts a sign-in with an empty list of workspaces, or with 51
- **THEN** the response is 400 `invalid_request` and no sign-in is pending

#### Scenario: Too many pending
- **WHEN** 20 sign-ins from one address are pending and that address starts another
- **THEN** the response is 429 `rate_limited`, and the 20 stay pending

#### Scenario: Signed out before the device collected
- **WHEN** Ari approves a device, then chooses Sign out everywhere before the device's next poll
- **THEN** that poll is answered 400 `access_denied`, no grant is created and no device is listed

#### Scenario: Signed out while the device collects
- **WHEN** Ari changes the password at the moment an approved device collects its tokens
- **THEN** afterwards no token the device holds is accepted and no device is listed, whichever finished first

#### Scenario: A device in the list of apps
- **WHEN** a device with the scope `full` adds itself with `PUT /api/v1/apps/self`, refreshes its tokens and then puts a new address
- **THEN** the list holds the new address in place of the old one, and no second entry
- **AND** after the device is signed out, its entry is gone

#### Scenario: Administration route with a device token
- **WHEN** a device with the scope `full` calls a route that requires an `admin` token or a recent session
- **THEN** the response is the same refusal a `full` API token receives

#### Scenario: Demo instance
- **WHEN** a device without a session or a token calls `POST /api/v1/device/sign-in`, `/api/v1/device/token` or `/api/v1/device/sign-out` on a demo instance
- **THEN** each response is 403 `demo_restricted`, no sign-in is pending and no token is issued or ended

#### Scenario: Sign-out with an unknown token
- **WHEN** an unknown refresh token is posted to `POST /api/v1/device/sign-out`
- **THEN** the response is 204, the same as for a valid token, and no grant is ended

#### Scenario: Sign-out after a lost answer
- **WHEN** a device that never received the answer to its last refresh posts the refresh token it still has to `POST /api/v1/device/sign-out`
- **THEN** the response is 204, and the device is no longer listed

#### Scenario: Too many sign-outs
- **WHEN** an address posts its 11th sign-out within a minute
- **THEN** the response is 429 `rate_limited`, for a valid token as for an unknown one, and no grant is ended
- **AND** polls and refreshes from that address are still answered

#### Scenario: End-to-end encrypted account
- **WHEN** a device is signed in to an end-to-end encrypted account
- **THEN** it reads the same encrypted content as an API token of that scope, and the key is not passed to it

### Requirement: Approving a device
`GET /device` SHALL require a session, running sign-in first when there is none, and SHALL ask for the user code when the address does not carry one. Before anything is granted, the person SHALL see the user code, as the most prominent element, large and above the device's name, the name the device gave itself, the access it asks for and the workspaces it asks for, and SHALL be told that the name comes from the device and that they should continue only for a device they are signing in themselves. The person SHALL compare the user code with the one on the device: the confirmation SHALL ask whether the device shows the same code, and SHALL ask it also when the QR code filled the code in, never presenting a code from the address as already checked. The lookup SHALL name only the requested workspaces that are the person's own, and the confirmation SHALL show them all selected; it SHALL NOT name any other requested workspace or say whether it exists. When none of the requested workspaces is the person's, the confirmation SHALL say that the device asks for a workspace the person is not in and SHALL offer only Cancel. The cleaned name SHALL be shown as plain text and marked as named by the device. The access SHALL be described as what a token of that scope reaches: everything in the account, to see for `read` and to see and change for `full`, except the sign-in settings. On an end-to-end encrypted account the confirmation SHALL say that the device cannot read the content. Opening the address SHALL NOT approve anything.

Looking up, approving (`POST /api/v1/me/device-sign-in`) and cancelling (`POST /api/v1/me/device-sign-in/cancel`) SHALL accept only a browser session, never a token. Approving SHALL also need a session confirmed within the last ten minutes, as creating an API token does. The first answer decides; a later one SHALL change nothing. Case, spaces and hyphens in a user code SHALL NOT matter. A code that names no pending sign-in is a wrong code, whether it never existed, expired or was answered; wrong codes SHALL be limited to 10 in 15 minutes per account and 20 a minute per address, over looking up and answering together. The person SHALL be able to give a device that asked for `full` only `read`, and to narrow it to some of the workspaces it asked for, or, when it named none, to 1 to 50 of their own, and SHALL NOT be able to give it more than it asked for, in access or in workspaces. An approval that names no scope SHALL grant the requested one, and one that names no workspaces SHALL grant every requested workspace that is the person's own, or every workspace of the person when none were requested. An approval SHALL be refused, and the device SHALL stay pending, when it names a scope that reaches further than the requested one, when it names a workspace that is not the person's own or was not requested, or when the device asked only for workspaces that are not the person's. An approval, a device signed out in Settings or by itself, and a reused refresh token SHALL be recorded in the audit log with the device's name and without any code or token; a device ended by signing out everywhere, a password change or reset or deactivation is covered by the event of that action.

#### Scenario: The link alone grants nothing
- **WHEN** a signed-in person opens the address with a valid user code and closes the page without answering
- **THEN** the device keeps receiving `authorization_pending`

#### Scenario: Comparing a scanned code
- **WHEN** Ari scans the QR code, so the address already carries the user code
- **THEN** the confirmation still shows the code large, above the name, and asks whether the device shows the same code
- **AND** nothing on it says that the code was already checked, and the device stays pending until Ari approves

#### Scenario: Typed code
- **WHEN** Ari opens `/device` and types `wdjb mjht` for the code `WDJB-MJHT`
- **THEN** the confirmation for that device is shown

#### Scenario: Unknown code
- **WHEN** a signed-in person enters a code that is unknown, expired or already answered
- **THEN** the response is 404 `not_found` and the page offers to enter a code again

#### Scenario: Guessing codes
- **WHEN** an account has entered 10 wrong codes within 15 minutes
- **THEN** its next attempt is answered 429 `rate_limited`, also for a correct code

#### Scenario: Not authenticated
- **WHEN** a request without a session looks up, approves or cancels a user code
- **THEN** the response is 401 `unauthorized`

#### Scenario: Answering with a token
- **WHEN** a request with an API token of any scope tries to approve a device
- **THEN** the response is 403, `insufficient_scope` for a `read` or `agent` token and `session_required` for any other, and the device stays pending

#### Scenario: Session not confirmed recently
- **WHEN** Ari, who signed in an hour ago, approves a device
- **THEN** the response is 403 `reauth_required` and the device stays pending
- **AND** after Ari confirms with the password, a code or the provider, the same approval succeeds

#### Scenario: Cancelling needs no confirmation
- **WHEN** Ari, who signed in an hour ago, chooses Cancel
- **THEN** the response is 204 and the device's next poll is answered 400 `access_denied`

#### Scenario: Two-factor enrolment pending
- **WHEN** a person whose account must set up a second factor first opens `/device` or approves a device
- **THEN** the response is 403 `mfa_enrolment_required` and the device stays pending

#### Scenario: A name that tries to mislead
- **WHEN** a device names itself with a right-to-left override or other invisible characters
- **THEN** the confirmation shows the name without them, marked as named by the device, and so do the list of signed-in apps and the audit log

#### Scenario: A long name
- **WHEN** a device names itself with 300 bytes
- **THEN** the sign-in starts, and the confirmation shows at most the first 100 bytes, without a broken character at the end

#### Scenario: No name
- **WHEN** a device sends no name, or one made only of spaces and invisible characters
- **THEN** the confirmation and the list of signed-in apps show it as "Unnamed device"

#### Scenario: What full access means
- **WHEN** Ari is asked to approve a device with the scope `full`
- **THEN** the confirmation says it can see and change everything in the account except the sign-in settings, not only tasks

#### Scenario: Limited to a workspace
- **WHEN** Ari approves a device for the workspace Home only
- **THEN** every access token of that device reaches Home and no other workspace, also after a refresh

#### Scenario: Someone else's workspace
- **WHEN** the answer names a workspace that is not the person's own
- **THEN** the response is 400 `invalid_input` and the device stays pending

#### Scenario: A device asks for a workspace
- **WHEN** a device starts a sign-in with the scope `full` and the id of the workspace Home, and Ari approves without naming workspaces
- **THEN** every access token of that device reaches Home and no other workspace, also after a refresh
- **AND** the confirmation named Home before Ari answered

#### Scenario: Narrowing a request
- **WHEN** a device asks for Home and Garage and Ari approves it for Home only
- **THEN** the device reaches Home and not Garage

#### Scenario: Narrowing the access
- **WHEN** a device asks for `full` and Ari approves it with `read`
- **THEN** the token response carries the scope `read`, and the device is refused on every write, also after a refresh

#### Scenario: Widening the access
- **WHEN** a device asks for `read` and the answer names `full`
- **THEN** the response is 400 `invalid_input` and the device stays pending

#### Scenario: Widening a request
- **WHEN** a device asks for Home and the answer names Home and Work, both Ari's
- **THEN** the response is 400 `invalid_input` and the device stays pending

#### Scenario: A requested workspace that is not the person's
- **WHEN** a device asks for Home and for a workspace Ari is not a member of, and Ari approves without naming workspaces
- **THEN** the device reaches Home only, and the confirmation did not name the other workspace

#### Scenario: Nothing requested is the person's
- **WHEN** a device asks only for workspaces Ari is not a member of and Ari approves
- **THEN** the response is 400 `invalid_input` and the device stays pending

#### Scenario: The name is the device's claim
- **WHEN** a device names itself "OpenTodo support" and Ari opens the confirmation
- **THEN** it shows the name as plain text with the note that the device chose it, and shows the user code large beside the question whether the device shows the same

#### Scenario: Approving on a demo instance
- **WHEN** a person on a demo instance opens `/device`, or looks up, approves or cancels a user code
- **THEN** the response is 403 `demo_restricted` and nothing changes

#### Scenario: A narrowed approval is visible
- **WHEN** a device asks for Home and Garage and Ari approves it for Home only
- **THEN** the token response carries the scope and the workspace Home only, and for an approval without a limit `workspaces` is `null`

#### Scenario: A workspace the person is not in
- **WHEN** a device asks for a workspace Ari is not a member of and only that one, and Ari opens the confirmation
- **THEN** it says the device asks for a workspace Ari is not in, names none, and offers only Cancel

#### Scenario: A link sent to someone else
- **WHEN** a stranger starts a sign-in as "OpenTodo support" and sends its link to Ari, whose session is an hour old, and Ari opens it
- **THEN** nothing is granted and the device keeps receiving `authorization_pending`
- **AND** the confirmation shows the user code large above the name, shows the name as the device's claim, and says to continue only for a device Ari is signing in and has in front of them
- **AND** approving is refused with 403 `reauth_required` until Ari confirms with the password, a code or the provider

### Requirement: Documented limits of device sign-in
`SECURITY.md` and the threat model (`docs/security/threat-model.md`) SHALL record, in the release that brings device sign-in:
- the three routes anyone can call without a session or an API token (`POST /api/v1/device/sign-in`, `POST /api/v1/device/token` and `POST /api/v1/device/sign-out`), why they are public and the limits of each;
- that without TLS the device code, the access token and the refresh token cross the network in clear text, so whoever can read that traffic can take over the device's access;
- that the server holds at most 500 pending sign-ins, so whoever keeps all of them in use stops everyone else from starting one, while signed-in devices and every other way to sign in keep working.

The threat model SHALL list the clear-text tokens and the 500 pending sign-ins under what is not defended.

#### Scenario: Reading the security policy
- **WHEN** an operator reads `SECURITY.md`
- **THEN** it names the three public routes, says that without TLS a device's tokens can be read on the network, and says that at most 500 sign-ins can be pending

#### Scenario: Reading the threat model
- **WHEN** a reviewer reads the section on device sign-in in the threat model
- **THEN** it names the three public routes with their limits, and lists the clear-text tokens without TLS and the 500 pending sign-ins under "Not defended"

### Requirement: Devices do not sign out others
A token of a signed-in device SHALL be refused with 403 `device_refused`, whatever its scope, on the routes that sign out or revoke the person's other access: deleting an API token, signing out a signed-in app or device, disconnecting a connected app, revoking an app password, forgetting one or every trusted device, and revoking an agent's token or disabling or deleting an agent. Other API tokens SHALL keep these routes as before. A device SHALL still sign itself out.

#### Scenario: A full device tries to revoke a token
- **WHEN** a device signed in with full access deletes one of the person's API tokens
- **THEN** the server answers 403 `device_refused` and the token keeps working

#### Scenario: An ordinary full token still can
- **WHEN** an ordinary full API token deletes another of the person's API tokens
- **THEN** the token is deleted as before
