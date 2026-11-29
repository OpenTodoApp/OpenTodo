# Proposal

## Why

The web client uploads its outbox 500 ops per request, cut at a fixed count. The server places a new child of a project (a task, section, custom field, note or routine) from the request that first carries it: with its `project_id` in that request it goes to the shared project's scope, without one to the author's personal scope, and once placed it never changes scope (`scope_change`). When the cut falls inside one entity's ops, a new child of a shared project can reach the server before its `project_id` does, so it lands in the author's personal scope and the rest of its fields are refused. Uploads should keep each entity's changes together, so where a new item lives never depends on where a request was cut.

## What Changes

- The client plans its requests from the outbox so every queued op of one entity travels in one request, in outbox order, about 500 ops per request and never more than the server's 1,000.
- A child's project goes no later than the child: its queued project ops are planned first.
- An entity with more than 1,000 queued ops is sent alone over several requests, its `project_id` in the first.
- `docs/sync.md` describes the client loop's batches.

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
