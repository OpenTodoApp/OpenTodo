# Design

## Context

See `proposal.md` for motivation. This change depends on `agent-accounts`, which makes agents assignable members. Existing pieces reused as-is: the assignment notification hook (`notify.Assigned`, `task-assignment`), the channel and webhook queue (`internal/deliveryq`, `internal/channels`), the issue-connection poller pattern (`internal/poll`, `issue-connections`), the outbound policy (`internal/outbound`), and the owner-switch and secrets-file conventions (`internal/settings`, `<data>/secrets/`).

## Goals / Non-Goals

**Goals:**
- A task assigned to an agent is delegated once, through a standard protocol, and the agent's progress lands in the task as ordinary comments.
- No inbound route, no change to the op log format, no mandatory configuration.
- A human always decides completion, moves and unassignment.

**Non-Goals:**
- Inbound A2A, push callbacks, file transfer, device-side dispatch, A2A versions other than 1.0.

## Decisions

### D1. Delegation is a sink on existing events
A new `internal/a2a` package registers a `notify` sink for assignment events and a hook for comment events. Both run after commit, so a failing delegation can never fail a sync batch (the same rule as `emitAssignments`). Alternative: have clients ask the server to delegate. Rejected: a device that is offline at assignment time would miss the delegation, and the server must send it anyway.

### D2. Queue through `internal/deliveryq`, one worker, ordered per agent
Delegations are rows in a durable queue with next-due times, the same machinery webhooks and channels use, so restarts lose nothing and retries follow the existing backoff. Ordering is per agent account so a question and its reply cannot overtake each other. Alternative: send inline in the sink. Rejected: it would block the sync response on a network call.

### D3. Poll, do not receive callbacks
Status comes from `GetTask` on an interval with backoff, capped, scheduled through the jobs leader and the `internal/poll` gate. Alternative: push notifications from the agent. Rejected: it needs a public route that accepts unauthenticated POSTs, which the auth-by-default rule forbids without a spec exception, and it adds an inbound attack surface for a feature that tolerates a few minutes of latency.

### D4. Results are comments authored by the agent account, device `a2a:<connection-id>`
The comment is an ordinary op with the agent account as author, so activity and assignee display already show the agent's name. The device `a2a:<connection-id>` is added to `sync.ReservedDevice`, like `issues:`, so a client cannot forge it. Alternative: author results as the owner. Rejected: the agent's voice would merge into the owner's.

### D5. Nothing the agent says changes task state
Only the comment path is written from agent results. Completion, moves and reschedules stay human. This is the existing "you approve every change" principle applied to delegation. Alternative: auto-complete on `completed`. Rejected: an agent that reports success wrongly would close real tasks silently.

### D6. Human replies follow the A2A conversation
A task stores the delegation's `taskId` and `contextId`. A human comment on a task in `input-required` is sent as a new message with those ids, which is the protocol's defined continuation. Comments by the agent account are never sent back, which prevents loops.

### D7. Identifiers make retries safe
The server picks a delegation id for each queued delegation and sends it on every attempt. This is the same idea as the `client_request_id` on agent writes. Whether an agent honours the id is up to the agent; OpenTodo can only promise to send the same one.

### D8. Connections live with the agent account
The connection is a side table keyed by agent account (`a2a_connections`, one per account), not a new entity. Its credential lives in `<data>/secrets/a2a.json`, written only through the owner's connection routes and never returned. The table is server data, like workspaces and tokens, and is never an op.

### D9. Protocol surface kept small
Only the v1.0 operations this change uses: fetch the Agent Card, `SendMessage`, `GetTask`, `CancelTask`. Streaming and push configuration are not used, so the server holds no open connections to agents.

### Data-model impact
- Tables (additive): `a2a_connections(agent_user_id PK, card_url, endpoint_url, credential_set, enabled, last_ok_at, last_error, created_at)` and `a2a_delegations(id PK, agent_user_id, task_id, state, a2a_task_id, a2a_context_id, attempts, next_due_at, opened_at, closed_at)`. Migration `0082_a2a_dispatch.sql`.
- Op schema: no change. Results are existing `comment` ops. The new device prefix is server-reserved only.
- REST: `GET/PUT/DELETE /api/v1/agents/{id}/a2a`, `GET /api/v1/settings/a2a` and its owner switch route.
- Audit: new closed catalogue entries `agent_connection.created|updated|deleted` (connection changes) and `agent_delegation.closed` (one per delegation end, with its state; no task text). Names avoid digits, which the audit name rule forbids.

### Dependencies and footprint
No new dependencies. Memory: one queue worker plus a bounded set of pollers (at most 50 open delegations). Image size: negligible.

### Interface budget (`docs/interface-guide.md`)
Lives under Settings → AI assistants. No new sidebar destination, no list chrome, no task property, no shortcut.

## Risks / Trade-offs

- **Agents that do not honour delegation ids** → Duplicate work is possible if an agent ignores the id. Mitigation: the attempt count and the connection status show retries; the owner can disable the connection.
- **Prompt injection through agent text** → The text is shown as a comment and never acted on (spec "Results never complete or move a task"). The agent's own tools are limited by its `agent-accounts` capability ceiling.
- **Polling latency** → Results can take up to the backoff cap to appear. Accepted: delegated work is measured in minutes, and polling avoids an inbound surface.
- **Encrypted projects are excluded** → Owners of encrypted accounts get no delegation in v1. Stated in the status line, not hidden.
- **Leaking task content to a third party** → Content leaves the server only for tasks the owner assigned to an agent they configured. The owner switch is off by default. The connection's status and the proposal name the destination.

## Migration Plan

1. Apply additive migration `0082_a2a_dispatch.sql` (new tables only).
2. Switch off by default; nothing is sent until the owner enables it and adds a connection.
3. Rollback: disabling the switch stops all queued and new delegations; open delegations are cancelled where supported. Older binaries ignore the new tables.

## Open Questions

- Resolved: the delegation id is the message's `messageId` (A2A v1.0 spec 3.3.1: agents may use it to detect duplicate messages). It is sent unchanged on every attempt. No metadata field is needed.
