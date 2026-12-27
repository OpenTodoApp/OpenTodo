# audit-log Specification

## Purpose
Gives the owner a durable, queryable record of security-relevant events on the server, with strict limits on what the record may contain, owner-controlled retention, optional client address logging, and an export, without ever exposing task content.

## Requirements

### Requirement: Recorded events
The server SHALL record sign-in success and failure, sign-out, second-factor changes, passkey registration and removal, token creation and revocation, invitation creation, acceptance and revocation, role changes, security settings changes, data or audit exports, backup creation or restoration, each write tool call made with an `agent` token (`agent.write`), and every outgoing email as `email.sent` or `email.failed` with its kind and recipient address.

#### Scenario: Token creation is recorded
- **WHEN** a user creates an API token named "laptop script"
- **THEN** the log contains a `token.created` event with that user as actor, outcome `success`, and the token name and id in its details

#### Scenario: Task edits are not events
- **WHEN** a user creates, edits, completes or deletes tasks and projects from a device, the REST API or CalDAV
- **THEN** no audit event is recorded for those operations

#### Scenario: Assistant write is recorded without content
- **WHEN** an assistant with an `agent` token completes three tasks in one `complete_tasks` call
- **THEN** the log contains one `agent.write` event with the user as actor, outcome `success`, and details `tool`, `token_id`, `token_name` and `count: 3`, and no task title or other content

#### Scenario: Refused assistant write is recorded
- **WHEN** an assistant's write call is refused because the user's switch is off
- **THEN** the log contains an `agent.write` event with outcome `failure` and reason `writes_disabled_by_user`

#### Scenario: Sent email is recorded without its link
- **WHEN** an admin sends an invitation to bob@example.com by email
- **THEN** the log contains an `email.sent` event with the admin as actor, outcome `success`, details `email_kind: invitation` and `email: bob@example.com`, and neither the link nor the body

#### Scenario: Failed email is recorded
- **WHEN** a password reset message cannot be sent because the SMTP server rejected the credentials
- **THEN** the log contains an `email.failed` event with outcome `failure`, the account as target, no actor, and details `email_kind: password_reset` and `reason: auth`

#### Scenario: SMTP settings change is recorded
- **WHEN** the owner changes the SMTP host and password
- **THEN** the log contains `settings.changed` events for `smtp.host` with the old and new value and for `smtp.password` recording only that it was set, never the password

### Requirement: Event shape
Each event SHALL carry a time, name, outcome, the actor when known and the target when different. Events are never synced.

#### Scenario: Failed sign-in is recorded
- **WHEN** a sign-in fails because of a wrong password for an existing account
- **THEN** the log contains a `login.failed` event with outcome `failure`, the account as target, no actor, and the reason in its details

### Requirement: Content and privacy limits
An event's details SHALL be limited to an allow-list of identifiers and credential or setting names; no field of a task or project, no password, token secret, one-time code or recovery code SHALL ever be stored. The client address SHALL be recorded only when the owner has enabled address logging, and disabling it SHALL remove addresses from stored events. The user agent SHALL be stored truncated to 200 characters.

#### Scenario: Address logging off by default
- **WHEN** a fresh server records a sign-in
- **THEN** the event has no client address

#### Scenario: Owner enables then disables address logging
- **WHEN** the owner enables address logging, a sign-in is recorded, and the owner disables it again
- **THEN** the event recorded in between carried an address while logging was on and carries none after it was turned off

#### Scenario: Secret never stored
- **WHEN** a second-factor challenge fails with a wrong code
- **THEN** the recorded event contains the failure reason but not the submitted code

### Requirement: Owner access with filters
The owner SHALL read the log through `GET /api/v1/audit`, newest first, with optional filters on event name, actor, target, outcome and time range, and cursor-based pagination of at most 200 events per page. Members SHALL NOT read the full log. The log is fetched live; the client SHALL NOT cache it in browser storage, so it is unavailable offline.

#### Scenario: Filter by actor and range
- **WHEN** the owner requests events for one account within the last seven days
- **THEN** the response lists only matching events, newest first, with a cursor when more exist

#### Scenario: Member or anonymous access
- **WHEN** a member or an anonymous request reads `/api/v1/audit`
- **THEN** the response is a 403 `forbidden` error for the member and a 401 `unauthorized` error for the anonymous request

#### Scenario: Invalid filter
- **WHEN** the time range is malformed or the page size exceeds 200
- **THEN** the response is a 400 `invalid_input` error naming the parameter

