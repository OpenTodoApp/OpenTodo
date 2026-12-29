# oidc-login Specification

## Purpose
Lets the owner connect one OpenID Connect provider so members sign in with an identity they already have, defines how provider identities map to accounts and when new accounts may be created, and offers an SSO-only posture without locking the owner out.

## Requirements

### Requirement: Provider configuration
The owner SHALL configure at most one provider through `GET`/`PUT /api/v1/settings/oidc` (issuer, client id, client secret, display name, and the provisioning, SSO-only, provider-logout, profile-picture (`syncPictures`) and missing-email-confirmation (`trustMissingEmailVerified`, off by default) switches) and check it with `POST /api/v1/settings/oidc/test`. The secret SHALL never be returned. Every field SHALL have an optional `OPENTODO_OIDC_*` variable (`ISSUER`, `CLIENT_ID`, `CLIENT_SECRET` or `CLIENT_SECRET_FILE`, `DISPLAY_NAME`, `SCOPES`, `ALLOW_PROVISION`, `SSO_ONLY`, `PROVIDER_LOGOUT`, `SYNC_PICTURES`, `TRUST_MISSING_EMAIL_VERIFIED`) that overrides the stored value and locks the field while it is set; the override SHALL NOT be stored, so the stored value applies again without the variable. An invalid value, both client secret variables together, or an unreadable or empty secret file SHALL stop startup with a message naming the variable and never the secret. Configuration is server state, not synced, unavailable offline.

#### Scenario: Owner configures and tests
- **WHEN** the owner saves an issuer whose discovery document is reachable and runs the test
- **THEN** the save returns 200 with the secret masked and the test returns 200 with the provider's authorization and token endpoint hosts

#### Scenario: Member or anonymous access
- **WHEN** a member or an anonymous request reads or writes the provider settings
- **THEN** the response is a 403 `forbidden` error for the member and a 401 `unauthorized` error for the anonymous request

#### Scenario: Invalid issuer
- **WHEN** the issuer is not an https URL, or discovery fails or returns an issuer that differs from the configured one
- **THEN** the save or test returns a 400 `invalid_input` error naming the problem and the previous configuration stays in force

#### Scenario: Environment variables lock the form
- **WHEN** `OPENTODO_OIDC_ISSUER` is set and the owner reads the settings
- **THEN** the response marks the issuer as managed by the environment and a `PUT` changing it is refused with `invalid_input`

#### Scenario: Profile picture switch
- **WHEN** the owner saves `syncPictures: true`
- **THEN** the response carries `syncPictures: true`, the change is recorded as `settings.changed` (`oidc.sync_pictures`), and the next provider sign-in syncs the picture

#### Scenario: Missing email confirmation switch
- **WHEN** the owner saves `trustMissingEmailVerified: true`
- **THEN** the response carries it, the change is recorded as `settings.changed` (`oidc.trust_missing_email_verified`), the panel shows a warning while it is on, and the server logs a warning at every start while it stays on

#### Scenario: A switch set in the environment
- **WHEN** the owner had saved `allowProvision: true` and the server starts with `OPENTODO_OIDC_ALLOW_PROVISION=false`
- **THEN** the settings answer `false` managed by the environment, a `PUT` with `true` is refused with `invalid_input`, and after a start without the variable the saved `true` applies again

#### Scenario: Missing email confirmation from the environment
- **WHEN** the server starts with a provider configured and `OPENTODO_OIDC_TRUST_MISSING_EMAIL_VERIFIED=true`
- **THEN** the panel shows the same warning as for the switch and the server logs it at start

#### Scenario: Client secret from a file
- **WHEN** `OPENTODO_OIDC_CLIENT_SECRET_FILE` names a file holding the secret
- **THEN** its trimmed content is the client secret and the field is locked

### Requirement: Sign-in through the provider
When a provider is configured, `GET /api/v1/auth/oidc/start` SHALL redirect to the provider using the authorization-code flow with PKCE, a single-use `state` and a `nonce`, and `GET /api/v1/auth/oidc/callback` SHALL exchange the code, verify the identity token (signature, issuer, audience, expiry, nonce) and start a session under the same cookie rules as password sign-in. Both routes SHALL be rate limited per client address.

#### Scenario: Successful sign-in
- **WHEN** a user completes the provider's login and returns to the callback with a valid code and matching state
- **THEN** the session cookie is set and the browser is redirected to the app

#### Scenario: State mismatch or replay
- **WHEN** the callback carries a `state` that was not issued, has expired after ten minutes, or was already used
- **THEN** the response is a 400 `oidc_state_invalid` error (a browser navigation is instead returned to the sign-in screen with that indication) and no session is created

