## ADDED Requirements

### Requirement: Cancelled tasks
A task closed as won't do (`completed_at` set and `skipped` true) SHALL be served with `STATUS:CANCELLED` and its `COMPLETED` time, and without `PERCENT-COMPLETE`. A VTODO or VEVENT sent with `STATUS:CANCELLED` SHALL close the task as won't do (at its `COMPLETED` time when sent, else now); one sent with `STATUS:COMPLETED` SHALL close it as done, clearing the mark; one sent open SHALL reopen it and clear the mark. On a recurring task, `STATUS:CANCELLED` on the series SHALL skip its current occurrence, recording it as skipped. The write becomes ordinary operations, so it converges like any CalDAV write and reaches offline devices on their next sync; it needs the same app password and refuses the same malformed objects as any CalDAV write.

#### Scenario: Served as cancelled
- **WHEN** a client fetches a task marked Won't do in the app
- **THEN** its VTODO carries `STATUS:CANCELLED`

#### Scenario: Cancelled by a client
- **WHEN** a client sends an open task back with `STATUS:CANCELLED`
- **THEN** the task is closed as won't do and the app shows it faint among completed tasks

#### Scenario: From cancelled to completed
- **WHEN** a client sends a won't-do task back with `STATUS:COMPLETED`
- **THEN** the task stays closed and is no longer marked skipped

#### Scenario: Without a password
- **WHEN** a client sends `STATUS:CANCELLED` without valid credentials
- **THEN** the server answers 401 and nothing changes