### Requirement: Personal activity
Every signed-in user SHALL be able to read their own sign-in, sign-out, credential and token events through `GET /api/v1/me/activity`, limited to the last 90 days and 100 events, so they can notice access they did not perform. The response SHALL contain no events about other accounts.

#### Scenario: Member sees own sign-ins
- **WHEN** a member reads their activity after signing in from two browsers
- **THEN** both sign-in events are listed with time and truncated user agent, and no other account's events appear

#### Scenario: Anonymous request
- **WHEN** a request without credentials reads `/api/v1/me/activity`
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Retention and pruning
The owner SHALL set retention through `GET`/`PUT /api/v1/settings/audit` between 7 and 3650 days, default 90, and SHALL toggle address logging there. The server SHALL prune events at startup and, while it runs, within a minute of the first event in the log passing the retention; after the owner shortens the retention, the events it no longer covers SHALL be pruned within a minute. Pruning SHALL remove events from the start of the log in the order they were recorded and SHALL stop at the first event still within the retention, so the events kept form one unbroken run of the hash chain, and SHALL record, in the same transaction, the hash of the last event it removed as the chain's checkpoint. Retention is server configuration, not synced.

#### Scenario: Shorter retention prunes
- **WHEN** the owner lowers retention to 30 days while events older than that exist
- **THEN** those events are gone within a minute and the audit setting change itself is recorded

#### Scenario: Event passes the retention
- **WHEN** the oldest event in the log becomes older than the retention while the server runs
- **THEN** it is pruned within a minute, without waiting for an hourly pass

#### Scenario: Pruned log still verifies
- **WHEN** events older than the retention are pruned and the chain is verified afterwards
- **THEN** verification starts at the checkpoint and reports the kept events intact

#### Scenario: Invalid retention or wrong role
- **WHEN** retention is set to 3 days, or a member writes the settings
- **THEN** the response is a 400 `invalid_input` error for the value and a 403 `forbidden` error for the member

### Requirement: Export of the log
The owner SHALL download the log through `GET /api/v1/audit/export` as newline-delimited JSON with the same filters as the list, served as a download, and the export itself SHALL be recorded as an event. Each exported event SHALL carry its `hash`, and the last line SHALL be the chain head of the whole log, `{"chain": {"id", "hash"}}`, at or after every exported event whatever the filters, so the owner can keep it outside the server and compare a later export with it. The user data export at `/api/v1/export` SHALL NOT include audit events.

#### Scenario: Export is produced and recorded
- **WHEN** the owner exports the log
- **THEN** the response is a download with one JSON object per event, then the chain head line, and a new `audit.exported` event appears in the log

#### Scenario: Member or anonymous export
- **WHEN** a member or an anonymous request calls the export route
- **THEN** the response is a 403 `forbidden` error for the member and a 401 `unauthorized` error for the anonymous request

### Requirement: Append-only record
There SHALL be no API to modify or delete individual events; pruning by retention and address scrubbing are the only removals. Events that describe a state change SHALL be stored in the same transaction as that change, so a change without its event or an event without its change cannot exist. Each event SHALL store a hash of the previous event's hash and of its own content (everything but the client address), written in the transaction that stores the event, so that changing, removing or reordering a stored event is detectable. Events recorded before the server had the chain have no hash and are not covered. The log SHALL live in the data directory and be included in any backup of it.

#### Scenario: No deletion route
- **WHEN** any client sends a delete or patch for an audit event
- **THEN** the response is a 404 `not_found` error and the event remains

#### Scenario: Atomic with the change
- **WHEN** an API token creation fails after the token row was written but before the response
- **THEN** either both the token and its event exist or neither does

#### Scenario: Address scrubbing keeps the chain
- **WHEN** the owner turns address logging off and every stored address is erased
- **THEN** the chain still verifies

### Requirement: Audit surfaces in Settings
Settings SHALL show the owner an Audit log card and every user a Recent activity card. The Audit log card SHALL show its events as a compact list, newest first, one line per event: an icon for the kind, the event in words ("Signed in", "Token created", "Sign-in failed"), the account, the time (relative today, then the date), and the client in muted text; details open in place when the line is activated. Its filters (event, account, outcome, period) SHALL sit in one row from 768 px and behind a "Filters" disclosure below it, with the active filters named as removable chips, and Export SHALL be an action in the card header that downloads with the current filters. The retention and address-logging settings SHALL be their own "Audit settings" card under it. The Recent activity card SHALL group events by day ("Today", "Yesterday", then the date), one line each (what, the browser and system, the time), SHALL fold repeated sign-ins from the same browser on the same day into one line with a count, SHALL show at most ten lines with "Show all" for the rest of the 90 days, and SHALL name a failed or unusual event in the warning tone. Both SHALL be keyboard reachable, SHALL show an offline notice instead of stale data when the network is unavailable, and SHALL keep nothing in browser storage.

