# mfa Specification

## Purpose
Adds a time-based one-time password as a second factor for password sign-in, with recovery codes, trusted devices, an owner policy that can require it, step-up re-authentication for sensitive settings, and owner reset for locked-out members.

## Requirements

### Requirement: Second-factor enrolment
A signed-in user without a second factor SHALL be able to start enrolment through `POST /api/v1/mfa/totp/enroll`, receiving a fresh secret and a provisioning URI valid for ten minutes, and SHALL activate it through `POST /api/v1/mfa/totp/confirm` with a code generated from that secret. The secret SHALL be returned only by the enrol step. Enrolment state is server-side account data, never synced, and requires a network connection.

#### Scenario: Enrol and confirm
- **WHEN** the user starts enrolment, scans the code in an authenticator app and submits a current code
- **THEN** the confirm response is 200, the account is marked as protected, and the response contains the recovery codes

#### Scenario: Anonymous request
- **WHEN** a request without credentials calls either enrolment route
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Wrong or stale confirmation code
- **WHEN** the submitted code does not match the pending secret within one time step of tolerance, or the pending secret is older than ten minutes
- **THEN** the response is a 400 `mfa_code_invalid` error and the account remains unprotected

#### Scenario: Already enrolled
- **WHEN** an account that already has a confirmed second factor starts enrolment
- **THEN** the response is a 409 `mfa_already_enrolled` error

### Requirement: Recovery codes
Confirming enrolment SHALL produce ten single-use recovery codes shown exactly once and stored only as hashes. A recovery code SHALL complete the second step like a code from the app and SHALL be consumed by that use. The user SHALL be able to see how many remain and to regenerate the full set through `POST /api/v1/mfa/recovery-codes/regenerate`, which invalidates all previous codes and requires a fresh re-authentication.

#### Scenario: Use a recovery code
- **WHEN** the user completes the second step with an unused recovery code
- **THEN** a session is started and the remaining count drops by one

#### Scenario: Reuse refused
- **WHEN** the same recovery code is presented again
- **THEN** the response is a 401 `mfa_code_invalid` error

#### Scenario: Regenerate
- **WHEN** a recently re-authenticated user regenerates the codes
- **THEN** ten new codes are returned once and every earlier code stops working

### Requirement: Second step at sign-in
For an account with a confirmed second factor, a correct password SHALL NOT start a session; the sign-in response SHALL instead carry `mfaRequired: true` and a single-use challenge valid for five minutes. `POST /api/v1/auth/mfa` with the challenge and a valid code or recovery code SHALL start the session under the same cookie rules as before. A challenge allows five attempts; the route is rate limited per client address. A passkey sign-in with user verification satisfies the second factor.

#### Scenario: Two-step sign-in
- **WHEN** an enrolled user submits a correct password and then a current code with the challenge
- **THEN** the first response has no session cookie and `mfaRequired: true`, and the second response sets the session cookie and returns the profile

#### Scenario: Wrong code and exhausted challenge
- **WHEN** five wrong codes are submitted for one challenge
- **THEN** each is refused with a 401 `mfa_code_invalid` error and the sixth attempt is refused with a 401 `mfa_challenge_invalid` error, requiring the password step again

#### Scenario: Replayed code
- **WHEN** a code that already completed a sign-in is presented again within its validity window
- **THEN** the response is a 401 `mfa_code_invalid` error

#### Scenario: Passkey sign-in
- **WHEN** an enrolled user signs in with a passkey that reports user verification
- **THEN** the session starts without a code prompt

### Requirement: Trusted devices
When completing the second step, the user MAY ask to remember the device for 30 days; the server SHALL then set a separate HttpOnly cookie whose presence skips the second step for that account on that browser. Trusted devices SHALL be listed and revocable in Settings, and SHALL all be revoked when the second factor is disabled or reset, when the password is replaced through a reset link, and when the user signs out everywhere. The trust applies only to that browser profile; nothing is synced to other devices.

#### Scenario: Remembered browser
- **WHEN** a user who chose to remember the device signs in again from the same browser within 30 days
- **THEN** the password step starts the session directly

#### Scenario: Forget all devices
- **WHEN** the user revokes all trusted devices in Settings and signs in again from a previously remembered browser
- **THEN** the second step is required

#### Scenario: Password reset forgets devices
- **WHEN** the password of an enrolled account is replaced through a reset link (self-service or issued by an administrator) and the account signs in again from a previously remembered browser
- **THEN** the second step is required