#### Scenario: Provider refuses or token invalid
- **WHEN** the provider returns an error, or the identity token fails any verification step
- **THEN** the browser is redirected to the sign-in screen with an `oidc_failed` indication, no session is created and nothing about the failure reason leaks beyond a generic message

#### Scenario: Provider not configured
- **WHEN** a client calls either route while no provider is configured
- **THEN** the response is a 404 `oidc_disabled` error

### Requirement: Identity to account mapping
An identity token SHALL be matched to an account by issuer and subject first. When no link exists and the token carries an email marked as verified that matches an existing account case-insensitively, the identity SHALL be linked to that account, unless that account is the owner or an admin, has a confirmed second factor or a passkey, or its address was never confirmed: then the sign-in SHALL be refused with an `oidc_link_required` indication and nothing written, and the account links only from Settings while signed in. An account's address SHALL count as confirmed after a sign-up completed through an emailed link, an email change confirmed through an emailed link, or a link to a provider identity whose verified email equals the account's; an email change applied without confirmation SHALL clear it. When this rule is introduced, accounts that already have a provider identity with the same address SHALL count as confirmed. An identity linked by email during a sign-in SHALL never count as passing the account's own second factor. An email that is absent or not verified SHALL never link to an existing account. When the owner switched on `trustMissingEmailVerified` and a token carries an email but no `email_verified` claim at all, that email SHALL count as verified only for creating a new account under the provisioning rules: it SHALL never link to an existing account (a matching account is refused with `oidc_link_required` and links only from Settings), and it SHALL never confirm the new account's address. Until that address is confirmed through an emailed link, adding it to a project or workspace SHALL treat it as an unknown address: a placeholder invitation that the account never sees, and no notification to it; an invite link bound to that address SHALL refuse the account as a different address; and the server SHALL send no email to that account or to its address (digest, routines, password resets, invitations, notices) except the mail that confirms an address, recording each refusal as `email.failed` with `address_unconfirmed`. Accounts created any other way SHALL be found by email as before. An explicit `email_verified: false` SHALL be refused whatever the switch says. Links and the confirmation are server-side account data and are not synced.

#### Scenario: Returning identity
- **WHEN** the same issuer and subject sign in a second time, even after the email changed at the provider
- **THEN** the same account is signed in

#### Scenario: Verified email matches an existing account
- **WHEN** a first-time identity presents a verified email that belongs to an existing member password account without a second factor or passkey, whose address was confirmed through an emailed link
- **THEN** the identity is linked to that account and the user is signed in

#### Scenario: Address typed by someone else
- **WHEN** a member changes their address, without confirmation, to the address of a person who has no account yet, and that person later signs in through the provider for the first time
- **THEN** the sign-in is refused with `oidc_link_required`, no identity is linked to the member's account and no session starts

#### Scenario: Unverified email
- **WHEN** a first-time identity presents an email without a verified marker and no link exists
- **THEN** sign-in is refused with an `oidc_email_unverified` indication and no link or account is created

#### Scenario: Guarded account by email
- **WHEN** a first-time identity presents the verified email of the owner, an admin, or an account with a confirmed second factor or a passkey
- **THEN** the browser is returned to the sign-in screen with `oidc_link_required`, no identity is linked, no session starts and `login.failed` is recorded with that reason

#### Scenario: Guarded account links from Settings
- **WHEN** that account signs in locally, links the provider from Settings and later signs in through the provider
- **THEN** the linked identity signs in to the account

#### Scenario: Provider without email_verified, switch on
- **WHEN** the switch and "allow new accounts via SSO" are on, and a first-time identity presents an email with no `email_verified` claim that belongs to no account
- **THEN** a `member` account linked to that issuer and subject is created and signed in, and its address does not count as confirmed

#### Scenario: Adding an unconfirmed SSO address to a project
- **WHEN** an account was created through the switch and someone adds its address to a project
- **THEN** the answer is the same as for an unknown address, the account sees no invitation and gets no notification, and once its address is confirmed a new addition reaches it as usual

#### Scenario: No mail to an unconfirmed SSO address
- **WHEN** an account created through the switch has the daily digest on, or someone asks for a password reset for its address
- **THEN** no email is sent to that address and the refusal is in the audit log, until the address is confirmed

#### Scenario: Provider without email_verified, address taken
- **WHEN** the switch is on and a first-time identity with no `email_verified` claim presents the email of an existing member account
- **THEN** the sign-in is refused with `oidc_link_required`, no identity is linked and no session starts

#### Scenario: Explicitly unverified email, switch on
- **WHEN** the switch is on and a first-time identity presents an email with `email_verified: false`
- **THEN** sign-in is refused with `oidc_email_unverified` and nothing is created

