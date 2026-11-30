# Spec Delta

## ADDED Requirements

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
