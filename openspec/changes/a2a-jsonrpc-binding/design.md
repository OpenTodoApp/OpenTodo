# Design

## Context

The A2A 1.0 Agent Card advertises one or more protocol bindings. OpenTodo currently interprets only HTTP+JSON. A JSON-RPC 1.0 card uses JSON-RPC 2.0 requests over HTTP, with the A2A method names and the same task/message types.

## Decisions

### D1. Prefer HTTP+JSON, use JSON-RPC as a fallback

When a card advertises both supported bindings, select HTTP+JSON to preserve the behavior that existing agents and connections use. If it advertises only JSON-RPC, use that interface. Do not silently retry one binding through another after an operation failure: the card's selected interface is authoritative.

### D2. Persist the selected binding

Add `protocol_binding` to `a2a_connections` with `HTTP+JSON` as its migration default. New connections store the binding chosen from the Agent Card. Each worker call uses the connection's stored value; pre-existing rows therefore retain their previous wire behavior.

### D3. Keep the protocol change within the existing client boundary

`Client` keeps the same outbound transport and URL validation. For JSON-RPC, it sends a version `2.0` envelope with `SendMessage`, `GetTask` or `CancelTask`, sets `application/json`, and validates the response ID and result/error envelope. It maps the A2A `TaskNotFound` and `TaskNotCancelable` error codes to the existing worker sentinels. Remote error text is not copied to connection status because it may contain task content or credentials.

### Data-model impact

- Additive SQLite field: `a2a_connections.protocol_binding TEXT NOT NULL DEFAULT 'HTTP+JSON'`, added idempotently after numbered migrations.
- No new task or comment fields and no op-log change. The connection remains server-side metadata; comment results continue to converge through the existing op log.
- Existing connections inherit HTTP+JSON and do not need to reconnect. Using the idempotent late-column mechanism is required because numbered SQLite migrations can be replayed when branches merge and receive new numbers.

### Dependencies and footprint

No new dependency. The additional client envelope and stored binding add negligible memory and no material container image size.

## Risks / Trade-offs

- A malformed or non-compliant JSON-RPC server can return invalid envelopes. The client fails that exchange and the existing retry/polling logic records the failure without changing task state.
- Selecting one binding rather than retrying alternate bindings avoids duplicate sends and ensures one stable endpoint per connection.