#### Scenario: Owner filters and exports
- **WHEN** the owner filters by `login.failed` in the last day and chooses export
- **THEN** the table shows only those events and the download carries the same filter

#### Scenario: Offline panel
- **WHEN** either panel is opened without a network connection
- **THEN** it shows that the log needs a connection and displays no events

#### Scenario: Compact recent activity
- **WHEN** a user signed in four times today from the same Chrome on Linux and created a token yesterday
- **THEN** Recent activity shows "Today: Signed in ×4 · Chrome on Linux" and "Yesterday: Token created", each on one line

#### Scenario: Filters on a phone
- **WHEN** the owner opens the Audit log at 390 px and filters by "Sign-in failed"
- **THEN** the filters sit behind "Filters", the active filter shows as a chip that removes it, and the list shows only failed sign-ins

### Requirement: Project invite link events
The server SHALL record `project_invite.created`, `project_invite.revoked` and `project_invite.accepted` with the acting account, the link id, the project id, the role and the bound email, in the transaction of the change. The secret and the project name SHALL never be recorded.

#### Scenario: Link accepted
- **WHEN** Bob joins a project through a link Alice created
- **THEN** the log contains `project_invite.accepted` with Bob as actor and the link id, project id and role in its details

#### Scenario: Link created
- **WHEN** Alice creates a project link
- **THEN** the log contains `project_invite.created` with Alice as actor and no secret or link in its details

### Requirement: Calendar feed URL events
The server SHALL record `calendar_feed.created`, `calendar_feed.rotated` and `calendar_feed.revoked` with the acting account, in the transaction of the change, and SHALL list them in the user's own activity. The feed secret, its URL and the URLs of calendar subscriptions SHALL never be recorded.

#### Scenario: Feed created
- **WHEN** a user creates their task feed URL
- **THEN** the log contains `calendar_feed.created` with the user as actor and no secret or URL in its details

#### Scenario: Rotation visible to the user
- **WHEN** a user rotates the feed and later reads `GET /api/v1/me/activity`
- **THEN** the `calendar_feed.rotated` event is listed with its time

#### Scenario: Subscriptions are not audited
- **WHEN** a user adds or deletes a calendar subscription
- **THEN** no audit event is recorded, as for webhooks

### Requirement: Public link events
The server SHALL record `public_link.created` and `public_link.revoked` with the acting account, the link id, the project id and the link's rights, in the transaction of the change. The secret, the link's name and the project name SHALL never be recorded. Ticks through a link are task edits and SHALL NOT be recorded, like every other task edit.

#### Scenario: Link created
- **WHEN** Alice creates a tick link for a project
- **THEN** the log contains `public_link.created` with Alice as actor and `public_link_id`, `shared_project_id` and `link_rights: tick` in its details, and no secret, name or link

#### Scenario: Link revoked
- **WHEN** an admin revokes that link
- **THEN** the log contains `public_link.revoked` with the admin as actor and the link id and project id in its details

#### Scenario: Tick is not an event
- **WHEN** a guest completes ten tasks through the link
- **THEN** no audit event is recorded for them

### Requirement: Issue connection events
The server SHALL record `issue_connection.created`, `issue_connection.updated` and `issue_connection.deleted` with the acting account and the connection id and provider in the details, in the transaction of the change, and SHALL list them in the user's own activity. An update SHALL name the setting that changed and never a value. Tokens, hosts, filters, issue titles and bodies SHALL never be recorded. Polls and the tasks they write SHALL NOT be audited.

#### Scenario: Connection created
- **WHEN** a user creates an issue connection
- **THEN** the log contains `issue_connection.created` with the user as actor, the connection id and `github` or `gitlab` in its details, and no host or token

#### Scenario: Token replaced
- **WHEN** a user replaces a connection's token
- **THEN** the log contains `issue_connection.updated` with `setting: token` and no value, and the user sees it in `GET /api/v1/me/activity`

#### Scenario: Settings named
- **WHEN** a user changes a connection's host, filter, project, label mapping, interval, name or enabled flag
- **THEN** one `issue_connection.updated` event names each changed setting (`host`, `filter`, `project`, `labels`, `interval`, `name`, `enabled`) without its value

