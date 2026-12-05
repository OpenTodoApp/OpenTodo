## ADDED Requirements

### Requirement: The portal credential reaches only the portal
A portal session SHALL be accepted only by routes declared with the portal policy, all under `/api/v1/portal/`. Every other route, including sync, the op log, the REST collections, export, attachments, live updates, MCP and its authorisation, CalDAV, the app sign-in exchange, the assistant and Settings, SHALL answer a portal session cookie, or a portal secret sent as a bearer token or as the account session cookie, with 401 and change nothing. Portal routes SHALL answer every account session and API token, of any scope, with 401, and SHALL ignore an `Authorization` header by answering 401. Public routes SHALL answer the same with or without a portal cookie. A test SHALL walk the server's route table and check both directions for every registered route, so a route added later is covered without editing the test.

#### Scenario: Client on the sync route
- **WHEN** a signed-in client's browser POSTs to `/api/v1/sync` with the portal cookie
- **THEN** the answer is 401 and no operation is read or written

#### Scenario: Portal secret as a bearer token
- **WHEN** a script sends a portal session secret as `Authorization: Bearer` to `GET /api/v1/tasks`, `GET /api/v1/export` or `/mcp`
- **THEN** each answers 401

#### Scenario: Member on a portal route
- **WHEN** a member with a session or a full API token calls `GET /api/v1/portal/requests`
- **THEN** the answer is 401 and no client's data is returned

#### Scenario: New route covered
- **WHEN** a developer registers a new route without the portal policy
- **THEN** the separation test calls it with a portal credential and fails if the answer is anything but 401

### Requirement: The requests a client sees
`GET /api/v1/portal/requests` SHALL list the client's requests: those linked to the client, not deleted, still requests, in a project that is still a desk, in a desk the client may use now, of an account without end-to-end encryption. Each SHALL show its title, status, desk and last update. Any other request id SHALL answer 404 `not_found`, the same for a request that exists and one that doesn't. The portal is online only: it SHALL read from the server on each visit and on focus, and SHALL write nothing on the device.

#### Scenario: Only my requests
- **WHEN** Ana and Ben are clients of "Support" with two requests each and Ana opens her portal
- **THEN** she sees her two requests, and `GET /api/v1/portal/requests/{id}` with one of Ben's ids answers 404

#### Scenario: Moved out of the desk
- **WHEN** a member moves Ana's request to a project that is not a desk
- **THEN** it disappears from Ana's portal

#### Scenario: Unauthenticated
- **WHEN** a request without a portal session calls `GET /api/v1/portal/requests`
- **THEN** the answer is 401

### Requirement: What a client sees of a request
`GET /api/v1/portal/requests/{id}` SHALL answer only a server-built allow-list: the id, title, description, status in words (an unknown status reads as open), creation time, last update, the desk's and form's names, the public comments with their authors' display names or the client's or guest's name, and the public files. A public file SHALL be an attachment with `visibility` `public`, or one on a public comment. Last update SHALL be the latest of creation, a public comment, a public file and a change of status or completion, never of any other change. Internal comments, labels, section, assignee, priority, custom fields, estimates, time entries, billing, due, deadline, start, recurrence, subtasks, link attachments, place, history, reactions, the requester's email, other requesters and other clients SHALL never be sent. A field added to tasks later SHALL stay out until this requirement names it. Every path that serves a client (the list, the request, the file route, the emails and the client export) SHALL have a test that an internal note, an internal file, a label and a custom field never appear in it.

#### Scenario: Internal note stays internal
- **WHEN** an agent writes an internal note and relabels Ana's request, and Ana reloads it
- **THEN** she sees neither, and its last update is unchanged

#### Scenario: Public reply
- **WHEN** an agent replies to the requester on Ana's request
- **THEN** Ana sees the reply with the agent's display name, and the last update is the reply's time

#### Scenario: Internal file
- **WHEN** a member attaches an invoice to Ana's request without a reply
- **THEN** Ana's request shows no file, and `GET /api/v1/portal/requests/{id}/files/{fileId}` for it answers 404

