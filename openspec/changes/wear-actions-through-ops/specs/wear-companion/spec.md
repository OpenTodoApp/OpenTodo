## ADDED Requirements

### Requirement: Apply watch edits through the phone engine

The phone SHALL apply watch task edits, reopens, and habit writes through the authenticated local operation log. The action and its local receipt SHALL commit atomically. Pending actions SHALL retain their order and original occurrence dates.

#### Scenario: An edit is delivered twice

- **WHEN** a queued watch request is retried after its local commit
- **THEN** the phone acknowledges the original request without writing duplicate operations or overwriting newer edits

#### Scenario: A write reaches the phone offline

- **WHEN** the authenticated local engine can open while the server is unreachable
- **THEN** the engine saves the edit locally and syncs it through the ordinary op log when connectivity returns

#### Scenario: The engine is unavailable

- **WHEN** the phone cannot load a compatible authenticated engine or the encryption key is locked
- **THEN** the phone retries temporarily and surfaces a failure when the action cannot be stored
