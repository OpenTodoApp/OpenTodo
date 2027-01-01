# http-api Specification

## Purpose
Defines the JSON API that the web app, scripts and future integrations use, including the write-through guarantee that keeps API writes and device sync consistent.

## Requirements

### Requirement: Versioned JSON API
All application endpoints SHALL live under `/api/v1/` and SHALL exchange JSON. Errors SHALL use the envelope `{"error":{"code":"<machine_code>","message":"<human text>"}}` with an appropriate HTTP status.

#### Scenario: Unknown route
- **WHEN** an authenticated client requests an undefined path under `/api/v1/`
- **THEN** the response is a 404 with the error envelope and code `not_found`

#### Scenario: Malformed body
- **WHEN** a request body is not valid JSON or exceeds 4 MB
- **THEN** the response is a 400 with code `bad_request`

### Requirement: Collection endpoints
The API SHALL expose `projects`, `tasks` and `fields` collections with list, get, create, patch and delete. Lists SHALL exclude soft-deleted items unless `include_deleted=true` is given. Create SHALL return the stored entity with its generated id and defaults.

#### Scenario: Create a task via the API
- **WHEN** a script POSTs `{"title":"Buy milk"}` to `/api/v1/tasks` with a bearer token
- **THEN** the response is 201 with the task including `id`, `priority` 4, `created_at` and `position`

#### Scenario: Patch rejects unknown fields
- **WHEN** a PATCH body contains a field that is not part of the entity schema
- **THEN** the response is 400 with code `invalid_input` and nothing changes

#### Scenario: Delete is a tombstone
- **WHEN** a DELETE succeeds
- **THEN** the response is 204, a subsequent GET of that id is 404, and the item is still present in the export with `deleted_at` set

### Requirement: Custom field values on tasks
A task SHALL carry its custom field values as a `fields` object keyed by definition id in every read, an empty object when it holds none, and SHALL accept the same object in create and patch (OpenSpec `custom-fields`); the per-field operations behind it SHALL NOT appear as separate keys.

#### Scenario: A new task has an empty fields object
- **WHEN** a script POSTs `{"title":"Buy milk"}` to `/api/v1/tasks` with a bearer token
- **THEN** the created task carries an empty `fields` object

#### Scenario: Patch a custom field value
- **WHEN** a script PATCHes `/api/v1/tasks/{id}` with `{"fields":{"<cost-id>":120}}`
- **THEN** the response is 200 with `"fields":{"<cost-id>":120}` merged into the task's existing values, one operation is recorded for that field only, and devices receive it on their next sync

#### Scenario: Unknown definition id
- **WHEN** the `fields` object names an id that is no live definition of the task's project
- **THEN** the response is 400 `invalid_input` naming the id and nothing changes

### Requirement: Write-through to the operation log
Every API write SHALL be recorded as operations stamped with server time, with device `server` for sessions and `full` tokens, `agent:<token-id>` for `agent` tokens and `public:<link-id>` for ticks through a public link (OpenSpec `public-links`), so devices receive API-originated changes on their next sync and last-writer-wins applies uniformly. Concurrent offline device edits converge with them like any other op.

#### Scenario: API write reaches devices
- **WHEN** a task is created through the API and a device syncs afterwards
- **THEN** the device receives the operations and shows the task

#### Scenario: Agent token write is attributed
- **WHEN** an `agent` token creates a task through `POST /api/v1/tasks` with both assistant switches on
- **THEN** the stored ops carry device `agent:<token-id>` and the task's history shows the assistant label

#### Scenario: Public tick is attributed
- **WHEN** a guest completes a task through a public tick link
- **THEN** the stored op carries device `public:<link-id>`, the link creator's account as actor and server time, and the task's history shows the public link label

### Requirement: Sync endpoint
`POST /api/v1/sync` SHALL accept `{device, cursor, ops}` and return `{applied, duplicates, ops, cursor, hasMore, serverTime}`. A missing device id SHALL be a 400 error. At most 1000 operations SHALL be accepted or returned per request. A request whose device, or any submitted op's device, starts with a server-reserved prefix (`agent:`, `caldav:`, `public:`) SHALL be refused with 400 `invalid_op` and nothing stored.

#### Scenario: Oversized batch
- **WHEN** a request carries more than 1000 operations
- **THEN** the response is 400 with code `invalid_op`

#### Scenario: Reserved device prefix
- **WHEN** a device submits a request with device `public:abc`, or an op whose device is `caldav:abc`
- **THEN** the response is 400 `invalid_op` and nothing is stored

