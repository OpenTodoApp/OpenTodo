# Spec Delta

## ADDED Requirements

### Requirement: Provider re-authentication resumes the action
When a re-authentication requested from a Settings page is completed through the single sign-on provider, the browser SHALL return to that Settings page with `reauthenticated=1`, and an action the page marks as resumable (creating an API token) SHALL run again with the choices the person made, without starting over. The page SHALL be passed as `return` to `GET /api/v1/auth/oidc/start` and SHALL be honoured only when it is a path of the app's Settings (`/settings/<section>` or `/settings/<section>/<page>`); any other value SHALL be ignored, and linking a new identity or any error SHALL still return to the Security page. The resumed request SHALL be checked by the same ten-minute freshness rule as any other; the client SHALL remember only the action and non-secret choices, for the current tab, at most ten minutes and once. Re-authentication is server-side and needs a network connection; nothing is queued offline.

#### Scenario: Token created after the provider
- **WHEN** a session that signed in more than ten minutes ago creates an API token, chooses **Confirm with …** in the dialog, and completes the provider flow with an identity already linked to its account
- **THEN** the browser returns to Settings → Integrations → API tokens with `reauthenticated=1`, and the token is created with the name and access chosen before, its secret shown once

#### Scenario: Return target outside Settings
- **WHEN** `return` is another origin, a protocol-relative or backslash path, a path with a query or dot segments, or a path outside `/settings/`
- **THEN** it is ignored and the re-authenticated browser returns to `/settings/account/security?reauthenticated=1`

#### Scenario: Return target does not replace freshness
- **WHEN** a stale session starts the provider flow with a valid `return` for an identity not linked to its account, or repeats the action after the ten-minute window
- **THEN** nothing is linked, the browser returns to `/settings/account/security?error=reauth_required`, and the token request is answered with a 403 `reauth_required` error

#### Scenario: Anonymous request
- **WHEN** a request without a session calls the start route with `return`
- **THEN** the flow is an ordinary sign-in and `return` is ignored

#### Scenario: Coming back without a re-authentication
- **WHEN** the person opens the same Settings page without `reauthenticated=1`, on another page, in another tab, or more than ten minutes later
- **THEN** no action runs and the remembered action is forgotten
