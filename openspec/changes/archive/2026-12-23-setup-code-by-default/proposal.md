# Setup code by default

## Why

A new server without `OPENTODO_SETUP_TOKEN` let anyone who reached it first create the owner account; the one-time setup code that prevents this had to be turned on with `OPENTODO_SETUP_CODE=required`. The platform templates set a token, but a plain `docker compose up`, `docker run` or the binary did not. Making the safe choice the default costs one copy from the log on first setup.

## What Changes

- `OPENTODO_SETUP_CODE` unset or empty now means `required`. `off` keeps the previous behaviour. Any other value still stops startup.
- The startup warning about the first visitor appears only with `OPENTODO_SETUP_CODE=off`, and names that setting.
- Docs: configuration table, the setup code section, the README, getting started, the self-hosting checklist, SECURITY.md and the threat model.

Unchanged: a direct loopback connection without forwarding headers needs no code; a setup token replaces the code; hosted tenants; servers that already have an owner (the code exists only while no account exists). No new environment variable, nothing mandatory: the code is printed in the log. **Changed default** for new installations only.

Out of scope: any change to the setup screen, which already asks for the code and says where to find it.

## Capabilities

### Modified Capabilities
- `account-access`: the setup code is on by default.

## Impact

`internal/config`, `internal/httpapi/accountlock.go` (warning text), docs, `docker-compose.yml` comment. No op, data model or dependency change.