### Requirement: Export
`GET /api/v1/export` SHALL return every project and task of the authenticated user, soft-deleted ones included, their attachments' metadata and the time entries the user can read (deleted ones included) as one JSON document with a format name and version, served as a download, together with a `workspaces` array (id, name, icon, colour, `default`, the caller's role, and for the caller's own workspaces the members' ids and roles and the groups with their member ids) and the `workspace_id` of every project, label, view and task that has one. With `format=zip` it SHALL stream a ZIP holding that document as `export.json` and each stored file the user can read under `attachments/<id>/<name>`, without buffering files in memory. Both forms require authentication.

#### Scenario: Export includes everything
- **WHEN** a user requests the export
- **THEN** the document lists all their projects and tasks with all fields, and carries `"format":"opentodo-export"` and `"version":1`

#### Scenario: Export with files
- **WHEN** a user requests `GET /api/v1/export?format=zip`
- **THEN** the response is a ZIP download whose `export.json` equals the JSON export and whose `attachments/` entries hold every uploaded file of the user's attachments, encrypted bytes as stored for an encrypted account

#### Scenario: Anonymous request
- **WHEN** a request without credentials asks for either form of the export
- **THEN** the response is 401 `unauthorized`

#### Scenario: Unknown format
- **WHEN** a user requests `format=tar`
- **THEN** the response is 400 `invalid_input` naming the accepted values

#### Scenario: Time entries of a shared task
- **WHEN** two members tracked time on a task of a shared project and one of them exports
- **THEN** both entries are in `time_entries` with their `user_id`, as both are rows the exporting member can read

#### Scenario: Workspaces in the export
- **WHEN** a user who owns "Personal" and "Work" and is a member of "Family" requests the export
- **THEN** `workspaces` lists the three with the user's role, Personal marked `default`, Work with its members' ids, roles and groups, Family with the user's role only, and each project carries its `workspace_id`

### Requirement: Health endpoint
`GET /healthz` SHALL require no authentication and SHALL return 200 when the database is reachable, otherwise 503. `GET /api/v1/health` SHALL give the same answer, for clients behind reverse proxies and platforms that answer `/healthz` themselves; both SHALL reveal nothing but the status, the sign-in capabilities and the version, whoever asks. The version SHALL be the server's version only for a request with a valid session or API token; for any other request the `version` field SHALL be present and empty, so a visitor does not learn which release the server runs and clients that require the field keep working.

#### Scenario: Healthy server
- **WHEN** a monitor requests `/healthz` without credentials
- **THEN** the response is 200 with `"status":"ok"` and `"version":""`

#### Scenario: Behind a proxy that reserves /healthz
- **WHEN** a client behind Pomerium or Google Cloud Run requests `/api/v1/health` without credentials
- **THEN** the request reaches the server and the response is 200 with `"status":"ok"` and `"version":""`, the same as `/healthz` answers

#### Scenario: Signed in or with a token
- **WHEN** a signed-in browser or a `read` API token requests `/api/v1/health`
- **THEN** the response is the same 200 answer with the server's version, and no account data

#### Scenario: An unknown token
- **WHEN** a request to `/healthz` carries a revoked or unknown API token
- **THEN** the response is 200 with `"version":""`, as without credentials

#### Scenario: Sign-in status before sign-in
- **WHEN** the sign-in page reads `GET /api/v1/auth/status` without a session
- **THEN** the answer carries `"version":""`, and once signed in it carries the server's version

#### Scenario: Database unreachable
- **WHEN** the database cannot be read and a monitor requests `/healthz` or `/api/v1/health`
- **THEN** both answer 503 with the error code `unhealthy`

### Requirement: Idempotency keys on create
`POST /api/v1/{collection}` SHALL accept `Idempotency-Key` (1 to 128 characters of letters, digits and `._:-`) and derive entity and op ids from user, collection and key: 201 first, 200 with the stored entity and `Idempotent-Replayed: true` on a same-content repeat, 409 `idempotency_conflict` on other content. A replay SHALL be recognised only by the same user's stored ops, so keys never cross accounts. Retries converge on every device.

#### Scenario: Replayed create
- **WHEN** a script POSTs `{"title":"Buy milk"}` to `/api/v1/tasks` twice with `Idempotency-Key: k1`
- **THEN** the first response is 201, the second 200 with the same id and `Idempotent-Replayed: true`, and one task exists on every device after sync

