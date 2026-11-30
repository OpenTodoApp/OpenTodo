# Proposal

## Why

Since #1984 a routine sync with nothing pending keeps the quiet dot, but every edit still flips the footer: the edit publishes one pending change, so "1 pending" appears beside the dot, and a moment later the upload lands and the words go again (#1941). Typing a few task titles in a row makes the footer blink words with each one. A change that reaches the server in a second or two is not something the user needs to act on.

## What Changes

- **Pending changes show their words only once they have waited a few seconds.** While the device is online (synced or syncing) and changes are pending, the dot pulses alone for the first 5 seconds; if the changes are still waiting after that, "{n} pending" appears beside it as today. The tooltip and accessible name say "{n} pending" from the first moment.
- **States that need attention are unchanged.** Offline, sync error, stale, signed out, locked, two-factor and limit states show their words at once, pending count included.

Out of scope: why a sync runs (the repeating syncs reported with two CalDAV clients stay a separate question on #1941); the phone's own screens.

Advances no ROADMAP item; it answers #1941.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: Sync status is quiet: pending changes show their words after a 5-second grace while online.

## Impact

- `web/src/app/SyncStatus.tsx`, `web/src/app/SyncStatus.test.tsx`
- `docs/offline-and-sync.md`
- No server, API, op or data change.
