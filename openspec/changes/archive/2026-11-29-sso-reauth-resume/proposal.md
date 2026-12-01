# Proposal

## Why

Issue #2223: in Settings, an action that needs a recent sign-in (creating an API token) offers **Confirm with SSO**. The provider flow succeeds, but the callback always sends the browser to Settings → Account → Security, and the person has to find the action and start it again. The request that asked for the re-authentication was lost with the page.

## What Changes

- **Back to the page it started on.** While a resumable action runs, the re-authentication dialog's provider link passes the Settings page it was opened on as `return` to `GET /api/v1/auth/oidc/start`. The server keeps it in the signed flow state only when it is a Settings path of the app (`/settings/<section>` or `/settings/<section>/<page>`, lowercase letters, digits and dashes) and, after a re-authentication with an already linked identity, returns there with `?reauthenticated=1`. Any other value is dropped; linking a new identity and every error still return to the Security page.
- **The action resumes.** While a page runs a resumable action, choosing the provider remembers the action's name and the person's choices for that tab (`sessionStorage`, at most ten minutes, taken once). Back on the same page with `?reauthenticated=1`, the page runs the action again. Creating an API token (Settings → Integrations → API tokens, and the AI assistants page) is resumable.
- **Nothing weaker on the server.** The repeated request passes only because the provider flow made the session fresh; the freshness rule, its ten-minute window and its routes are unchanged. No password, code or other secret is remembered.

Out of scope: resuming actions whose input is a secret (changing the password, SMTP or single sign-on settings); they return to the page they started on and are repeated by hand. The native apps' provider flow (app-sso-system-browser) is unchanged. No ROADMAP.md item; a bug fix.

## Capabilities

### Modified Capabilities

- `mfa`: a new requirement, "Provider re-authentication resumes the action".

## Impact

- `internal/oidc/state.go` (an optional `Return` field in the signed flow state), `internal/httpapi/oidc.go` (the `return` parameter and its check), `web/src/app/reauthResume.ts` (new), `ReauthDialog.tsx`, `TokensSection.tsx`, `AssistantsPanel.tsx`, `docs/api.md`.
- No new route, environment variable, dependency or stored data; the parameter is optional and additive.
