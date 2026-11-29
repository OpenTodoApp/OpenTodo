# Design

## Context

`syncNow` (`web/src/lib/sync.ts`) read `db.outbox.orderBy('local').limit(500)` per request. `mutate()` writes one entity's fields as consecutive outbox rows, so a cut at 500 can fall inside them. On the server, `resolver.scopeOfChild` (`internal/sync/scope.go`) places an entity it has never stored by the winning `project_id` op of the same request (`batchProject`), and the personal scope when there is none; a later `project_id` that names another scope is refused as `scope_change`, as is every other op the request carries for an entity whose stored scope disagrees with its `project_id` (`misplaced`). The server accepts at most `MaxOpsPerRequest` = 1,000 ops per request (`internal/sync/ops.go`).

## Decisions

### D1. The client keeps an entity together; the server stays as it is

The server cannot place the child from "the project already stored": the first request does not name any project, so there is nothing to look up. Making it work on the server would mean either moving a stored entity from the author's personal scope into a shared project when a later request names it, or holding back a new child's ops until its `project_id` arrives. The first relaxes the `scope_change` and entity-id-ownership rules (an entity and its history in a personal scope would become readable by every member, and an id derived elsewhere could be pulled into a project), and the second needs a new refusal reason that clients from before this change would read as final and drop. Both change authorization rules, so this change keeps the server as it is and pins its placement in `internal/sync/batch_groups_test.go`; the client builds requests that never depend on it.

### D2. Planning requests

`planBatches(outbox)` (`web/src/lib/outboxBatches.ts`) groups the outbox by entity (`entity`, `entityId`), in the order of each entity's first queued op, and fills requests with whole groups: a request closes once it holds 500 ops, and a group that would take it past 1,000 starts the next one. Each request's ops are sent in `local` order, so the server sees them in the order they were made. The key is the entity, not the project: it is what the server places, and a project of many children still uploads in requests of about 500.

Before a child (`task`, `section`, `field`, `note`, `rule`) the plan places the project its queued `project_id` names, when that project has queued ops, so a child's request never precedes its project's. A group over 1,000 ops (in practice a note with many pending appends) is sent alone in consecutive requests of 1,000 with its `project_id` ops in the first, so the first request places it and the rest find it stored.

### D3. One read of the outbox per plan

The loop plans once from one read of the outbox and sends the planned requests one per round, reading each by its `local` keys (`bulkGet`; rows gone meanwhile are skipped). Ops queued meanwhile go in the next plan, which is safe: an entity of the plan goes whole, and an entity first queued later goes whole in the next plan. The loop plans again when a response refuses anything (held, restamped and forgotten ops rewrite the outbox, and a restamped op goes again in the next round as before) and on a re-seed. Reading the whole outbox per request instead would make a re-seed of a large account quadratic.

## Data model

None: no op field, no local index. Convergence is unchanged: the server resolves every field by its clock, whatever request carries it.

## Risks

- A request now carries up to 1,000 ops when a group straddles 500: within the server's limit. The 4 MB body limit applies as before; 1,000 ordinary ops are a few hundred KB.
