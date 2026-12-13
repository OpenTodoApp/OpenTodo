## ADDED Requirements

### Requirement: Daily note through REST
`PUT /api/v1/daily-notes/{day}` SHALL answer the authenticated user's daily note of `day` (`YYYY-MM-DD`) with the shape and `body_version` of `GET /api/v1/notes/{id}`: 200 when the note exists, 200 after restoring it when it is in the Trash, and 201 after creating it when the day has none, with the name-based id, the title, the filled template, the labels and the project that a device or the routine step would write for that day. It SHALL write through the op log, so a note created by the route and one created offline by a device for the same day converge into one note. It SHALL require a session or a full token; a `read` or `agent` token SHALL be refused 403 `insufficient_scope`, a value that is not a calendar date 400 `invalid_input`, and on an end-to-end encrypted account a day without a note 409 `encryption_enabled`, each writing nothing.

#### Scenario: Create once
- **WHEN** a client calls `PUT /api/v1/daily-notes/2026-11-12` for a day without a note, then calls it again
- **THEN** the first call answers 201 with the note of that day, the second 200 with the same note, and the apps open that note for 2026-11-12

#### Scenario: A device made it offline
- **WHEN** the phone, offline, created the note of 2026-11-12 while a client created it through the route, and the phone syncs
- **THEN** every device has one note for 2026-11-12

#### Scenario: Read token
- **WHEN** a `read` token calls `PUT /api/v1/daily-notes/2026-11-13`
- **THEN** it is refused 403 `insufficient_scope` and no note is created

#### Scenario: Not a date
- **WHEN** a client calls `PUT /api/v1/daily-notes/2026-13-01`
- **THEN** it is refused 400 `invalid_input` and nothing is written