### Requirement: Opening a request from the portal
The portal SHALL offer the forms with `portal` set of the desks the client may use. A form's `portal` field SHALL be an additive op field, off by default, written only by the desk's owner and admins, offline first and converging by last-writer-wins. `POST /api/v1/portal/requests` SHALL validate the fields as a form submission does, take the requester's name and email from the client (not from the body), accept at most 3 files of at most 10 MB each from the form's allow-list when the form allows files, and create the request through the same path as an API write: operations authored by the desk's owner with device `portal:<client-id>`, `origin` `form`, `request_status` `new` and the form's presets, counted in the form's daily cap. It SHALL link the request to the client and SHALL NOT publish a request page. Members' devices SHALL receive the request on their next sync. `portal:` device ids SHALL be reserved like `form:` ones.

#### Scenario: New request
- **WHEN** Ana opens "New request", picks the form "Hardware problem" of "Support" and submits "Printer shows E04"
- **THEN** "Support" has a new request with Ana as requester and status `new`, and it is first in her portal

#### Scenario: Form not in the portal
- **WHEN** Ana posts to `POST /api/v1/portal/requests` naming a form without `portal`, or a form of a desk she may not use
- **THEN** the answer is 404 `not_found` and nothing is created

#### Scenario: Missing title
- **WHEN** Ana submits a portal form without a title
- **THEN** the answer is 400 naming the title and nothing is created

### Requirement: Replying and closing in the portal
On their request, a client SHALL reply through `POST /api/v1/portal/requests/{id}/replies` with text and at most 3 files, written as a public comment carrying the client's name and public attachments on it, and SHALL close the request through `POST /api/v1/portal/requests/{id}/close`, which writes `request_status` `closed` and completes it. A reply SHALL move the status as a requester's reply does in `service-desks`. Each write SHALL be operations of device `portal:<client-id>` authored by the desk's owner, converging by last-writer-wins with the team's concurrent edits. A reply SHALL be limited to 30 an hour per client, and uploads to 200 MB a day per client, counted toward the desk owner's storage quota.

#### Scenario: Client replies while waiting
- **WHEN** Ana's request is `waiting` and she replies with a photo
- **THEN** the request is `open`, the team sees her reply and the photo as public, and the assignee is notified

#### Scenario: Close and an agent's concurrent change
- **WHEN** Ana closes her request while an offline agent sets it to `waiting`, and the agent syncs later
- **THEN** every device and the portal end with the same one of the two statuses

#### Scenario: Not my request
- **WHEN** Ana posts a reply to Ben's request id
- **THEN** the answer is 404 `not_found` and nothing is written

### Requirement: Client notification preferences
A client SHALL choose in the portal whether to receive email for a request received, a reply and a resolved request; reply and resolved SHALL be on by default, and received off for requests opened in the portal. For a request linked to a client, the request emails SHALL go to the client's address, not the requester field, SHALL carry the portal link to that request instead of the request page link, and SHALL follow the client's choices.

#### Scenario: Reply notification
- **WHEN** an agent replies publicly to Ana's linked request
- **THEN** Ana gets a `request_reply` message whose link opens the request in her portal

#### Scenario: Turned off
- **WHEN** Ana turned reply emails off and an agent replies
- **THEN** no message is sent and the reply is in her portal

### Requirement: The portal page
`/portal` SHALL be a page of its own, loaded outside the app's first load, with one row of chrome (the server's name, "New request" and the account menu), the list of the client's requests, a request view with the public conversation, files, a reply composer and Close, and a settings view (name, password, language, notifications, export, sign out). It SHALL work at 360 px without horizontal scrolling, fully by keyboard, in light and dark, in the client's language among the app's languages, and SHALL not be indexed.

#### Scenario: Phone
- **WHEN** a client opens `/portal` on a 360 px wide phone
- **THEN** the list, a request and the composer are usable without horizontal scrolling