#### Scenario: Conflicting reuse
- **WHEN** the same key is sent with `{"title":"Buy bread"}`
- **THEN** the response is 409 `idempotency_conflict` and the stored task is unchanged

#### Scenario: Invalid key
- **WHEN** the header holds 200 characters or a space
- **THEN** the response is 400 `invalid_input` naming `Idempotency-Key` and nothing is created

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials sends `Idempotency-Key` to `POST /api/v1/tasks`
- **THEN** the response is 401 `unauthorized` and nothing is created

#### Scenario: Read token
- **WHEN** a `read` token sends a keyed create
- **THEN** the response is 403 `insufficient_scope` and nothing is created

#### Scenario: Keys are per account
- **WHEN** two accounts each POST `{"title":"Same"}` with `Idempotency-Key: k1`, and a collaborator has planted a task under the id the first account's next key would derive
- **THEN** the two creates make two tasks, each account's repeat returns only its own task, and the first account's keyed create over the planted task answers 409 `idempotency_conflict` without changing it

### Requirement: Task list by completion time
`GET /api/v1/tasks` SHALL accept `completed_after` and `completed_before`, each a `YYYY-MM-DD` date (start of that day in the `timezone` parameter's zone, UTC by default), an RFC 3339 time or Unix milliseconds, and with either SHALL list only completed tasks completed in `[completed_after, completed_before)`. The route keeps its authentication. The parameters only filter synced rows, so offline behaviour and convergence are unchanged.

#### Scenario: Last week's completions
- **WHEN** a script requests `/api/v1/tasks?completed_after=2026-10-05&completed_before=2026-10-12&timezone=Europe/Zurich`
- **THEN** the response lists the tasks completed from 2026-10-05 00:00 to 2026-10-11 23:59 Zurich time, each with `completed_at` and `completed_by`, and no open task

#### Scenario: Invalid value
- **WHEN** a script requests `/api/v1/tasks?completed_after=last-week`, or passes `completed_after` to `/api/v1/projects`, or an unknown `timezone`
- **THEN** the response is 400 `invalid_input` naming the parameter

#### Scenario: Anonymous request
- **WHEN** the same request is sent without credentials
- **THEN** the response is 401 `unauthorized`

### Requirement: Strict JSON request bodies
A JSON request body SHALL be exactly one JSON value; anything after it but white space SHALL be refused with 400 `bad_request`. A field the route does not define SHALL be refused with 400 `bad_request` naming it, except on the sync exchange, the push subscription and passkey credentials, whose bodies may carry more. A refused body writes no op, so devices are unaffected. Without credentials a protected route still answers 401.

#### Scenario: Unknown field
- **WHEN** a client posts `{"email": "…", "password": "…", "remember": true}` to `/api/v1/auth/login`
- **THEN** the response is 400 `bad_request` with a message naming `remember` and nobody is signed in

#### Scenario: Data after the value
- **WHEN** a body holds a JSON object followed by another value
- **THEN** the response is 400 `bad_request`

#### Scenario: Newer client syncs
- **WHEN** a client sends a sync exchange whose ops carry a property this server does not know
- **THEN** the exchange is processed as before

#### Scenario: Without credentials
- **WHEN** a body with unknown fields is sent to a protected route without a session or token
- **THEN** the response is 401 `unauthorized`

### Requirement: Body size and error messages
A JSON body over the route's size limit (4 MB unless the route sets a smaller one) SHALL be refused with 413 `too_large`. Error messages about a body SHALL be the server's own plain text, never the decoder's internal wording. Nothing is written, so devices are unaffected.

#### Scenario: Body too large
- **WHEN** a JSON body is larger than the route's limit
- **THEN** the response is 413 `too_large`

#### Scenario: Wrong type
- **WHEN** a field has the wrong JSON type
- **THEN** the response is 400 `bad_request` saying which field and what type it must be, without the server's internal type names

### Requirement: Task origin on the API
`POST /api/v1/tasks` and `PATCH /api/v1/tasks/{id}` SHALL accept `origin` (the object, or `null` on patch) under the same validation as the sync path and write it through the operation log, for `full`, `admin` and `agent` tokens alike. The server SHALL derive nothing from the URL and SHALL never request it.

#### Scenario: Create with an origin
- **WHEN** a script POSTs `{"title":"Fix the login timeout","origin":{"kind":"issue","provider":"github","id":"o/r#7","url":"https://github.com/o/r/issues/7"}}` with a bearer token
- **THEN** the response is 201 and the task carries that `origin` unchanged, and a device that syncs shows the chip

#### Scenario: Invalid origin
- **WHEN** a script PATCHes `{"origin":{"kind":"url","url":"file:///etc/passwd"}}`
- **THEN** the response is 400 `invalid_input` naming `origin`, and nothing changes

#### Scenario: Anonymous request
- **WHEN** a request without credentials PATCHes a task's origin
- **THEN** the response is 401 `unauthorized`

#### Scenario: Read token cannot set it
- **WHEN** a `read` token PATCHes `{"origin":null}`
- **THEN** the response is 403 and the origin is unchanged

### Requirement: Task origin in representations
Every task representation (get, list, create response, export, webhook payloads) SHALL carry `origin`: the object, `null` when unset, or the ciphertext string for an encrypted account.

#### Scenario: Export carries it
- **WHEN** a user with a task from email requests the export
- **THEN** that task's entry carries `"origin":{"kind":"email","id":"<a1@mail.example>"}` and tasks without one carry `"origin":null`

### Requirement: Quick-add parse route
`POST /api/v1/quick-add/parse` SHALL take `{line, url?, today?, now?}` and answer `200 {title, fields, chips, unmatched, origin}`: `fields` the task fields the line sets under the quick-add grammar (`due`, `deadline`, `start`, `evening`, `project_id`, `labels` as `{id?, name}` with `id` absent for a label that does not exist yet, `priority`, `estimate_minutes`, `spent_minutes`, `recurrence`, `reminders`), `chips` the preview chips in the account's interface language with their text and the span of the line they come from, `unmatched` the `#name` tokens that name no project, and `origin` the recognised origin of `url` (an `issue` origin for a recognised tracker link, else a `url` origin) or `null` without a `url`. Parsing SHALL use the account's quick-add languages, date order and week start, and the account's non-deleted projects and labels; `today` and `now` (the caller's local date and time) SHALL default to the server's clock in the zone the account's devices last reported. The route SHALL be deterministic and SHALL write nothing. It SHALL accept a session and every token scope, including `read`, since it changes nothing. A `line` over 2,000 characters or a body that is not an object SHALL be refused with `400 invalid_input`; more than 60 requests a minute per account SHALL be refused with `429 rate_limited`. The result SHALL match the web parser and the command-line client for the same line and context, pinned by the shared quick-add vectors.

