# Proposal

## Why

Since #1984 and #2248 a routine sync and a quick upload keep the quiet dot, but a state that needs attention still flips between words and the bare dot (#1941). Every exchange publishes `syncing` before its outcome (`exchange` in `web/src/lib/sync.ts`), and `SyncStatus` shows syncing as the dot alone. So while the sync is offline, failing or held by a limit, each retry (backoff, a live wake-up, returning to the tab) hides "Offline · 2 pending", "Sync error" or "Server limit · 2 waiting" with its detail, and a moment later shows it again. The error's announcement is also repeated on every retry, because it leaves the page and comes back.

## What Changes

- **A retry keeps the words it started from.** While a sync runs after offline, an error, a limit or another state that needs attention, the footer keeps that state's words, detail and dot colour, with the dot pulsing, until the sync settles. A sync that succeeds settles on the quiet dot as today.
- Routine syncs and the 5-second pending grace are unchanged.

Out of scope: why a sync runs or fails (the repeating syncs reported with two CalDAV clients stay a separate question on #1941); the phone's own screens.

Advances no ROADMAP item; it answers #1941.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: Sync status is quiet: a sync that retries a state that needs attention keeps that state's words until it settles.

## Impact

- `web/src/app/SyncStatus.tsx`, `web/src/app/SyncStatus.test.tsx`
- No server, API, op or data change.
