# Spec Delta

## MODIFIED Requirements

### Requirement: Trusted devices
When completing the second step, the user MAY ask to remember the device for 30 days; the server SHALL then set a separate HttpOnly cookie whose presence skips the second step for that account on that browser. Trusted devices SHALL be listed and revocable in Settings, and SHALL all be revoked when the second factor is disabled or reset, when the password is changed or replaced through a reset link, and on sign out everywhere. The trust applies only to that browser profile; nothing is synced.

#### Scenario: Remembered browser
- **WHEN** a user who chose to remember the device signs in again from the same browser within 30 days
- **THEN** the password step starts the session directly

#### Scenario: Forget all devices
- **WHEN** the user revokes all trusted devices in Settings and signs in again from a previously remembered browser
- **THEN** the second step is required

#### Scenario: Password reset forgets devices
- **WHEN** the password of an enrolled account is replaced through a reset link (self-service or issued by an administrator) and the account signs in again from a previously remembered browser
- **THEN** the second step is required

#### Scenario: Password change forgets devices
- **WHEN** an enrolled user changes their password in Settings and later signs in from a browser remembered before the change
- **THEN** the second step is required
