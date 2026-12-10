## Decisions

### D1: A ping reflects active exchange progress

Keep the existing two-minute progress definition from `sync-exchange-watchdog`. Record the active exchange's latest `alive()` check where the BroadcastChannel handler can inspect it. A leader answers when it is idle or the active exchange is within that interval; it ignores a ping after the active exchange has gone stale. The follower's existing two-miss takeover remains the recovery path.

This keeps healthy long pulls responsive when each page makes progress. It also lets a follower take over if the leader's local watchdog is delayed or cannot resume the loop. The old leader may finish one request after losing its lock; sync ops are idempotent, and the existing step-down behavior prevents it from starting further exchanges.

### D2: Offline edits stay queued

If the server is unavailable, a takeover can attempt the shared outbox but cannot deliver it. The outbox remains on the device and the existing retry behavior applies when connectivity returns. No wire format or server behavior changes.

## Data and runtime impact

No data model changes, dependencies, or material runtime memory change. The progress timestamp is one in-memory value for the active exchange.
