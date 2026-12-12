## ADDED Requirements

### Requirement: Clients are a separate kind of identity
A client SHALL be a person the team lets use the portal, with an email address, a name, a password, a language, notification preferences and a status (`active` or `deactivated`), stored as server state that is never an op and never synced. A client SHALL NOT be an account: no account sign-in, app sign-in exchange, passkey, second-factor, API token, app password, CalDAV, MCP or single sign-on path SHALL accept a client's email and password or a client's session, and a client SHALL hold no workspace. Client email addresses SHALL be unique among clients, compared case-insensitively, and MAY equal an account's address, as a separate identity.

#### Scenario: Client password on the app's sign-in
- **WHEN** a client submits their email and portal password to `POST /api/v1/auth/login`
- **THEN** the response is 401 `invalid_credentials`, exactly as for an unknown address, and no session is created

#### Scenario: Same address as a member
- **WHEN** an admin invites bob@example.com as a client while bob@example.com is a member account
- **THEN** the invitation is created, and after accepting it Bob signs in to the app with his account password and to the portal with his client password, each giving access only to its own side

### Requirement: Inviting clients
The server owner and admins SHALL invite clients through `POST /api/v1/client-invitations` with one address or a list of at most 100, each with the desks it grants among the server's desks. Duplicate addresses in a list SHALL be merged. An address that is already a client SHALL get the desks added instead of a new invitation. Each invitation SHALL be single use, valid for 7 days, stored only as a hash of its secret, mailed as `client_invitation` when outgoing email is on, and shown once as a link to copy when it is off. The owner and admins SHALL resend an invitation (a new secret; the old link stops working) and revoke it. Opening `/portal/accept/<token>` SHALL ask for a name and a password under the account password policy, create the client, grant its desks, link the client's earlier requests whose address is proven (see "Earlier requests of a proven address"), and sign the client in. The routes SHALL accept a signed-in session of the owner or an admin, or an `admin` token, and require a recent re-authentication for a session.

#### Scenario: Invite a list
- **WHEN** an admin pastes "ana@example.ch, ben@example.ch, ana@example.ch" with the desk "Support"
- **THEN** two invitations exist, two `client_invitation` messages are sent, and the answer lists both addresses

#### Scenario: Accepted
- **WHEN** Ana opens her invitation within 7 days, sets her name and a valid password
- **THEN** she is a client of "Support", she is signed in to `/portal`, and the invitation link no longer works

#### Scenario: Expired invitation
- **WHEN** Ana opens her invitation after 8 days
- **THEN** the page says the invitation is no longer valid and no client exists

#### Scenario: Unauthenticated
- **WHEN** a request without a session or token calls `POST /api/v1/client-invitations`
- **THEN** the answer is 401 and no invitation exists

#### Scenario: Member refused
- **WHEN** a member calls `POST /api/v1/client-invitations`
- **THEN** the answer is 403 `forbidden` and no invitation exists

#### Scenario: Full token refused
- **WHEN** the owner calls `POST /api/v1/client-invitations` with a `full` API token
- **THEN** the answer is 403 `insufficient_scope` and no invitation exists

#### Scenario: Too many addresses
- **WHEN** an admin sends 101 addresses in one call
- **THEN** the answer is 400 `invalid_input` naming the limit and no invitation exists

### Requirement: Portal sign-in and sessions
A client SHALL sign in at `/portal` with email and password through `POST /api/v1/portal/auth/sign-in`, which SHALL set the `opentodo_portal` cookie (HttpOnly, SameSite=Lax, Secure under the same rule as the account session cookie) holding a new secret whose hash alone is stored. Portal sessions SHALL expire after the configured session lifetime and SHALL be revoked by signing out, by a password change or reset, and by deactivation, deletion or erasure of the client. A wrong email or password SHALL answer 401 `invalid_credentials` without revealing whether the address is a client, with the same timing. Portal sign-in SHALL follow the brute-force rules of account sign-in, counted in windows of its own. A deactivated client SHALL NOT sign in. A client SHALL change their password and request a reset link (`client_password_reset`, 24 hours, single use) from the portal; the owner and admins SHALL send one from Settings → Clients.

#### Scenario: Sign-in
- **WHEN** an active client submits a correct email and password
- **THEN** the response sets `opentodo_portal` and the portal lists the client's requests

#### Scenario: Wrong password
- **WHEN** a client submits a wrong password
- **THEN** the answer is 401 `invalid_credentials`, the same as for an address that is no client

#### Scenario: Lockout
- **WHEN** 10 wrong passwords for one client arrive within 15 minutes from different addresses
- **THEN** that client's password sign-in is refused with 429 until the window ends, and `client.locked` is recorded

#### Scenario: Deactivated while signed in
- **WHEN** an admin deactivates a client who has the portal open
- **THEN** the client's next portal request answers 401 and the portal shows the sign-in screen

### Requirement: Desks a client may use
The owner and admins SHALL grant and revoke the desks each client may use, as server state that is never an op. A grant SHALL name a project that is a desk. A client SHALL see and open requests only in desks granted to them now: revoking a grant SHALL hide that desk's requests from the client at once and SHALL keep the requests as the team's tasks.

