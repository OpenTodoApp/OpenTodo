## ADDED Requirements

### Requirement: A device gets what it skipped once it knows the kind
A client that receives an operation on a kind of entity it does not know SHALL skip it without failing the exchange, and SHALL remember the cursor from before the first one it skipped of each kind. Once an update taught it the kind, its next exchange SHALL pull again from there. A device that synced before this record was kept SHALL pull everything once. Pulling again SHALL NOT change a value the device already has, drop a queued edit or hide the lists.

#### Scenario: Written on another device before this one updated
- **WHEN** a phone keeps a person while the laptop runs a build that does not know people, the laptop syncs, and then updates
- **THEN** the person is on the laptop after its next exchange

#### Scenario: Nothing was skipped
- **WHEN** an updated device that skipped nothing syncs
- **THEN** it pulls only what is new
