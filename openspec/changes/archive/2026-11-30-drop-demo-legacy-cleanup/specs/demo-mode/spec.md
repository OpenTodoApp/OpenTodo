## REMOVED Requirements

### Requirement: Demo accounts
**Reason**: Its upgrade cleanup (deleting the shared demo account and its collaborator of the first demo version on start) has run on every instance; the rest of the requirement is added again below as "Hidden owner and sandbox accounts", without it (a MODIFIED block cannot drop a scenario).
**Migration**: None. An instance that never ran a sandbox release keeps the old accounts until its data directory is reset.

## ADDED Requirements

### Requirement: Hidden owner and sandbox accounts
With demo mode on, the server SHALL keep a hidden owner whose random password is never stored or shown, created on an empty data directory. There SHALL be no shared demo account and no published password: every visitor works in a sandbox account of their own. Startup SHALL be idempotent.

#### Scenario: First start
- **WHEN** a server with demo mode on starts on an empty data directory
- **THEN** only the hidden owner exists and no account can be signed into with a password

#### Scenario: Restart
- **WHEN** the server restarts with demo mode on
- **THEN** no account is created twice and live sandboxes are kept