#### Scenario: Parse with the account's projects
- **WHEN** an account with a project "Home" and German as its first quick-add language POSTs `{"line":"Heizung entlüften morgen 9 Uhr #Home p1 @call"}` with a bearer token
- **THEN** the response is 200 with `title` "Heizung entlüften", `fields.due` tomorrow at 09:00, `fields.project_id` the id of Home, `fields.priority` 1, `fields.labels` `[{"name":"call"}]` (no id, the label does not exist), and chips reading the date and the project in German

#### Scenario: Recognised origin
- **WHEN** the body carries `"url":"https://github.com/o/r/issues/7"`
- **THEN** `origin` is `{"kind":"issue","provider":"github","id":"o/r#7","url":"https://github.com/o/r/issues/7"}` and the server made no request to that address

#### Scenario: Read token accepted
- **WHEN** a `read` token POSTs a line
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
- **WHEN** every line of the shared quick-add vectors is sent with each vector's context
- **THEN** the fields answer equals the vector's expected result

### Requirement: Wrong method and unknown routes
A request under `/api/` to a path some route serves, with a method none of its routes serve, SHALL answer 405 with code `method_not_allowed`, an `Allow` header listing the methods the path serves, and a message naming the method, the path and those methods. A path no route serves SHALL answer 404 `not_found` with a message naming the method and path. Neither SHALL repeat the query string or a control character, and the path SHALL be cut when long.

#### Scenario: A redirected POST
- **WHEN** a reverse proxy turns the owner's `POST /api/v1/settings/assistant/test` into a `GET`
- **THEN** the response is 405 with `Allow: POST` and the message "GET is not allowed on /api/v1/settings/assistant/test; use POST"

#### Scenario: Not signed in
- **WHEN** a client without a session or token sends `GET /api/v1/settings/assistant/test`
- **THEN** it also gets the 405, and the same request with `POST` still gets 401 `unauthorized` from the route's policy

#### Scenario: Unknown path
- **WHEN** a client sends `GET /api/v2/tasks?token=secret`
- **THEN** the response is 404 `not_found` with the message "unknown API route: GET /api/v2/tasks" and no `Allow` header

