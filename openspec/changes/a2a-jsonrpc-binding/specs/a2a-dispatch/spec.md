# Spec Delta

## ADDED Requirements

### Requirement: A2A 1.0 interface binding selection

The server SHALL accept an A2A 1.0 Agent Card that advertises either HTTP+JSON or JSON-RPC. When both are advertised, the server SHALL select HTTP+JSON; otherwise it SHALL select the supported binding and endpoint advertised by the card. The connection SHALL persist the selected binding so sends, polls and cancellation use that binding after restart. A previously stored connection without binding metadata SHALL continue using HTTP+JSON. JSON-RPC operations SHALL use JSON-RPC 2.0 requests for `SendMessage`, `GetTask` and `CancelTask`, and SHALL preserve the existing delegation content, retry identity, status handling and task/comment behavior.

#### Scenario: JSON-RPC-only agent is connected

- **WHEN** an owner connects an Agent Card that advertises only the JSON-RPC binding at A2A 1.0
- **THEN** the server accepts the card and saves its JSON-RPC endpoint and binding

#### Scenario: Both supported bindings are advertised

- **WHEN** an Agent Card advertises both HTTP+JSON and JSON-RPC at A2A 1.0
- **THEN** the server selects HTTP+JSON even if JSON-RPC appears first in the card

#### Scenario: JSON-RPC delegation is sent and polled

- **WHEN** a task is delegated through a JSON-RPC-only connection
- **THEN** the worker calls `SendMessage` and `GetTask` using JSON-RPC 2.0 and continues to write agent results as ordinary comments without changing task state

#### Scenario: JSON-RPC cancellation is refused

- **WHEN** a JSON-RPC agent returns the A2A `TaskNotCancelable` error for `CancelTask`
- **THEN** the worker records the existing could-not-cancel outcome and stops polling the delegation

#### Scenario: Existing connection has no stored binding

- **WHEN** the server reads a connection row created before binding metadata existed
- **THEN** it uses HTTP+JSON, and the existing HTTP+JSON requests and results are unchanged

#### Scenario: Binding metadata is unavailable offline

- **WHEN** a device is offline while a JSON-RPC delegation is processed
- **THEN** the server-side connection binding does not change the device's local task data, and any result still reaches the device through ordinary comment-op convergence on its next sync
