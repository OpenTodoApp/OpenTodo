# Design

## Context

`onLocalMutation` in `web/src/lib/sync.ts` publishes `syncing` with `pending + 1` the moment an edit is made, so the indicator never claims "Synced" while an op waits in the debounce window (250 ms) or a note's pause (3 s). `SyncStatus` shows its words whenever `pending > 0`, so each edit shows "1 pending" for the debounce plus the round trip, then hides it.

## Decisions

### D1: A grace period in the component, not in the sync loop

`SyncStatus` keeps a timer that starts when the online pending state begins (`idle` or `syncing`, `pending > 0`, not stale) and sets a flag after `PENDING_GRACE_MS` (5 s). The words show only once the flag is set; the timer and flag reset when the pending state ends. The sync status store stays exact: other readers (pull to sync, Data settings, first run) still see the true count at once, and the tooltip and accessible name keep it too.

5 seconds covers the debounce, a note's 3-second pause and an ordinary round trip, and is short enough that a change that does not go through is named almost at once.

### D2: Attention states are not delayed

Offline, error, stale and the other non-routine states never wait: they are the honest signals the user needs, and they already show words without a pending count.

## Risks

- A slow server (an upload that takes more than 5 s) still shows "1 pending" once; that is honest and steady, not a flicker.