#### Scenario: Switched-off feature
- **WHEN** push is turned off and a client sends `POST /api/v1/push/subscriptions`
- **THEN** the response is 404, not 405, because the generic collection routes count only for a real collection

### Requirement: Objectives collection
The API SHALL expose an `objectives` collection (OpenSpec `plan-objectives`) on the existing collection routes:
- `GET` and `POST /api/v1/objectives`;
- `GET`, `PATCH` and `DELETE /api/v1/objectives/{id}`.

The routes SHALL be registered with the signed-in policy and cover only the caller's own objectives. Writes SHALL go through the operation log with `ApplyStrict` and wake devices. The list SHALL accept `period` and `open=true`. Read tokens SHALL be able to list and get, and SHALL be refused on writes, as agent tokens are. An objective of another account SHALL be 404. Validation failures SHALL be `400 invalid_input`, and a create or move into a period with 5 open objectives SHALL be `409 too_many_objectives`. Deletion SHALL be a tombstone.

#### Scenario: Create an objective
- **WHEN** a script POSTs `{"title":"Ship 1.0","period":"2026-Q4"}` to `/api/v1/objectives` with a full token
- **THEN** the response is 201 with the objective's id, `done_at` 0 and `position`, and the user's devices show the card after sync

#### Scenario: Anonymous request
- **WHEN** a request without credentials lists or creates objectives
- **THEN** the response is 401 `unauthorized`

#### Scenario: Read token cannot write
- **WHEN** a read token POSTs to `/api/v1/objectives`
- **THEN** the response is 403 `insufficient_scope` and nothing is written

#### Scenario: Another account's objective
- **WHEN** a user requests `/api/v1/objectives/<id>` for an objective of another account
- **THEN** the response is 404

#### Scenario: Invalid period
- **WHEN** a script POSTs an objective with the period `2026-11` or an empty title
- **THEN** the response is 400 `invalid_input` naming the field

#### Scenario: Limit reached
- **WHEN** a script POSTs a sixth open objective for `2026-W44`
- **THEN** the response is 409 `too_many_objectives` and nothing is written

### Requirement: Collection list by project
`GET /api/v1/{collection}` SHALL accept `project_id` on a collection whose items have a project (tasks, sections, custom fields, notes and the like) and then SHALL list only the items of that project, in the same order and with the same `include_deleted` rule as the whole list, reading only that project's items from the database. An empty value, or the parameter on a collection whose items have no project, SHALL answer `400 invalid_input` naming the parameter. An id the caller cannot see lists nothing. The route keeps its authentication; the parameter only filters synced rows, so offline behaviour and convergence are unchanged.

#### Scenario: One project's tasks
- **WHEN** a script requests `/api/v1/tasks?project_id=<id>` for a project of 2,000 tasks in a 10,000-task account
- **THEN** the response lists those 2,000 tasks and no other, in the order of the whole list

#### Scenario: Not a project collection
- **WHEN** a script requests `/api/v1/labels?project_id=<id>` or `/api/v1/tasks?project_id=`
- **THEN** the response is 400 `invalid_input` naming `project_id`

### Requirement: Cross-origin requests with an API token
The server SHALL accept an optional `OPENTODO_CORS_ORIGINS`: exact origins (`http` or `https`, a host and an optional port) separated by commas. Unset, the server SHALL send no CORS headers and answer an `OPTIONS` request as any other unserved method. An entry with a path, a query, a fragment, credentials, a wildcard or another scheme SHALL stop startup with a message naming the variable, and so SHALL the variable together with `OPENTODO_DEMO` or host mode. While it is set, for a path under `/api/v1/` other than `/api/v1/auth/*`, `/api/v1/app/*`, `/api/v1/device/*` and `/api/v1/demo/*`:
- a request whose `Origin` is listed and that carries `Authorization: Bearer` SHALL get `Access-Control-Allow-Origin` naming that origin and `Access-Control-Expose-Headers`;
- an `OPTIONS` request with `Access-Control-Request-Method` whose `Origin` is listed SHALL answer 204 with `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers` (at least `Authorization`, `Content-Type` and `Idempotency-Key`) and `Access-Control-Max-Age`, without reaching any route;
- every response SHALL carry `Vary: Origin`.
`Access-Control-Allow-Credentials` SHALL never be sent. A request that carries no bearer token SHALL get no CORS headers, whatever its `Origin`, so a listed origin's page can never use a browser's session cookie; such a request's writes stay subject to the cross-site request protection. The token's scope and the route's policy SHALL apply unchanged. Other paths (`/dav/`, `/mcp`, the OAuth endpoints, `/healthz`) SHALL be unaffected. The headers create no ops, so offline behaviour and convergence are unaffected.

