## MODIFIED Requirements

### Requirement: Sync health and backoff
Each connection SHALL show its state, its last successful sync, its last error with its time and the counts of the last cycle. A failed cycle SHALL be retried after 5 minutes, doubling up to 6 hours. A refused password or a revoked Google grant SHALL stop the connection in the state `reconnect` until the user enters a new password or reconnects Google; a `403` or `405` answer to writing or deleting a task's event (a read-only app password) SHALL stop it in `reconnect` with the reason `write_refused`, worded as a password that can only read and needs write access to calendars, until the user enters a new password or chooses another calendar to write into; a target calendar that no longer exists SHALL stop it until another one is chosen; a private target SHALL stop it. `POST /api/v1/calendar-sync/connections/{id}/sync` SHALL run a cycle (with discovery) now, at most 12 times an hour per user.

#### Scenario: Password revoked
- **WHEN** the user revokes the app password at their provider
- **THEN** the next cycle stops the connection with state `reconnect`, nothing is synced, and entering a new password resumes it

#### Scenario: Sync now limit
- **WHEN** a user asks for a 13th sync within an hour
- **THEN** the response is a 429 `rate_limited` error

#### Scenario: Read-only app password
- **WHEN** the calendar answers `405` to writing a task's event, as Fastmail does for a read-only app password
- **THEN** the connection stops with state `reconnect` and reason `write_refused`, the card says the password can only read and needs write access to calendars, and entering a new password resumes it
