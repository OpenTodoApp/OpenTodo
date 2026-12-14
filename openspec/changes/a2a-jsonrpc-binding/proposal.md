# Proposal

## Why

OpenTodo currently refuses a valid A2A 1.0 Agent Card when its only supported interface uses JSON-RPC. That prevents owners from connecting agents that implement the standard binding but do not expose HTTP+JSON.

## What Changes

- Accept A2A 1.0 Agent Cards that offer JSON-RPC and use `SendMessage`, `GetTask` and `CancelTask` over JSON-RPC 2.0.
- Keep the selected protocol binding with each connection so workers use the same endpoint and wire format after restart.
- Prefer HTTP+JSON when an Agent Card offers both bindings, preserving existing connections and behavior.
- Keep task content, privacy, retries, polling, comments and cancellation semantics unchanged.

## Out of Scope

- A2A protocol versions other than 1.0, streaming, push callbacks and additional A2A operations.
- Changing the task or comment op format, adding a user interface, or exposing protocol details in the connection API response.

## Roadmap

Advances the existing **Frontier AI integration** roadmap item [`a2a-dispatch`](../../../ROADMAP.md), which adds outbound A2A delegation for agent accounts.

## Capabilities

### Modified Capabilities

- `a2a-dispatch`: support the JSON-RPC binding for its existing outbound operations.

## Impact

- Backend: `internal/a2a` client and connection metadata, with an additive SQLite migration.
- Docs: A2A protocol and API documentation, package and architecture references.
- Changelog: one Added entry.
- Dependencies: none.