#### Scenario: Off by default
- **WHEN** `OPENTODO_CORS_ORIGINS` is unset and a page on `https://dash.example.com` sends a preflight for `/api/v1/tasks`
- **THEN** the response is 405 as before, with no CORS headers

#### Scenario: A dashboard with a read token
- **WHEN** `OPENTODO_CORS_ORIGINS=https://dash.example.com` and a page there sends `GET /api/v1/tasks` with a `read` token
- **THEN** the response is 200 with `Access-Control-Allow-Origin: https://dash.example.com`, `Vary: Origin` and no `Access-Control-Allow-Credentials`

#### Scenario: Preflight from a listed origin
- **WHEN** a page on a listed origin sends `OPTIONS /api/v1/tasks/{id}` with `Access-Control-Request-Method: PATCH`
- **THEN** the response is 204 naming the origin, the methods `GET, HEAD, POST, PUT, PATCH, DELETE`, the headers `Authorization, Content-Type, Idempotency-Key, If-Match` and a max age, and no handler runs

#### Scenario: The token's scope still decides
- **WHEN** a page on a listed origin sends `POST /api/v1/tasks` with a `read` token
- **THEN** the response is 403 `insufficient_scope` with `Access-Control-Allow-Origin`, so the page can read why, and nothing changes

#### Scenario: Origin not listed
- **WHEN** a page on `https://evil.example` sends a preflight, or a request with a token
- **THEN** no CORS headers are sent and the preflight answers 405, so the browser blocks the page

#### Scenario: Never with the session cookie
- **WHEN** a page on a listed origin sends a request that carries the session cookie and no bearer token
- **THEN** the response has no CORS headers, and a `POST`, `PUT`, `PATCH` or `DELETE` is refused with 403 `bad_origin` and nothing changes

#### Scenario: Sign-in stays same-origin
- **WHEN** a page on a listed origin sends a preflight for `/api/v1/auth/login`, `/api/v1/app/token`, `/api/v1/device/token`, `/dav/` or `/mcp`
- **THEN** it gets no CORS headers

#### Scenario: Invalid entry
- **WHEN** `OPENTODO_CORS_ORIGINS=https://dash.example.com/app` or `*` is set
- **THEN** the process exits non-zero with a message naming `OPENTODO_CORS_ORIGINS`

### Requirement: Retry-After on the sign-in and quick-add limits
When `POST /api/v1/auth/login` is refused because the client address used up its window of failed sign-ins, and when `POST /api/v1/quick-add/parse` is refused because the account sent more than 60 requests in a minute, the 429 `rate_limited` answer SHALL carry `Retry-After` with the whole seconds until that window ends, at least 1. Nothing else about the limits changes: no op is written, and limits stay server state that is never synced.

#### Scenario: Sign-in limit
- **WHEN** an address sends its 11th failed sign-in within a minute
- **THEN** the answer is 429 `rate_limited` with a `Retry-After` between 1 and 60 seconds

#### Scenario: Quick-add parse limit
- **WHEN** an account sends its 61st parse request within a minute
- **THEN** the answer is 429 `rate_limited` with a `Retry-After` between 1 and 60 seconds, and a request after that many seconds is parsed

### Requirement: Task creator in the REST API
Task JSON (lists, single reads, write responses) SHALL carry `created_by`, the account id of whoever created the task, null or absent when unknown. A task created through `POST /api/v1/tasks` SHALL record the caller. A create SHALL accept in `created_by` only null or the caller's own id, and a PATCH only the stored value, both ignored; any other value SHALL be refused with 400 `invalid_input` and nothing written. The occurrence and split routes SHALL refuse it in their changes.

#### Scenario: Created through the API
- **WHEN** a script POSTs `{"title": "Bread", "project_id": "<shared project>"}` with Ben's token
- **THEN** the response and every member's `GET /api/v1/tasks?project_id=<shared project>` carry `created_by` Ben's id

#### Scenario: Claiming another creator
- **WHEN** a script POSTs a task with `"created_by": "<another account>"`, or PATCHes an existing task's `created_by`
- **THEN** the response is 400 `invalid_input` and nothing is stored

#### Scenario: Anonymous request
- **WHEN** the same request is sent without credentials
- **THEN** the response is 401 `unauthorized`
