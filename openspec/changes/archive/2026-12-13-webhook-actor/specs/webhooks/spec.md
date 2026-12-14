## ADDED Requirements

### Requirement: Payload names the actor
Every delivery of a data event (`task.*`, `comment.*`, `project.*`, `note.*`, `import.*` and `rule.fired`) SHALL carry `actor` in its envelope: `{id, name}` of the account whose change it reports, with the account's name, else its email, or `null` when no person made the change. A change written by a routine (`source: "rule"`) and a held note event (`note.created`, `note.updated`) SHALL carry `actor: null`; `note.deleted` SHALL name its actor. An import summary SHALL name the person who ran the import. A `ping` SHALL carry no `actor`, and a redelivery SHALL resend the stored body unchanged. The payload version SHALL stay `1`. The actor is derived when the event is queued, after the batch has committed, so offline devices' changes are attributed when they sync and every member's delivery of one change names the same actor.

#### Scenario: Assignment by a member
- **WHEN** Alice assigns a task in a shared project to Bob from her phone
- **THEN** each member's `task.updated` delivery carries `"actor": {"id": "<alice>", "name": "Alice"}`, `source: "device"` and the device id

#### Scenario: A routine's change
- **WHEN** a routine moves a task
- **THEN** the `task.updated` delivery carries `source: "rule"` and `"actor": null`

#### Scenario: Ping
- **WHEN** the owner sends a test delivery
- **THEN** the `ping` body has no `actor`, so it matches the documented test vector
