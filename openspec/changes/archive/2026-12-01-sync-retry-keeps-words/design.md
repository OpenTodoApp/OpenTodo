# Design

## Context

`exchange` in `web/src/lib/sync.ts` publishes `{ state: 'syncing', error: null }` before it pulls and pushes, then settles on `idle`, `offline`, `error`, `limited` or another state. Retries come from the backoff (`scheduleRetry`), live wake-ups, the poll and the tab becoming visible. `SyncStatus` renders the latest snapshot, so a state that needs attention alternates with the quiet syncing dot on every attempt.

## Decisions

### D1: Hold the last settled state in the component, not in the sync loop

`SyncStatus` remembers the last snapshot that was not `syncing`. While the store reads `syncing` and that snapshot is not `idle`, the footer renders the remembered state and error (words, detail, dot colour, tooltip, accessible name) with the live pending count, and the dot pulses to show the retry. The store stays exact: other readers (pull to sync, Data settings, first run) still see `syncing` at once. A sync from `idle` is unchanged (the quiet pulsing dot, with the pending grace of `sync-pending-grace`).

The error's `role="alert"` region stays mounted through the retry, so the failure is announced once, not once per attempt.

### D2: No timer

The held words last exactly as long as the exchange, which the exchange watchdog already bounds; no minimum display time or extra timer is needed.

## Interface budget

No new chrome, property, destination, scroll region or shortcut: the footer shows fewer changes, not more.

## Data model

None.

## Risks

- A retry that succeeds after a slow pull keeps "Offline" or "Sync error" until it lands. The pulsing dot shows it is trying, and the words are true until the outcome is known.
