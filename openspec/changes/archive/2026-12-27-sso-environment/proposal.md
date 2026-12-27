# Proposal

## Why

Five variables override and lock single sign-on fields (`OPENTODO_OIDC_ISSUER`, `_CLIENT_ID`, `_CLIENT_SECRET`, `_DISPLAY_NAME`, `_SSO_ONLY`), but the other five settings exist only in the panel. A server deployed from Compose or GitOps still needs a visit to Settings, and a recreated one can drift (discussion #1983).

## What Changes

- **Five more variables**, each overriding the stored value and locking its field while it is set: `OPENTODO_OIDC_SCOPES`, `OPENTODO_OIDC_ALLOW_PROVISION`, `OPENTODO_OIDC_PROVIDER_LOGOUT`, `OPENTODO_OIDC_SYNC_PICTURES`, `OPENTODO_OIDC_TRUST_MISSING_EMAIL_VERIFIED`.
- **`OPENTODO_OIDC_CLIENT_SECRET_FILE`** reads the client secret from a mounted file, as the other secrets already can.
- An invalid value stops startup, naming the variable. Unset, nothing changes.

## Out of scope

- Turning first-start presets (MCP, CalDAV, attachments, backups) into locks, and logos or server themes: later steps of #1983.
- No new mandatory variable, no change to the op log, no `ROADMAP.md` row: this completes the shipped `oidc-login`.

## Capabilities

### Modified Capabilities

- `oidc-login`: "Provider configuration" covers every field in the environment.

## Impact

- `internal/config`, `internal/oidc`, `web/src/app/SsoPanel.tsx` (the save leaves out locked fields; the lock itself exists), `docker-compose.yml`, `.env.example`, `docs/self-hosting/`.