#### Scenario: Polls are not events
- **WHEN** a poll creates, completes or renames tasks
- **THEN** no audit event is recorded

### Requirement: Device relay events
The server SHALL record `relay.enabled` and `relay.disabled` with the acting account, the device id and the device's label, in the transaction of the change; `relay.disabled` SHALL also name the reason (`user`, `locked`, `signed_out`, `encryption_off`). Relayed calls SHALL NOT be recorded as relay events; relayed writes are recorded as `agent.write` like every assistant write, with counts only. No relayed value, tool argument or result SHALL ever appear in the log.

#### Scenario: Turned on
- **WHEN** a user opts in their laptop to answer AI connectors
- **THEN** the log contains `relay.enabled` with the user as actor and the laptop's device id and label

#### Scenario: Ended by locking
- **WHEN** the user locks that laptop
- **THEN** the log contains `relay.disabled` with reason `locked`

#### Scenario: Relayed write
- **WHEN** an assistant creates two tasks through the relay
- **THEN** the log contains one `agent.write` with a count of 2 and no title

### Requirement: Project assistant access events
The server SHALL record `project.agent_access` whenever a project's "Keep away from AI assistants" switch changes, in the transaction of the change, with the acting account as actor, the project id and the values before and after (`allowed` or `kept_away`) in its details. The project's name and content SHALL never be recorded. Reads refused because of the switch SHALL NOT be recorded; a refused assistant write stays an `agent.write` failure as today.

#### Scenario: Switch turned on
- **WHEN** Alice, admin of the shared project "Client X", switches on "Keep away from AI assistants"
- **THEN** the log contains `project.agent_access` with Alice as actor, the project id, `from: allowed` and `to: kept_away`, and no project name

#### Scenario: No event without a change
- **WHEN** the switch is set to the value it already has
- **THEN** no event is recorded

#### Scenario: Refused read is not an event
- **WHEN** an assistant calls `get_task` on a task of a project kept away from assistants
- **THEN** the result is `not_found` and nothing is added to the audit log

### Requirement: Profile events
Changing one's name, requesting and confirming an email change, and setting or removing a profile picture SHALL be recorded as `account.name_changed`, `account.email_change_requested`, `account.email_changed` and `account.avatar_changed`, naming the account and the device's client, never the old or new name, email or picture. They SHALL appear in the user's Recent activity and the owner's audit log like other account events.

#### Scenario: Email change recorded
- **WHEN** a user confirms a new email address
- **THEN** the audit log holds `account.email_change_requested` and `account.email_changed` for that account, and neither event contains either address

### Requirement: Calendar connection events
The server SHALL record `calendar_connection.created`, `calendar_connection.updated` and `calendar_connection.deleted` with the acting account and the connection id and provider (`caldav` or `google`) in the details, and SHALL list them in the user's own activity. An update SHALL name the setting that changed (`password`, `calendars`, `name`, `enabled`, `options`, `reconnected`) and never a value. Server addresses, usernames, passwords, tokens, calendar names and event content SHALL never be recorded. Sync cycles and the task changes they make SHALL NOT be audited.

#### Scenario: Connection created
- **WHEN** a user connects a calendar account
- **THEN** the log contains `calendar_connection.created` with the user as actor, the connection id and the provider, and no address, username or password

#### Scenario: Password replaced
- **WHEN** a user enters a new app password for a connection
- **THEN** the log contains `calendar_connection.updated` with `setting: password` and no value

#### Scenario: Cycles are not events
- **WHEN** a sync cycle moves tasks
- **THEN** no audit event is recorded

### Requirement: Membership invitation events
The server SHALL record `member_invitation.created` when an add by email becomes an invitation, `member_invitation.accepted` and `member_invitation.declined` when the invitee answers, and `member_invitation.cancelled` when an owner or admin cancels one, each with the invitation id, the project or workspace id and the role, the acting account as actor and the other account as target when there is one. An invitation for an address without an account SHALL be recorded without a target. An accepted invitation SHALL also be recorded as `project.member_added` or `workspace.member_added` with the inviter as actor. The invited address, the project name and the workspace name SHALL never be recorded.

#### Scenario: Invitation created
- **WHEN** Alice adds the address of Dan, with whom she shares nothing, to a project
- **THEN** the log contains `member_invitation.created` with Alice as actor, Dan as target, and the invitation id, project id and role in its details, and no address or name

#### Scenario: Invitation accepted
- **WHEN** Dan accepts Alice's invitation
- **THEN** the log contains `member_invitation.accepted` with Dan as actor and Alice as target, and `project.member_added` with Alice as actor and Dan as target

