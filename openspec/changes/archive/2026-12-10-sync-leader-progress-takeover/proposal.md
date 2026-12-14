## Why

Issue #2741 reports that a tab can keep the `opentodo-sync` lock and answer follower pings while its sync exchange has stopped making progress. The local exchange watchdog is meant to recover this case, but followers have no fallback when that recovery does not run. Their queued edits then wait for a reload of the leader.

## What Changes

- A leader with an active exchange that has made no progress for the watchdog interval stops answering pings. After the existing two missed checks, a follower can take the lock and send the shared outbox.
- An idle leader and a leader whose exchange continues to make progress still answer pings.

## Out of Scope

- Changing the sync protocol, request deadlines, or outbox format.
- Taking over solely because the server is offline; queued edits remain local until a server is reachable.

## Roadmap

No new roadmap row: this closes issue #2741 in the shipped client sync reliability work (`client-sync-robustness`, `sync-leader-takeover`, and `sync-exchange-watchdog`).

## Impact

No new environment variables, dependencies, routes, or op-log changes.
