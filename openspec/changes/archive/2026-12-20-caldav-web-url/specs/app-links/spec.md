## MODIFIED Requirements

### Requirement: CalDAV URL as origin
A VTODO `URL` that is an app link or an `http(s)` address SHALL become the task's origin when the task has none, and a later `URL` SHALL update an origin CalDAV set; an origin from anywhere else SHALL never be replaced, a `URL` with any other scheme SHALL be ignored, and the `URL` line SHALL be served back unchanged. The origin is written with the rest of the VTODO in one batch, so every device receives it at its next sync, offline devices included, and converges on it as on any field.

#### Scenario: Tasks CalDAV Sync backlink
- **WHEN** a client sends a VTODO with `URL:obsidian://open?vault=V&file=Note` for a task without an origin
- **THEN** the task's origin becomes that link

#### Scenario: A page shared into a reminders app
- **WHEN** a client sends a VTODO with `URL:http://www.web.de/test` for a task without an origin
- **THEN** the task's origin becomes that address, its row shows "web.de" and opens the page, and a later GET serves the same `URL` line

#### Scenario: Not every URL
- **WHEN** a client sends a VTODO with `URL:javascript:alert(1)`, or a `URL` for a task whose origin came from elsewhere
- **THEN** the task's origin does not change
