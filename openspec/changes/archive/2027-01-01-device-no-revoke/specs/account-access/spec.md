## ADDED Requirements

### Requirement: Devices do not sign out others
A token of a signed-in device SHALL be refused with 403 `device_refused`, whatever its scope, on the routes that sign out or revoke the person's other access: deleting an API token, signing out a signed-in app or device, disconnecting a connected app, revoking an app password, forgetting one or every trusted device, and revoking an agent's token or disabling or deleting an agent. Other API tokens SHALL keep these routes as before. A device SHALL still sign itself out.

#### Scenario: A full device tries to revoke a token
- **WHEN** a device signed in with full access deletes one of the person's API tokens
- **THEN** the server answers 403 `device_refused` and the token keeps working

#### Scenario: An ordinary full token still can
- **WHEN** an ordinary full API token deletes another of the person's API tokens
- **THEN** the token is deleted as before

## MODIFIED Requirements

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
