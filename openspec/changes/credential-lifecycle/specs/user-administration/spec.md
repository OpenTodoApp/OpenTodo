# Spec Delta

## MODIFIED Requirements

### Requirement: Self-service password change
Every signed-in user SHALL be able to change their own password through `POST /api/v1/me/password` with `currentPassword` and `newPassword`, under the password policy. In one transaction the change SHALL delete every other session, end the signed-in apps, revoke the account's connected AI apps (OAuth grants) with their access tokens, and forget its remembered browsers. The current session SHALL stay valid; personal API tokens and app passwords SHALL be kept. It is never queued offline.

#### Scenario: Password changed
- **WHEN** a member submits the correct current password and a valid new one
- **THEN** the response is 204, the current session keeps working, the member's other sessions get 401, and only the new password signs in

#### Scenario: Connected AI apps end
- **WHEN** a member with a connected AI app changes the password
- **THEN** the app's access token gets 401 on its next request, its refresh token gets `invalid_grant`, it is no longer listed under connected apps, and the member's personal API token keeps working

#### Scenario: Remembered browsers forgotten
- **WHEN** a member with a second factor and a remembered browser changes the password, then signs in from that browser
- **THEN** the second step is asked for again

#### Scenario: Wrong current password
- **WHEN** the current password is wrong
- **THEN** the response is a 403 `invalid_credentials` error, the password is unchanged, and no session, grant or remembered browser is touched

#### Scenario: Anonymous password change
- **WHEN** a request without credentials sends `POST /api/v1/me/password`
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Weak new password
- **WHEN** the new password has fewer than 10 characters
- **THEN** the response is a 400 `invalid_input` error naming the minimum length

### Requirement: Using a reset link
`GET /api/v1/password-resets/{token}` and `POST /api/v1/password-resets/{token}` SHALL require no authentication. GET returns the email and the expiry. POST with `{"password"}` sets a new password under the policy, marks the link used, and in one transaction deletes every session and remembered browser and revokes the connected AI apps with their access tokens. It does not sign in. API tokens are kept. An unknown, used, expired or revoked token SHALL give the same 404 `reset_invalid` error.

#### Scenario: Reset succeeds
- **WHEN** someone posts a valid new password to a pending reset link
- **THEN** the response is 204, the old password no longer signs in, the new one does, all previous sessions get 401, remembered browsers are asked for the second factor again, connected AI apps get 401 and `invalid_grant`, and the link is now refused

#### Scenario: Link is used, expired or unknown
- **WHEN** a used, expired, revoked or unknown token is fetched or posted
- **THEN** the response is a 404 `reset_invalid` error with the same shape in every case

#### Scenario: Weak new password
- **WHEN** the posted password has fewer than 10 characters
- **THEN** the response is a 400 `invalid_input` error and the link stays pending

#### Scenario: No authentication needed but rate limited
- **WHEN** an anonymous client exceeds 10 fetch or post attempts on reset links within one minute
- **THEN** further attempts in that window are refused with a 429 `rate_limited` error

### Requirement: Deactivation
`POST /api/v1/users/{id}/deactivate` SHALL mark the account deactivated and record the acting owner or admin as who deactivated it. In one transaction it SHALL delete all of its sessions and API tokens and revoke its pending invitations and unused reset links. Its open realtime streams SHALL be closed within five seconds. Its data SHALL be kept unchanged on the server. Other users' devices are unaffected, and the deactivated account's devices keep their local copy but can no longer sync.

#### Scenario: Deactivation revokes all access
- **WHEN** the owner deactivates a member who has two signed-in browsers, one API token and an open `/api/v1/sync/events` stream
- **THEN** both session cookies and the token now get 401 `unauthorized`, the stream is closed by the server, and the member's ops and fields remain on the server

#### Scenario: Deactivated device keeps working offline
- **WHEN** a deactivated member's device that was offline makes changes and later reconnects
- **THEN** its local data stays readable and editable on the device, its sync attempt is refused with 401 `unauthorized`, and no op from it is accepted

#### Scenario: Pending invitations of a deactivated admin
- **WHEN** an admin with a pending invitation is deactivated
- **THEN** the invitation's status becomes `revoked` and its link is refused with `invitation_invalid`

#### Scenario: Deactivating an already deactivated account
- **WHEN** the target is already deactivated
- **THEN** the response is a 409 `account_deactivated` error and nothing changes

#### Scenario: Anonymous deactivation
- **WHEN** a request without credentials sends the deactivate request
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Who deactivated is recorded
- **WHEN** an admin deactivates an agent account through this route
- **THEN** the account is recorded as deactivated by that admin, and the `user.deactivated` audit event names the admin as actor

### Requirement: Reactivation
`POST /api/v1/users/{id}/reactivate` SHALL clear the deactivation of an account, and the record of who deactivated it, so it can sign in again with its existing password, keeping its role and data. Revoked sessions, tokens, invitations and reset links SHALL NOT be restored. When the account next signs in, its devices sync normally, and ops they made while it was deactivated converge under the usual last-writer-wins rule.

#### Scenario: Reactivated account signs in again
- **WHEN** the owner reactivates a deactivated member and the member signs in with their password
- **THEN** the sign-in succeeds, the old API token still gets 401, and pending local changes from the member's device are accepted and converge

#### Scenario: Reactivating an active account
- **WHEN** the target is already active
- **THEN** the response is a 409 `account_active` error and nothing changes

#### Scenario: Anonymous reactivation
- **WHEN** a request without credentials sends the reactivate request
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Admin reactivates an agent account
- **WHEN** an admin reactivates an agent account that another admin deactivated
- **THEN** the response is 200, the agent account is active, and its owning member can mint new tokens for it

## ADDED Requirements

### Requirement: An administrator's deactivation of an agent account holds
An agent account deactivated by the owner or an admin, directly or with its owning member, SHALL be reactivated only by the owner or an admin; the owning member's reactivate on the agent routes SHALL answer 403 `forbidden` and change nothing, unless that member is the owner or an admin. An agent the member disabled themselves stays theirs to enable. A deactivation with no recorded actor SHALL count as an administrator's. This is server state, so offline behaviour is unaffected.

#### Scenario: Member cannot lift an admin's deactivation
- **WHEN** an admin deactivates the agent account "Chore manager" through user administration and its owning member, a `member`, reactivates it from the agent routes
- **THEN** the response is 403 `forbidden`, the agent stays deactivated and its tokens keep getting 401

#### Scenario: Member's own disable
- **WHEN** a member disables their own agent account and later reactivates it
- **THEN** both succeed as before

#### Scenario: Cascade from the human
- **WHEN** an admin deactivates a member who owns an agent account, later reactivates the member, and the member then reactivates the agent
- **THEN** the member's reactivation of the agent is refused with 403 `forbidden`, and an admin's reactivation succeeds

#### Scenario: The agent list says why
- **WHEN** the owning member opens the agent accounts list with an agent an administrator deactivated
- **THEN** the row says "Deactivated by an administrator" and offers no Reactivate action

#### Scenario: Anonymous request
- **WHEN** a request without credentials asks to reactivate an agent account on the agent routes
- **THEN** the response is 401 `unauthorized`