### Requirement: Owner policy
The owner SHALL set through `GET`/`PUT /api/v1/settings/mfa` whether the second factor is optional, required for the owner, or required for every account. When required and not yet enrolled, a sign-in SHALL succeed but the session SHALL be restricted to the profile, enrolment, re-authentication and sign-out routes until enrolment is confirmed. The policy is server state, not synced; clients learn it from the profile response.

#### Scenario: Owner requires it for everyone
- **WHEN** the policy is set to "everyone" and an unenrolled member signs in and requests their tasks
- **THEN** the sign-in succeeds, the tasks request is refused with a 403 `mfa_enrolment_required` error, and the enrolment routes work

#### Scenario: Member cannot change policy
- **WHEN** a member or an anonymous request writes the policy
- **THEN** the response is a 403 `forbidden` error for the member and a 401 `unauthorized` error for the anonymous request

#### Scenario: Offline app under a new policy
- **WHEN** a device that signed in before the policy changed is opened offline
- **THEN** it opens to the locally stored tasks, and the restriction applies on the next successful request

### Requirement: Step-up for sensitive settings
Creating an API token, changing the password, disabling the second factor, regenerating recovery codes, and changing single sign-on, invitation or second-factor settings SHALL require, for cookie sessions, a re-authentication within the last ten minutes via `POST /api/v1/auth/reauth` with the password or a current code. Requests authenticated by a bearer token are never challenged and are unaffected by any second-factor setting; on these routes only an `admin` token SHALL be accepted, and other scopes SHALL get a 403 `insufficient_scope` error.

#### Scenario: Stale session creates a token
- **WHEN** a session whose last authentication is older than ten minutes creates an API token
- **THEN** the response is a 403 `reauth_required` error and no token is created

#### Scenario: After re-authentication
- **WHEN** the user re-authenticates and repeats the request within ten minutes
- **THEN** the request succeeds

#### Scenario: Script with a bearer token
- **WHEN** a script creates an API token with a valid `admin` bearer token on an account with a second factor
- **THEN** the request succeeds without any challenge, and the same request with a `full` token is a 403 `insufficient_scope` error

#### Scenario: Re-authentication abuse
- **WHEN** a client address exceeds 10 re-authentication attempts within one minute
- **THEN** further attempts in that window are refused with a 429 `rate_limited` error

### Requirement: Disabling and owner reset
A user SHALL be able to disable their second factor through `DELETE /api/v1/mfa/totp` after a fresh re-authentication unless the owner policy requires it for that account. The owner SHALL be able to reset a member's second factor through `POST /api/v1/members/{id}/mfa/reset`, which removes the secret, recovery codes and trusted devices and, under a requiring policy, restricts the member's sessions until re-enrolment.

#### Scenario: Disable allowed
- **WHEN** the policy is optional and a re-authenticated user disables the second factor
- **THEN** the response is 204, the next sign-in needs only the password, and all trusted devices are forgotten

#### Scenario: Disable refused by policy
- **WHEN** the policy requires the factor for the account and the user tries to disable it
- **THEN** the response is a 403 `mfa_required_by_policy` error

#### Scenario: Owner resets a locked-out member
- **WHEN** the owner resets a member who lost their authenticator and recovery codes
- **THEN** the member can sign in with their password alone (and must re-enrol if the policy requires it), and a member calling the route gets a 403 `forbidden` error

### Requirement: Security settings for the second factor
Settings SHALL show the second-factor status, an enrolment wizard that renders the QR code locally from the provisioning URI with a manual-entry key, the recovery codes once with copy and download actions, the remaining count, trusted devices with revoke, and, for the owner, the policy. A `reauth_required` answer anywhere SHALL open a re-authentication dialog and retry. All controls SHALL be keyboard reachable and read-only offline.

#### Scenario: Enrolment wizard
- **WHEN** the user starts enrolment in Settings
- **THEN** a QR code and the manual key are displayed, a code field confirms, and the recovery codes appear once with copy and download

#### Scenario: Offline settings
- **WHEN** Settings is opened without a network connection
- **THEN** the second-factor status is shown from the cached profile and every control is disabled with an explanation