#### Scenario: Switch off
- **WHEN** the switch is off and a first-time identity presents an email with no `email_verified` claim
- **THEN** sign-in is refused with `oidc_email_unverified`, as before

### Requirement: Just-in-time provisioning under the sign-up policy
When no account matches, the server SHALL create a `member` account from the token's verified email and name only if open sign-up is enabled or the owner switched on "allow new accounts via SSO". Otherwise the sign-in SHALL be refused exactly as a closed registration is.

#### Scenario: Provisioning allowed
- **WHEN** "allow new accounts via SSO" is on and an unknown identity with a verified email signs in
- **THEN** a `member` account linked to that identity is created and signed in

#### Scenario: Provisioning closed
- **WHEN** both open sign-up and the SSO toggle are off and an unknown identity signs in
- **THEN** the browser is returned to the sign-in screen with a `signup_closed` indication and no account is created

### Requirement: Linking and unlinking from Settings
A signed-in user SHALL be able to list linked identities through `GET /api/v1/me/identities`, start a link from Settings (the start route with a session present links instead of signing in), and unlink through `DELETE /api/v1/me/identities/{id}`. Unlinking SHALL be refused when it would leave the account unable to sign in under the current mode. Identities are server state; the Settings panel is read-only offline.

#### Scenario: Link an existing account
- **WHEN** a signed-in password user starts the flow from Settings and completes it
- **THEN** the identity appears in their linked accounts and the session stays the same

#### Scenario: Identity already linked elsewhere
- **WHEN** the identity returned by the provider is already linked to a different account
- **THEN** the link is refused with a 409 `identity_taken` error (a browser navigation is instead returned to Settings with that indication)

#### Scenario: Unlink the last way in
- **WHEN** SSO-only mode is on and a member tries to unlink their only identity, or an anonymous request calls the route
- **THEN** the response is a 409 `last_credential` error for the member and a 401 `unauthorized` error for the anonymous request

### Requirement: SSO-only mode
When the owner enables SSO-only mode, password and passkey sign-in SHALL be refused for every account except the owner, and the sign-in screen SHALL show only the provider action for non-owners. API tokens SHALL continue to authenticate regardless of the mode. The owner's local credentials remain usable as break-glass access.

#### Scenario: Member password refused
- **WHEN** SSO-only mode is on and a member submits a correct email and password
- **THEN** the response is a 403 `sso_required` error and no session is created

#### Scenario: Owner break-glass
- **WHEN** SSO-only mode is on and the owner signs in with a password
- **THEN** the sign-in succeeds

#### Scenario: Scripts keep working
- **WHEN** SSO-only mode is on and a script presents a valid bearer token
- **THEN** the request is authenticated as before

### Requirement: Logout behaviour
Signing out SHALL always delete the local session. When the owner has enabled "sign out of provider" and the provider publishes an end-session endpoint, the client SHALL additionally be redirected there after local sign-out; otherwise no provider request is made.

#### Scenario: Local sign-out by default
- **WHEN** a user who signed in through the provider signs out with the switch off
- **THEN** the local session is deleted and no request goes to the provider

#### Scenario: Provider sign-out enabled
- **WHEN** the switch is on and the user signs out
- **THEN** the local session is deleted first and the browser is then redirected to the provider's end-session endpoint with a return to the sign-in screen

### Requirement: Sign-in screen integration
The authentication status response SHALL expose whether a provider is configured, its display name and whether SSO-only mode is on, so the sign-in screen can show a "Sign in with <name>" action, hide the password form for non-owners in SSO-only mode, and surface callback failures. Offline behaviour is unchanged: a device that signed in earlier opens from its cached account without contacting the provider.

#### Scenario: Provider button
- **WHEN** a provider named "Home SSO" is configured and the sign-in screen loads
- **THEN** a "Sign in with Home SSO" action is shown next to the password form

#### Scenario: Offline app start after SSO sign-in
- **WHEN** an installed app whose last sign-in was through the provider is opened offline
- **THEN** it opens to the user's tasks without any provider round-trip

### Requirement: Profile picture from the provider
When the owner's switch `syncPictures` is on and a provider sign-in or link carries a `picture` claim, the server SHALL fetch that address through the outbound policy (http(s) only, no private network target unless the owner allows them, at most 5 seconds and 2 MB, a PNG, JPEG or GIF of at most 4096 pixels a side), crop it to its centre square, scale it to 256×256, re-encode it as JPEG and store it as the account's profile picture, recording that it came from the provider and from which address. The server SHALL NOT replace a picture the person uploaded, SHALL NOT fetch an address it already synced for the account, and SHALL NOT fetch again an address whose picture the person removed. A fetch that fails SHALL leave the picture and the sign-in as they are. With the switch off the claim SHALL be ignored. The switch is off by default.

