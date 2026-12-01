# Proposal

## Why

On start the app waits for the server's status answer before it leaves the loading skeleton. Offline the request fails at once and the device's copy opens; on a weak connection (the phone reports a network, the server's answer never comes) the request hangs until its 30-second deadline, so a weak connection is worse than none (#2296).

## What Changes

- **The device's copy opens after about two seconds** when a device that holds a signed-in account gets no status answer at start.
- **Sync waits for the server's answer or a failure.** The answer then applies as it would have on time: the same account syncs, a signed-out session gets the sign-in screen, a revoked device is wiped, another account's session clears the copy and syncs that account. A failure (network error or the request's deadline) is treated as offline, as before.
- A device without an account, later status reads and the request deadlines are unchanged.

Out of scope: the native shells' own first page load (the iPhone App Store build loads its page from the network first; a deadline there is a separate change in `mobile/ios`).

Advances no ROADMAP item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `offline-first-sync`: Local store is the source of truth: the start on an unanswered status read.

## Impact

- `web/src/app/App.tsx` (start-up order), `web/src/app/startOnWeakNetwork.test.tsx`, a step in `scripts/e2e-offline.mjs`.
- No API, op, stored-data or dependency change.