#### Scenario: Grant revoked
- **WHEN** an admin revokes Ana's grant for "Support" while she has three requests there
- **THEN** her portal no longer lists them, `GET /api/v1/portal/requests/{id}` answers 404 for each, and the team still has the three requests

### Requirement: Clients in Settings
Settings SHALL have a Clients section for the owner and admins listing each client's name, email, status, desks and last seen (by day), and pending invitations with their expiry. From it they SHALL invite (singly or as a pasted list), resend or revoke an invitation, deactivate, reactivate, delete, send a password reset, change desks, link or unlink a request by hand, export a client's data and erase a client. The section SHALL be reachable by keyboard, readable at 360 px, and in light and dark. Members SHALL NOT see it.

#### Scenario: Last seen
- **WHEN** a client used the portal this morning
- **THEN** the list shows "Today" and no finer time

### Requirement: Deleting, exporting and erasing a client
Deleting a client SHALL remove its sessions, invitations, grants and request links, and SHALL keep its requests as tasks with their requester. Exporting a client SHALL answer JSON with the client's account fields and, for each linked request, exactly what the portal shows of it. Erasing a client SHALL delete it and SHALL replace the requester's name and email on its linked requests, and the guest name on its replies, with "Former client" through operations, keeping comment bodies. Each SHALL need the owner or an admin with a recent re-authentication. The client SHALL also export their own data from the portal. The documentation SHALL say that task history keeps earlier values until the op log is compacted.

#### Scenario: Erased
- **WHEN** the owner erases the client Ana, who has two requests with replies
- **THEN** Ana can't sign in, both requests show "Former client" as requester and as the name on her replies on every member's device after sync, and the reply texts remain

#### Scenario: Export
- **WHEN** an admin exports Ana's data
- **THEN** the file holds her name, email, desks and her requests with their public conversation, and no internal note, label or custom field

### Requirement: Earlier requests of a proven address
When a client's address is proven, by accepting an invitation or opening a sign-up link, the server SHALL link to the client the existing requests in the desks the client may use whose requester email equals that address. The server SHALL also link a later request when it comes from the portal, or from a form with email confirmation once confirmed from that address. It SHALL NOT link a request from an unconfirmed public form submission. Links SHALL be written only by the server, never through sync, and changing a request's requester SHALL NOT change who it is linked to.

#### Scenario: Earlier requests appear
- **WHEN** Ana sent two requests to "Support" through its public form last month and then accepts an invitation to "Support"
- **THEN** her portal lists both requests

#### Scenario: Typed address not trusted
- **WHEN** someone else submits an unconfirmed public form of "Support" with Ana's address
- **THEN** the request is not in Ana's portal, and it keeps its own request page

#### Scenario: Requester edited
- **WHEN** a member changes the requester of Ana's linked request to ben@example.ch, who is also a client
- **THEN** the request stays in Ana's portal only, and its request emails still go to Ana

### Requirement: Accounts from requests
A desk SHALL carry `portal_signup`, an additive op field, off by default, that only its owner and admins write, offline first and converging by last-writer-wins. While it is on and the portal is enabled with outgoing email, the desk's request pages SHALL offer the requester a portal account: `POST /api/v1/portal/signup`, authorised by the request page's secret, SHALL send a `client_signup` link to the request's requester address and SHALL answer the same whether or not a message was sent. Opening the link within 24 hours SHALL ask for a name and password, create the client (or use the existing client with that address), grant the desk and link the request. Nothing SHALL be created before the link is opened.

#### Scenario: Offer accepted
- **WHEN** a requester of a desk with `portal_signup` on clicks "Get a portal account" on their request page and opens the emailed link
- **THEN** they are a client of that desk and the request is in their portal

#### Scenario: Off by default
- **WHEN** a desk never turned `portal_signup` on
- **THEN** its request pages offer no portal account, and `POST /api/v1/portal/signup` with one of its page secrets answers 404

#### Scenario: Invalid page secret
- **WHEN** `POST /api/v1/portal/signup` is called with a revoked or unknown page secret
- **THEN** the answer is 404 `not_found` and nothing is sent

### Requirement: Portal switch and prerequisites
The owner switch `portal.enabled` SHALL be off by default and SHALL turn on only while `desks.enabled` is on and the public base URL is configured; otherwise Settings SHALL say why and REST SHALL answer 409 `portal_unavailable`. While it is off, every portal route SHALL answer 404 and the client routes in Settings SHALL answer 409 `portal_unavailable`, and clients, grants and links SHALL be kept. No new environment variable SHALL be needed.

#### Scenario: Turned off
- **WHEN** the owner turns `portal.enabled` off while clients are signed in
- **THEN** every portal request answers 404, and after the switch is on again the clients sign in and see their requests

### Requirement: Client administration limits
Invitations SHALL be limited to 200 addresses per hour per inviter and 100 per call. Opening invitation, reset and sign-up links SHALL use the anonymous link window of 10 per minute per client address. Sign-up offers SHALL be limited to 3 per hour per request page. Every message SHALL also count toward the outgoing email limits.

#### Scenario: Invitation flood
- **WHEN** an admin invites a 201st address within an hour
- **THEN** the answer is 429 `rate_limited` and that address gets no invitation