#### Scenario: Picture synced at sign-in
- **WHEN** the switch is on and an identity whose token names `https://pictures.example.com/me.png` (a 400×300 PNG) signs in
- **THEN** the account's picture is a 256×256 JPEG of the centre square, its `avatarVersion` is bumped, and the picture appears to project co-members after their next sync

#### Scenario: Same address not fetched twice
- **WHEN** the same identity signs in again with the same `picture` address
- **THEN** the server makes no request and the picture is unchanged

#### Scenario: Uploaded picture kept
- **WHEN** the person uploaded a picture in Settings and later signs in through the provider with any `picture` address
- **THEN** the uploaded picture stays and no request is made

#### Scenario: Removed picture not fetched again
- **WHEN** the person removed the provider's picture in Settings and signs in again with the same `picture` address
- **THEN** the account stays without a picture; a different address is fetched

#### Scenario: Fetch fails
- **WHEN** the address answers 500, is not an image, exceeds 2 MB or names a private network host the owner has not allowed
- **THEN** the sign-in completes, the picture is unchanged and the server logs a warning without the account's name

#### Scenario: Switch off
- **WHEN** the switch is off and an identity with a `picture` claim signs in
- **THEN** no request is made and the account's picture is unchanged

### Requirement: Provider connections go directly to the issuer

Requests to the configured provider (discovery, key set, code exchange) SHALL connect directly and SHALL NOT use a proxy from the `HTTP_PROXY` or `HTTPS_PROXY` environment variables, and SHALL NOT follow a redirect: a redirect answer is a failure of that step. Each request SHALL time out after 10 seconds. Sign-on creates no ops, so offline behaviour and convergence are unaffected.

#### Scenario: Proxy variables are ignored

- **WHEN** the server runs with `HTTPS_PROXY` set and someone signs in with the provider
- **THEN** the code exchange, with the client secret, goes directly to the issuer's token endpoint

#### Scenario: Provider redirects

- **WHEN** the token endpoint answers with a redirect to another host
- **THEN** the redirect is not followed, the other host receives nothing, and the sign-in fails with the generic `oidc_failed` indication

### Requirement: Claims from the UserInfo endpoint
When a verified identity token carries no `email` and the provider's discovery document names an https `userinfo_endpoint`, the server SHALL read that endpoint once with the access token of the code exchange. Only when the answer is JSON and its `sub` equals the identity token's SHALL it take `email`, `email_verified` (unless the token carries its own), `name`, `preferred_username` and `picture` from it; a claim the identity token carries SHALL always win. A failed or mismatched answer SHALL be logged and SHALL leave sign-in to the identity token alone. The request SHALL go only to the configured provider.

#### Scenario: Minimal identity token
- **WHEN** an unknown identity signs in through a provider that returns a verified email only from UserInfo, with new accounts allowed
- **THEN** the account is created with that email and name, and the person is signed in

#### Scenario: Another subject
- **WHEN** UserInfo answers for a different `sub` than the identity token
- **THEN** nothing is taken from it and a first sign-in without an email is refused with `oidc_email_unverified`

#### Scenario: Full identity token
- **WHEN** the identity token carries a verified email
- **THEN** no UserInfo request is made

