# end-to-end-encryption Delta

## ADDED Requirements

### Requirement: Encrypted name of the own energy level
For an encrypted account the device SHALL encrypt the name of the own energy level (`user_prefs.energy_own`) like the priority names, while every task's `energy` stays plaintext. A locked device SHALL show "Minimal" until it is unlocked.

#### Scenario: Ciphertext
- **WHEN** an encrypted account names the level "Plague" and sets a task to it
- **THEN** the `energy_own` operation carries a ciphertext string and the task's `energy` operation the plaintext `minimal`

#### Scenario: Locked
- **WHEN** an encrypted account's device is locked
- **THEN** the level reads "Minimal" and its name cannot be edited
