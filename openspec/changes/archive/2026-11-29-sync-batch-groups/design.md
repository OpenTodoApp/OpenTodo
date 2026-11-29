# Design

## Context

`syncNow` (`web/src/lib/sync.ts`) read `db.outbox.orderBy('local').limit(500)` per request, a cut at a fixed count. `mutate()` writes one entity's fields as consecutive outbox rows. On the server, an entity is placed by the request that first carries it: `resolver.scopeOfChild` (`internal/sync/scope.go`) places a task, section, field, note or routine it has never stored by the winning `project_id` op of that request (`batchProject`), and in the author's personal scope when the request has none; a stored entity keeps its scope (`scope_change`, `misplaced`). Some fields of one entity are checked together within one request: `series_id` with `occurrence_date` (`occurrence_check.go`), a rule with `split_from` (`split_check.go`), a comment's or attachment's parent with its `author_id`. A new comment, attachment, time entry or tally is accepted only when its parent is stored or in the same request. The server accepts at most `MaxOpsPerRequest` = 1,000 ops (`internal/sync/ops.go`) and 4 MB (`MaxJSONBody`, `internal/httpapi/httpx/json.go`) per request.

## Decisions

### D1. The client sends each item's changes together; the server stays as it is

The server places an entity from the request that first carries it and has no project to look up when that request names none. Placing it on the server from a later request would mean moving a stored entity from the author's personal scope into a shared project, which changes the `scope_change` and entity-id-ownership rules (an entity and its history would become readable by every member, and an id derived elsewhere could be pulled into a project), or holding a new child's ops back with a new refusal reason, which clients from before this change would read as final. Both change authorization rules, so the server stays as it is; `internal/sync/batch_groups_test.go` pins the placement rule, and the client builds requests that satisfy it.

### D2. Planning requests

`planBatches(outbox)` (`web/src/lib/outboxBatches.ts`) groups the outbox by entity (`entity`, `entityId`), in the order of each entity's first queued op, and fills requests with whole groups: a request closes once it holds 500 ops or about 2 MB, and a group that would take it past 1,000 ops or 2 MB starts the next one. Each request's ops are sent in `local` order. The key is the entity, not the project: it is what the server places and checks, and a project of many children still uploads in requests of about 500.

Before a comment, attachment, time entry or tally the plan places the parent it names (task, comment, note, series) when that parent has queued ops, so the child's request never precedes its parent's. This matters on a re-seed, which queues entity kinds in `ENTITIES` order, attachments before notes. Projects are not ordered before their children: a project becomes shared only through membership, never through an op, so a project's queued ops do not change where its children are placed.

A group over 1,000 ops is sent alone in consecutive requests of 1,000, its plain fields (everything outside the `fields.`, `appends.` and `reactions.` families: `project_id`, `series_id`, `occurrence_date`, `author_id` …) in the first, so the first request places it and carries every field the server checks together; the family members follow. In practice this is a re-seed of an entity with many custom field values or many `appends.*` clocks (the server keeps at most 100 pending appends, but a re-seed re-sends every field's clock).

### D3. One read of the outbox per plan

The loop plans once from one read of the outbox and sends the planned requests one per round, reading each by its `local` keys (`bulkGet`; rows removed meanwhile are skipped). Ops queued meanwhile go in the next plan, which keeps the rule: an entity of the plan goes whole, and an entity first queued later goes whole in the next plan. A clock refusal queues the restamped ops again as new rows, so the loop plans again after one, and they go in the next request as before; held and refused ops leave with the sent batch and need no new plan. A re-seed rewrites the outbox, so the loop plans again after it. Reading the whole outbox per request instead would make a re-seed of a large account quadratic, also under a server limit that refuses every request.

## Data model

None: no op field, no local index. Convergence is unchanged: the server resolves every field by its clock, whatever request carries it.

## Risks

- A request carries up to 1,000 ops when a group straddles 500, within the server's limit.
- The 2 MB budget is estimated from the plaintext values (`JSON.stringify`), leaving half of the 4 MB body limit for the envelope and encryption. One entity whose own ops exceed 4 MB still goes in one request (or 1,000 at a time) and is refused as before; ordinary entities are far below it.
