## ADDED Requirements

### Requirement: Device sign-in
The server SHALL let a device without a browser or a keyboard be signed in by a person on another device. `POST /api/v1/device/sign-in` SHALL accept the device's name and a scope, `read` or `full` (`read` when none is given), and SHALL answer with a secret device code, a user code of 8 characters, the address of the sign-in page with and without the user code, a lifetime of 10 minutes and a polling interval of 5 seconds. The address SHALL use the configured base URL, and the address the device called when none is configured.

`POST /api/v1/device/token` SHALL answer the device's polls. Once a person has approved, it SHALL return, once, an access token of the approved scope that is valid for one hour, and a refresh token. The same route SHALL exchange a refresh token for a new pair, rotating the refresh token on every use and revoking the grant when a used one is presented again. A device's access token SHALL be accepted and refused exactly like an API token of its scope and workspaces, and SHALL NOT appear among the API tokens of `GET /api/v1/tokens`.

The three routes a device calls (`sign-in`, `token` and `sign-out`) SHALL need no session and no API token: what the device holds, its device code or its refresh token, is the credential.

The device code SHALL be stored only as a hash. Starting, polling and refreshing SHALL be rate limited per address, and the number of pending sign-ins SHALL be bounded. Device sign-in SHALL be refused on a demo instance and SHALL NOT depend on the owner's MCP switch. `GET /healthz` SHALL say that the server has it.

Device sign-in needs the server and touches no synced data: offline, a device cannot be signed in, and nothing has to converge between devices.

Errors of `POST /api/v1/device/token`:

| Error | When |
|---|---|
| 400 `authorization_pending` | nobody has answered yet |
| 400 `slow_down` | the device polled before its interval was over; the interval grows by 5 seconds |
| 400 `access_denied` | the person cancelled |
| 400 `expired_token` | the sign-in was not approved in time |
| 400 `invalid_grant` | the device code is unknown or used, or the refresh token is unknown, expired, revoked or reused |
| 400 `invalid_request` | a required field is missing or malformed |
| 403 `demo_restricted` | the server is a demo instance |
| 429 `rate_limited` | too many requests from this address |

#### Scenario: Signed in by scanning
- **WHEN** a display starts a sign-in as "Kitchen" with the scope `full`, and Ari scans its QR code with a phone that is signed in to OpenTodo and approves
- **THEN** the display's next poll returns an access token with the scope `full` and a refresh token
- **AND** the display can complete a task of Ari's

#### Scenario: Not signed in on the phone
- **WHEN** Ari scans the code in a browser without a session and signs in with single sign-on
- **THEN** the browser returns to the confirmation for the same code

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

#### Scenario: Tokens are handed out once
- **WHEN** the device code is presented again after the tokens were returned
- **THEN** the response is 400 `invalid_grant` and no further token is issued

#### Scenario: Reused refresh token
- **WHEN** a refresh token that was already exchanged is presented again
- **THEN** the response is 400 `invalid_grant` and every token of that grant stops working

#### Scenario: A scope that is not offered
- **WHEN** a device starts a sign-in with the scope `admin`
- **THEN** the response is 400 `invalid_request` and no sign-in is pending

#### Scenario: Administration route with a device token
- **WHEN** a device with the scope `full` calls a route that requires an `admin` token or a recent session
- **THEN** the response is the same refusal a `full` API token receives

#### Scenario: Demo instance
- **WHEN** a device starts a sign-in on a demo instance
- **THEN** the response is 403 `demo_restricted`

#### Scenario: End-to-end encrypted account
- **WHEN** a device is signed in to an end-to-end encrypted account
- **THEN** it reads the same encrypted content as an API token of that scope, and the key is not passed to it

### Requirement: Approving a device
`GET /device` SHALL require a session, running sign-in first when there is none, and SHALL ask for the user code when the address does not carry one. Before anything is granted, the person SHALL see the name the device gave itself, the access it asks for and the user code to compare with the device, and SHALL be told to continue only for a device they are signing in themselves. Opening the address SHALL NOT approve anything.

Looking up and answering a user code SHALL accept only a browser session, never a token. Case, spaces and hyphens in a user code SHALL NOT matter. Wrong user codes SHALL be rate limited per account and per address. The person SHALL be able to limit the device to some of their own workspaces, and SHALL NOT be able to give it more access than it asked for. An approval, the end of a device's grant and a reused refresh token SHALL be recorded in the audit log without any code or token.

#### Scenario: The link alone grants nothing
- **WHEN** a signed-in person opens the address with a valid user code and closes the page without answering
- **THEN** the device keeps receiving `authorization_pending`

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
- **WHEN** a request without a session looks up or answers a user code
- **THEN** the response is 401 `unauthorized`

#### Scenario: Answering with a token
- **WHEN** a request with an API token of any scope tries to approve a device
- **THEN** the response is 403, `insufficient_scope` for a `read` or `agent` token and `session_required` for any other, and the device stays pending

#### Scenario: Limited to a workspace
- **WHEN** Ari approves a device for the workspace Home only
- **THEN** every access token of that device reaches Home and no other workspace, also after a refresh

#### Scenario: Someone else's workspace
- **WHEN** the answer names a workspace that is not the person's own
- **THEN** the response is 400 `invalid_input` and the device stays pending

## MODIFIED Requirements

### Requirement: App sessions alongside other sessions
App grants SHALL be listed with the user's sessions, showing "OpenTodo app", the device name sent at sign-in and the time of last use. Devices signed in through device sign-in SHALL be listed with them under the name they gave themselves, with their access and the time of last use, and SHALL NOT be shown as the OpenTodo app. Revoking one, a sign-out from the app (`POST /api/v1/app/sign-out`) or from the device (`POST /api/v1/device/sign-out` with its refresh token), signing out everywhere, a password change or reset or deactivation SHALL end the grant, and its tokens SHALL be refused from the next request.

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

#### Scenario: Sign-out with an unknown token
- **WHEN** an unknown refresh token is posted to `POST /api/v1/device/sign-out`
- **THEN** the response is 400 `invalid_grant` and no grant is ended