#### Scenario: Unknown address
- **WHEN** Alice adds an address without an account
- **THEN** the log contains `member_invitation.created` with Alice as actor and no target

### Requirement: MCP OAuth refresh reuse event

The server SHALL record `mcp_oauth.refresh_reused` with outcome `failure`, the person whose grant it was as actor and `oauth_client_id` in its details when a refresh token that a grant had already exchanged is presented again and the grant is revoked. The event SHALL NOT carry any token, code or secret. Settings SHALL show it in the audit log and in the person's recent activity with a translated label, and the owner SHALL be able to filter by it. It is server state, recorded online; offline behaviour and convergence are unaffected.

#### Scenario: Reuse is recorded without the token

- **WHEN** a grant is revoked because its used refresh token came back
- **THEN** the log contains one `mcp_oauth.refresh_reused` event with outcome `failure`, the person as actor and the client id, and no token value

#### Scenario: Only the owner reads it

- **WHEN** a member who is not the owner requests the server's audit log
- **THEN** the request is refused as for every other audit event

### Requirement: Hash chain verification
The server SHALL verify the audit log's hash chain at startup and at most hourly while events are recorded, and SHALL log the first broken link at error level without stopping or changing the log. The owner SHALL verify it on demand through `GET /api/v1/audit/verify`, which answers 200 with `{ok, checked, uncovered, checkpoint, head, break}` whether or not the chain holds; `break` is null or the first event whose hash does not follow, with reason `missing_hash` or `mismatch`. `ot audit verify` SHALL print the result and exit 1 with `audit_chain_broken` when the chain is broken. The check reads only server state; nothing is synced, so devices, offline use and convergence are unaffected.

#### Scenario: Intact chain
- **WHEN** the owner verifies a log nobody changed outside OpenTodo
- **THEN** the answer has `ok: true`, the number of events checked and the head's id and hash

#### Scenario: Edited event
- **WHEN** an event in the middle of the log was changed directly in the database
- **THEN** the answer has `ok: false` and `break` names that event with reason `mismatch`

#### Scenario: Deleted or reordered events
- **WHEN** an event was deleted from the middle of the log, or two events swapped places
- **THEN** `break` names the first event after the gap, or the first moved event

#### Scenario: Fresh database
- **WHEN** the owner verifies on a new server
- **THEN** the answer has `ok: true` and every event recorded so far checked

#### Scenario: Member or anonymous verification
- **WHEN** a member or an anonymous request calls the verify route
- **THEN** the response is a 403 `forbidden` error for the member and a 401 `unauthorized` error for the anonymous request

#### Scenario: Broken chain at startup
- **WHEN** the server starts on a database whose audit log was edited
- **THEN** it logs the first broken event at error level and keeps running

### Requirement: Request form link events
The server SHALL record `form_link.created` and `form_link.revoked` with the acting account, the link id, the form id and the desk's project id, in the transaction of the change. A link replaced by a new one SHALL be recorded as revoked by the account that created the new one. The secret, the form's name and its fields SHALL never be recorded. Submissions through a link are request creations and SHALL NOT be recorded, like every other task write.

#### Scenario: Link created
- **WHEN** the desk's owner creates a link for the form "Hardware problem"
- **THEN** the log contains `form_link.created` with the owner as actor and `form_link_id`, `link_form_id` and `shared_project_id` in its details, and no secret, name or link

#### Scenario: Link replaced
- **WHEN** an admin creates a new link for a form that has one
- **THEN** the log contains `form_link.revoked` for the old link and `form_link.created` for the new one, both with the admin as actor

#### Scenario: Link revoked
- **WHEN** an admin revokes a form's link
- **THEN** the log contains `form_link.revoked` with the admin as actor and the link, form and project ids in its details

### Requirement: Routine address events
The server SHALL record `routine_hook.created`, `routine_hook.rotated` and `routine_hook.removed` with the acting account and the routine as target when a routine's address is made, replaced or removed, and SHALL list them in the user's own activity. The address's secret and its URL SHALL never be recorded. Calls to the address are not audit events; they are the routine's runs.

#### Scenario: Address replaced
- **WHEN** a user replaces the address of the routine "Steps done"
- **THEN** their activity lists `routine_hook.rotated` with its time, and no event holds the secret

#### Scenario: Activity requires authentication
- **WHEN** a request without credentials reads `GET /api/v1/me/activity`
- **THEN** the response is 401 `unauthorized`
