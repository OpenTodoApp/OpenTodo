## ADDED Requirements

### Requirement: Encrypted priority names per workspace
For an encrypted account the device SHALL encrypt the per-workspace priority names of its preferences like the general names. A locked device SHALL show the default names until it is unlocked.

#### Scenario: Ciphertext
- **WHEN** an encrypted account names level 1 "Paid" in Orders
- **THEN** the `workspace_priority_names` operation carries a ciphertext string

#### Scenario: Locked
- **WHEN** an encrypted account's device is locked
- **THEN** priorities read "Priority 1" to "Priority 3" and "No priority" in every workspace
