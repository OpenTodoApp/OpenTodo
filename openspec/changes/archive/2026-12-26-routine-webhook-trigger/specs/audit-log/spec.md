## ADDED Requirements

### Requirement: Routine address events
The server SHALL record `routine_hook.created`, `routine_hook.rotated` and `routine_hook.removed` with the acting account and the routine as target when a routine's address is made, replaced or removed, and SHALL list them in the user's own activity. The address's secret and its URL SHALL never be recorded. Calls to the address are not audit events; they are the routine's runs.

#### Scenario: Address replaced
- **WHEN** a user replaces the address of the routine "Steps done"
- **THEN** their activity lists `routine_hook.rotated` with its time, and no event holds the secret

#### Scenario: Activity requires authentication
- **WHEN** a request without credentials reads `GET /api/v1/me/activity`
- **THEN** the response is 401 `unauthorized`
