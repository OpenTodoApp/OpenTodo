## MODIFIED Requirements

### Requirement: Occurrences through the API and CLI
`POST /api/v1/tasks/{id}/occurrences/{date}/complete`, `POST /api/v1/tasks/{id}/occurrences/{date}/skip` and `PATCH /api/v1/tasks/{id}/occurrences/{date}` SHALL complete, skip, or move and edit one occurrence as the app does, through the op log, and answer the record. They SHALL require a signed-in session or a token allowed to write tasks, and refuse read and agent tokens. They SHALL answer 400 `not_an_occurrence` for a date the series does not produce and has no record for, a date before the current occurrence, or a completion-relative series; 400 `not_recurring` for a task without a rule; 403 for a viewer; 404 for a task the caller cannot see. The occurrence list SHALL report records as `open`, `done` or `skipped` with their id. `ot task occurrence <id> <date> complete|skip|edit` SHALL do the same from the CLI. Today, from which a late series moves on and before which an occurrence is refused, SHALL be the user's logical today in the zone their devices last reported, as the app counts it, for these routes, the occurrence list, a split, a REST, CalDAV, public-page or assistant completion of a series; without a reported zone it SHALL be the server's local date (GitHub issue #3501).

#### Scenario: Skip from a script
- **WHEN** a script with a full token posts to `/api/v1/tasks/<report>/occurrences/2026-10-19/skip`
- **THEN** the answer is the skipped record of the 19th, and every device stops drawing the 19th after sync

#### Scenario: Read token refused
- **WHEN** a read token posts to the complete route
- **THEN** the request is refused and nothing is written

#### Scenario: Not an occurrence
- **WHEN** a script completes 2026-10-20, a Tuesday, of a series with `every monday`
- **THEN** the answer is 400 `not_an_occurrence` and nothing is written

#### Scenario: Today is the user's
- **WHEN** a device of a user at UTC−5 has synced, and at 21:30 their time on 22 December (the 23rd in UTC on the server) a script skips the occurrence of 21 December of a daily task
- **THEN** the series is due 22 December, the user's today, not 24 December