### Requirement: Adding a way to sign in needs a recent sign-in
For a cookie session, starting or finishing passkey registration, starting or confirming authenticator-app enrolment, and linking a new single sign-on identity from Settings SHALL require a sign-in or re-authentication within the last ten minutes; an older session SHALL get a 403 `reauth_required` error (a browser returning from the provider is sent back to Settings with that indication) and nothing SHALL be stored. Requests authenticated by a bearer token SHALL need the `admin` scope on these routes. Adding a credential SHALL NOT itself count as re-authentication: confirming an authenticator app marks the second factor as satisfied for the session but does not renew its re-authentication time, and linking a new identity does not either. Completing the provider flow with an identity already linked to the account SHALL still re-authenticate the session. A fresh sign-in counts as recent, so enrolment right after signing in (including enrolment the owner's policy requires) needs no extra step. These are server-side account changes that require a network connection; nothing is queued offline.

#### Scenario: Older session adds a passkey
- **WHEN** a session that signed in more than ten minutes ago requests passkey registration options
- **THEN** the response is a 403 `reauth_required` error, and after the user re-authenticates with the password or a code the web app repeats the request and the ceremony continues

#### Scenario: Older session enrols an authenticator app
- **WHEN** a session that signed in more than ten minutes ago starts or confirms authenticator-app enrolment
- **THEN** the response is a 403 `reauth_required` error and no secret is stored or activated

#### Scenario: Enrolment does not renew the sign-in
- **WHEN** a user who signed in nine minutes ago confirms an authenticator app and two minutes later creates an API token
- **THEN** the token request is answered with a 403 `reauth_required` error

#### Scenario: Older session links a new provider identity
- **WHEN** a session that signed in more than ten minutes ago completes the provider flow with an identity not yet linked to any account
- **THEN** nothing is linked, the browser returns to Settings with `error=reauth_required`, the session is still not fresh, and the web app asks for the password or a code and then starts the link again

#### Scenario: Provider re-authentication with a linked identity
- **WHEN** a session that signed in more than ten minutes ago completes the provider flow with an identity already linked to its account
- **THEN** the session counts as re-authenticated and the browser returns to Settings with `reauthenticated=1`

#### Scenario: Token scope
- **WHEN** a `full` API token calls any of these routes
- **THEN** the response is a 403 `insufficient_scope` error; an `admin` token is accepted without a re-authentication step

#### Scenario: Anonymous request
- **WHEN** a request without credentials calls a passkey registration or enrolment route
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Provider re-authentication resumes the action
When a re-authentication requested by an action a Settings page marks as resumable (creating an API token) is completed through the single sign-on provider, the browser SHALL return to that Settings page with `reauthenticated=1`, and the action SHALL run again with the choices the person made, without starting over. The page SHALL be passed as `return` to `GET /api/v1/auth/oidc/start` only while such an action runs and the current tab can remember it; every other re-authentication SHALL return to the Security page, which confirms it. The server SHALL honour `return` only in the browser link flow (a session, no app parameters) and only when it is a path of the app's Settings (`/settings/<section>` or `/settings/<section>/<page>`); any other value SHALL be ignored, and linking a new identity or any error SHALL still return to the Security page. The resumed request SHALL be checked by the same ten-minute freshness rule as any other; the client SHALL remember only the action and non-secret choices, for the current tab, at most ten minutes and once. Re-authentication is server-side and needs a network connection; nothing is queued offline.

#### Scenario: Token created after the provider
- **WHEN** a session that signed in more than ten minutes ago creates an API token, chooses **Confirm with …** in the dialog, and completes the provider flow with an identity already linked to its account
- **THEN** the browser returns to Settings → Integrations → API tokens with `reauthenticated=1`, and the token is created with the name and access chosen before, its secret shown once

#### Scenario: Return target outside Settings
- **WHEN** `return` is another origin, a protocol-relative or backslash path, a path with a query or dot segments, or a path outside `/settings/`
- **THEN** it is ignored and the re-authenticated browser returns to `/settings/account/security?reauthenticated=1`

#### Scenario: Return target does not replace freshness
- **WHEN** a stale session starts the provider flow with a valid `return` for an identity not linked to its account, or repeats the action after the ten-minute window
- **THEN** nothing is linked, the browser returns to `/settings/account/security?error=reauth_required`, and the token request is answered with a 403 `reauth_required` error

#### Scenario: Anonymous request or app flow
- **WHEN** a request without a session, or the app's flow with `app_challenge` and `app_state`, calls the start route with `return`
- **THEN** the flow is an ordinary sign-in or app flow and `return` is ignored

#### Scenario: Nothing to resume
- **WHEN** the dialog was opened by an action that is not resumable (a server download, a restore), or the tab cannot store the action
- **THEN** the provider link carries no `return` and the browser returns to `/settings/account/security?reauthenticated=1`, which says the identity was confirmed

#### Scenario: Coming back without a re-authentication
- **WHEN** a resumable Settings page opens without `reauthenticated=1`, is not the page that remembered the action, has a different action, or opens more than ten minutes later
- **THEN** no action runs, and the remembered action and any `reauthenticated` parameter are cleared; a remembered action no page takes expires after ten minutes
