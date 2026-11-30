# Proposal

## Why

The server places an entity by the request that first carries it: a task, section, custom field, note or routine goes to the scope its `project_id` in that request names, and keeps that scope. It also checks some fields of one entity together within one request, and accepts a new comment, attachment, time entry or tally only with its parent stored or in the same request. The web client cut its outbox at a fixed 500 ops per request, without regard to entities. Uploads should send each item's changes together, so every request meets those rules whatever the size of the outbox.

## What Changes

- The client plans its requests from the outbox so every queued op of one entity travels in one request, in outbox order, about 500 ops per request and never more than the server's 1,000 ops or 2 MB, counted as UTF-8 with room for encryption.
- A comment, attachment, time entry or tally goes no later than the task, comment, note or series it names, when that parent is queued too.
- An entity with more than 1,000 queued ops or 2 MB is sent alone over several requests within both limits, its plain fields (`project_id`, `series_id`, `author_id` …) in the first and its field families after.
- `docs/sync.md` and `docs/build-a-client.md` describe the batches.

Out of scope: any server change (the scope rules stay as they are, see design D1), the Obsidian plugin (already sends whole entries) and REST, CalDAV and MCP writes (applied in one batch on the server).

Advances the product principle "The device is the source of truth" in `ROADMAP.md`; no roadmap item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `offline-first-sync`: adds "Uploads keep an entity's changes together".

## Impact

- New: `web/src/lib/outboxBatches.ts` and its test.
- Changed: `web/src/lib/sync.ts` (the push loop sends planned batches), `web/src/lib/sync.test.ts`, `internal/sync/batch_groups_test.go` (the server's placement, pinned), `docs/sync.md`.
- No op field, no route, no server behaviour, no environment variable, no dependency, no local schema change. Not **BREAKING**.