### Requirement: Single sign-on handed to the apps
`GET /api/v1/auth/oidc/start` SHALL accept an app's `app_challenge` (an S256 PKCE challenge), `app_state` and optional `app_mode` (`login`, the default, or `link`), and SHALL refuse malformed ones with 400 `invalid_request`. The mode SHALL be kept with the flow and its hand-off, whatever session the browser running it has. Its callback SHALL verify the identity as in "Sign-in through the provider" but SHALL NOT start a session in that browser: it SHALL answer with a confirmation page that names the server's host and the account (the provider's verified email, else the name it gives, never an unverified email), worded for the flow's mode, with a confirm button and Cancel, and SHALL NOT name the app that started it, in the browser's language among the mail texts' languages that have it, else English. The page SHALL run no script, hold no code, and be served with a policy of `default-src 'none'`, `form-action 'self' opentodo:` and `frame-ancestors 'none'`, with a same-origin referrer policy so that a browser names the server's origin on the page's own post. Its form SHALL post a single-use ticket to `POST /api/v1/auth/oidc/app-continue`, which SHALL refuse a post another site declares or whose origin is opaque (403 `bad_origin`). Continue SHALL redirect to `opentodo://sso` with the app's state and a single-use code, valid for two minutes from then and bound to the app's challenge. Cancel SHALL drop the sign-in and redirect to `opentodo://sso` with the app's state alone. An unknown, spent or expired ticket SHALL redirect to `/?error=oidc_state_invalid`. When the provider refused, the callback SHALL redirect to `opentodo://sso` with the error code, without a page. No code SHALL be redeemable before Continue, and one identity SHALL have at most three sign-ins waiting: a fourth SHALL replace that identity's oldest, preferring one not yet confirmed. `POST /api/v1/auth/oidc/app-session` SHALL take `{code, code_verifier}`, be public and share the start and callback routes' rate limit, refuse a request another site declares or a cookie write without a JSON body (403 `bad_origin`), and answer 400 `oidc_state_invalid` for a code that is unknown, spent, expired, issued for another issuer, or whose challenge the verifier does not match; a refused verifier SHALL spend the code. A sign-in flow's code SHALL finish as the callback of a sign-in would (mapping, provisioning, refusals and second-factor rules of "Identity to account mapping"), whatever session the request has. A link flow's code SHALL finish as the callback of a link would, for the account of the request's session ("Linking and unlinking from Settings"), and SHALL be refused without one. Codes SHALL be kept in memory only; a restart SHALL abort the flows in flight. `GET /api/v1/health` SHALL announce the capability with `"app_sso": true`. No provider setting, data model or environment variable SHALL change.

#### Scenario: App sign-in
- **WHEN** an app starts the flow with its challenge and state, the person signs in at the provider, and the app posts the returned code with its verifier from its web view, which has no session
- **THEN** the browser that ran the flow has no session, the redeem answers 303 to `/` with the session cookie, and `login.succeeded` is recorded with method `oidc`

#### Scenario: App link from a signed-in web view
- **WHEN** the app started the flow with `app_mode=link` and the web view that redeems the code is signed in, within the link freshness window
- **THEN** the identity is linked to that account and the redeem answers 303 to `/settings/account/security?linked=1`, even if the browser that ran the flow was signed in as someone else

#### Scenario: A sign-in flow never links
- **WHEN** a flow started without `app_mode=link` is redeemed by a signed-in web view
- **THEN** it finishes as a sign-in would and no identity is linked to that account
- **AND** a flow started with `app_mode=link` and redeemed without a session links nothing and starts no session

#### Scenario: The page names the server, not the app
- **WHEN** the confirmation page is shown
- **THEN** it names the server's host and the account, in words for a sign-in or for a link, and does not name the app that started the flow

#### Scenario: Wrong verifier, spent or expired code
- **WHEN** a code is redeemed with a verifier that does not match its challenge, a second time, or after two minutes
- **THEN** the answer is 400 `oidc_state_invalid` and no session is created; after a wrong verifier the code no longer works with the right one

#### Scenario: Redeem from another site
- **WHEN** a page of another origin posts a code and its verifier to the redeem route
- **THEN** the answer is 403 `bad_origin` and the code is not spent

#### Scenario: Unauthenticated redeem is the norm, rules unchanged
- **WHEN** a code whose identity has the owner's verified email is redeemed without a session
- **THEN** the answer redirects to `/?error=oidc_link_required` without a session, as the callback of a sign-in would

#### Scenario: The person confirms in the browser
- **WHEN** the provider step of an app flow succeeds
- **THEN** the browser shows "Sign in to todo.example.com as ada@example.com on this device?" with Sign in and Cancel, and no code has reached the app yet
- **AND** Continue sends the browser to `opentodo://sso?code=…&state=<app state>`, and the same ticket posted again sends nothing to the app

#### Scenario: Continue as a browser posts it
- **WHEN** the person taps Continue in a browser that sends the Origin the page's referrer policy gives
- **THEN** the post carries the server's origin and the browser is sent to `opentodo://sso?code=…&state=<app state>`
- **AND** the same ticket posted with `Origin: null` or another site's origin is refused with 403 `bad_origin` and stays usable

#### Scenario: The person cancels
- **WHEN** the person taps Cancel on the confirmation page
- **THEN** the browser is sent to `opentodo://sso?state=<app state>` with no code and no error, and the sign-in can no longer be continued

#### Scenario: Provider refuses an app flow
- **WHEN** the provider returns an error to the callback of an app flow
- **THEN** the browser is redirected to `opentodo://sso?error=oidc_failed&state=<app state>` with no code

#### Scenario: Malformed app parameters
- **WHEN** the start route gets an `app_challenge` that is not an S256 challenge, or one of the two parameters without the other
- **THEN** the answer is 400 `invalid_request` and nothing is redirected
