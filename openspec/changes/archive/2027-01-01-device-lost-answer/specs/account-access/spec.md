## MODIFIED Requirements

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
