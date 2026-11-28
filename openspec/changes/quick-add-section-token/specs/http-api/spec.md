# Spec Delta

## MODIFIED Requirements

### Requirement: Quick-add parse route
`POST /api/v1/quick-add/parse` SHALL take `{line, url?, today?, now?, project_id?}` and answer `200 {title, fields, chips, unmatched, unmatched_sections, origin}`: `fields` the task fields the line sets under the quick-add grammar (`due`, `deadline`, `start`, `evening`, `project_id`, `section_id`, `labels` as `{id?, name}` with `id` absent for a label that does not exist yet, `priority`, `estimate_minutes`, `spent_minutes`, `recurrence`, `reminders`), `chips` the preview chips in the account's interface language with their text and the span of the line they come from, including a `section` chip and, when the token sets a project and no project chip is present, an implicit `project` chip, `unmatched` the `#name` tokens that name no project, `unmatched_sections` the `/` tokens left in the title under the path-noise guard, and `origin` the recognised origin of `url` (an `issue` origin for a recognised tracker link, else a `url` origin) or `null` without a `url`. `project_id` SHALL be an optional current-project hint: a known id scopes bare sections to that project, an unknown id is ignored, and a value that is not a string SHALL be refused with `400 invalid_input`. Parsing SHALL use the account's quick-add languages, date order and week start, the account's non-deleted projects, labels and sections, and the hint; encrypted names SHALL not be matched and SHALL not produce a false section miss. `today` and `now` (the caller's local date and time) SHALL default to the server's clock in the zone the account's devices last reported. The route SHALL be deterministic and SHALL write nothing. It SHALL accept a session and every token scope, including `read`, since it changes nothing. A `line` over 2,000 characters or a body that is not an object SHALL be refused with `400 invalid_input`; more than 60 requests a minute per account SHALL be refused with `429 rate_limited`. The result SHALL match the web parser and the command-line client for the same line and context, pinned by the shared quick-add vectors.

#### Scenario: Parse with the account's projects
- **WHEN** an account with a project "Home" and German as its first quick-add language POSTs `{"line":"Heizung entlüften morgen 9 Uhr #Home p1 @call"}` with a bearer token
- **THEN** the response is 200 with `title` "Heizung entlüften", `fields.due` tomorrow at 09:00, `fields.project_id` the id of Home, `fields.priority` 1, `fields.labels` `[{"name":"call"}]` (no id, the label does not exist), and chips reading the date and the project in German

#### Scenario: Parse a section with a project hint
- **WHEN** a signed-in caller posts `{"line":"File the receipts /Backlog","project_id":"<home>"}` and Home has Backlog
- **THEN** `fields.project_id` is Home, `fields.section_id` is Backlog, and `chips` has a section chip and an implicit project chip

#### Scenario: Qualified section without a hint
- **WHEN** the body is `{"line":"File the receipts /Home/Backlog"}` with no `project_id`
- **THEN** `fields.project_id` is Home and `fields.section_id` is Backlog

#### Scenario: A bare section outside the hint
- **WHEN** the hint is Home, Home has no Backlog, and another project does
- **THEN** `/Backlog` stays in `title` and has no `section_id`, and no global fallback is taken

#### Scenario: Unknown project hint
- **WHEN** `project_id` names no project and the line has a unique section elsewhere
- **THEN** the route reads it like a request with no hint and the section resolves only if it is unique

#### Scenario: Bad project hint
- **WHEN** `project_id` is a number or an object
- **THEN** the response is `400 invalid_input`

#### Scenario: Encrypted names
- **WHEN** the account's project or section names are ciphertext
- **THEN** the token stays in `title`, `fields` has no `section_id`, and no false section chip is added

#### Scenario: Unmatched sections
- **WHEN** the line has an unmatched one-segment `/gardn`
- **THEN** `unmatched_sections` lists `/gardn` and a muted chip explains it

#### Scenario: A path is not listed
- **WHEN** the line has `/usr/local/bin` and no project "usr"
- **THEN** the token stays in `title` and is not listed in `unmatched_sections`

#### Scenario: Recognised origin
- **WHEN** the body carries `"url":"https://github.com/o/r/issues/7"`
- **THEN** `origin` is `{"kind":"issue","provider":"github","id":"o/r#7","url":"https://github.com/o/r/issues/7"}` and the server made no request to that address

#### Scenario: Read token accepted
- **WHEN** a `read` token POSTs a line with a section
- **THEN** the response is 200 and nothing has changed on the account

#### Scenario: Anonymous request
- **WHEN** a request without credentials POSTs a line
- **THEN** the response is 401 `unauthorized`

#### Scenario: Over-long line
- **WHEN** the line is 3,000 characters long
- **THEN** the response is 400 `invalid_input` naming `line`

#### Scenario: Rate limit
- **WHEN** an account sends its 61st parse request within a minute
- **THEN** the response is 429 `rate_limited`, and requests are accepted again in the next window

#### Scenario: Same result as the app
- **WHEN** every line of the shared quick-add vectors, including its section context, is sent with each vector's context
- **THEN** the fields and sections answer equals the vector's expected result
