# Proposal

## Why

Every start of a demo instance looks up `demo@example.com` and `sam@example.com`, the shared accounts of the first demo-mode version, and deletes them. That cleanup ran once on each instance when it moved to sandboxes; no instance still runs a pre-sandbox build, so it now only costs two lookups per start and a test.

## What Changes

- **Startup no longer deletes the first demo version's shared accounts.** `legacyEmails`, `deleteLegacy`, its call in `Start` and `TestUpgradeDeletesSharedDemoAccount` go.
- The "Demo accounts" requirement is replaced by "Hidden owner and sandbox accounts": the same text and scenarios without the upgrade sentence and the "Upgrade from a shared demo account" scenario; `docs/self-hosting/demo.md` drops "Upgrading from the shared demo account".

Out of scope: sandboxes, the hidden owner, the nightly reset and expiry, which are unchanged. An instance that skipped every sandbox release keeps the old accounts until its data directory is reset.

Advances no ROADMAP item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `demo-mode`: "Demo accounts" is replaced by "Hidden owner and sandbox accounts", which no longer deletes the shared accounts of the first version.

## Impact

- `internal/demo/demo.go`, `internal/demo/sandbox.go`, `internal/demo/demo_test.go`, `docs/self-hosting/demo.md`.
- No API, op or stored-data change.
