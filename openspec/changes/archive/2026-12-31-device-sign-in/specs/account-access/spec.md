## ADDED Requirements

### Requirement: Device sign-in
The server SHALL let a device without a browser or a keyboard be signed in by a person on another device. `POST /api/v1/device/sign-in` SHALL accept the device's name, a scope, `read` or `full` (`read` when none is given), and optionally the workspaces it asks for, 1 to 50 workspace ids (every workspace of the person when none are given), and SHALL answer with a secret device code, a user code of 8 letters, the address of the sign-in page with and without the user code, a lifetime of 10 minutes and a polling interval of 5 seconds. The address SHALL use the configured base URL, and the address the device called when none is configured. A new sign-in SHALL never remove a pending one.

`POST /api/v1/device/token` SHALL answer the device's polls. Once a person has approved, it SHALL return, once, an access token of the approved scope that is valid for one hour, and a refresh token, together with the `scope` and the `workspaces` that were granted (`null` for every workspace), so a narrowed approval is visible to the device. Exactly one poll SHALL collect an approval: when several arrive at the same time, one SHALL be answered with the tokens and every other with 400 `invalid_grant` and no token. The same route SHALL exchange a refresh token for a new pair, rotating the refresh token on every use and revoking the grant when a used one is presented again. A refresh token SHALL stop working 180 days after its last use, so a device that keeps refreshing stays signed in until it is signed out. A device's access token SHALL be accepted and refused exactly like an API token of its scope and workspaces, and SHALL NOT appear among the API tokens of `GET /api/v1/tokens`. An entry the device adds to the person's list of apps (`your-apps`) SHALL belong to the device, not to the access token it was added with: every later access token of the device SHALL change and remove that entry, and ending the device SHALL drop it, as revoking a token does. Where another requirement speaks of signed-in apps, a signed-in device is one; where one says that API tokens are kept, a device's access tokens are not meant.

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
| 400 `slow_down` | the device polled before its interval was over; the interval grows by 5 seconds, up to 60 |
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
- **WHEN** the device code is presented again after the tokens were returned
- **THEN** the response is 400 `invalid_grant` and no further token is issued

#### Scenario: Two polls at the same time
- **WHEN** Ari has approved a device and, once its interval is over, two polls with its device code arrive at the same time
- **THEN** exactly one is answered with an access token and a refresh token, and the other with 400 `invalid_grant` and no token
- **AND** there is one grant, and the device is listed once

#### Scenario: Reused refresh token
- **WHEN** a refresh token that was already exchanged is presented again
- **THEN** the response is 400 `invalid_grant` and every token of that grant stops working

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

## MODIFIED Requirements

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
