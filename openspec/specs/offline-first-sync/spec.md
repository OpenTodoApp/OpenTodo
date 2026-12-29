# offline-first-sync Specification

## Purpose
Guarantees that the client works without a network, that every edit is captured as an operation, and that all of a user's devices converge on the same state after exchanging operations with the server.

## Requirements

### Requirement: Local store is the source of truth
The client SHALL keep a complete copy of the user's projects and tasks in browser storage and SHALL render every view from that copy. Edits SHALL be applied to the local copy before any network activity. A visible Android app opening ordinary local content with a matching stored owner and no known enrolment restriction SHALL start from its local copy while the first status read is still pending, subject to the same encryption and unlock checks as offline. Otherwise, when a device that holds a signed-in account gets no answer to its first status read at start, it SHALL open its local copy after about two seconds. In both cases sync and relay SHALL wait for the server's answer or a failure, and the answer SHALL then apply as it would have on time (another account's session clears the copy, a signed-out session shows the sign-in screen). An unanswered request that fails counts as offline. If applying a received status fails, the client SHALL keep sync stopped and offer a retry. Edits made meanwhile are queued like offline edits, and convergence is unchanged.

#### Scenario: Edit with no network
- **WHEN** the device is offline and the user creates, edits, completes or deletes tasks
- **THEN** every change is visible immediately and survives a page reload

#### Scenario: App loads offline
- **WHEN** the installed app is opened with no network after at least one successful sign-in
- **THEN** it opens to the user's tasks without an error page

#### Scenario: Server does not answer at start
- **WHEN** a browser is opened on a device that holds a signed-in account and the server does not answer the status read
- **THEN** the device's copy opens after about two seconds, and sync starts only once the server answers or the request fails

#### Scenario: Returning to Android on a slow connection
- **WHEN** the visible Android app recognizes the local owner and the server has yet to answer
- **THEN** local content opens as soon as the local checks finish and no sync or relay starts while waiting

#### Scenario: Status supersedes the local account
- **WHEN** the status returns during or after the local read with a different account, a restricted session or a sign-out
- **THEN** the normal account change, enrolment or sign-in flow wins and a late local read cannot restore the old session

#### Scenario: Local data is protected
- **WHEN** the Android shell opens with a missing or mismatched owner, a known enrolment restriction or an encrypted account without its key
- **THEN** the early start cannot reveal the local tasks

#### Scenario: Applying a different account fails
- **WHEN** a different account answers and the device cannot clear the previous account
- **THEN** the previous copy closes and neither sync nor relay starts

#### Scenario: An account changes while the previous answer is being applied
- **WHEN** another status check begins while a previous answer is preparing the local account
- **THEN** the earlier answer cannot reopen a signed-out session or start sync, and a failed recheck cannot confirm the previous account

### Requirement: Field-level operations
Every change SHALL be expressed as operations that each set one field of one entity and carry a unique id, a timestamp in milliseconds from a monotonic hybrid clock, and the id of the device that produced it. The server SHALL validate entity, field and value type against a published schema and SHALL reject a batch containing an invalid operation. For a device that announces the feature `invalid_ops`, the server SHALL instead refuse each operation that fails validation, or names a device only the server may write, alone in `rejected`, with reason `unknown_field` when it names an entity or field the server does not know and reason `invalid` otherwise, SHALL send back the server's value of each field refused as `invalid` as for any refused operation (except to a request limited to workspaces), and SHALL apply and answer the rest of the request as usual. This replaces every whole-batch `invalid_op` refusal of the sync exchange for such a device, except a batch over the size limit.

#### Scenario: Invalid operation in a batch
- **WHEN** a sync request without the feature `invalid_ops` contains an operation for an unknown field
- **THEN** the whole request is refused with a 400 `invalid_op` error and no operation from it is stored

#### Scenario: Invalid operation from a device that handles it
- **WHEN** a sync request with the feature `invalid_ops` contains an operation for an unknown field, one with the device `server`, and a valid one
- **THEN** the answer is 200, the first is in `rejected` with reason `unknown_field` and the second with reason `invalid`, and the valid one is stored

### Requirement: Convergence by last-writer-wins per field
For each field, the value with the greatest timestamp SHALL win; equal timestamps SHALL be broken by comparing device ids. The same rule SHALL run on the server and on every client, so the resulting state depends only on the set of operations seen, not on their order of arrival.

#### Scenario: Concurrent edits of different fields
- **WHEN** device A changes a task's title offline while device B changes its priority offline, and both sync
- **THEN** both devices show the new title and the new priority

#### Scenario: Concurrent edits of the same field
- **WHEN** two devices change the same title offline and both sync
- **THEN** every device shows the title written with the greater timestamp, and the outcome is identical whichever device synced first

#### Scenario: Stale operation arrives late
- **WHEN** an operation older than the current value of a field is delivered after a newer one
- **THEN** the field keeps the newer value

### Requirement: Idempotent delivery
The server SHALL ignore an operation whose id it has already stored, and the client SHALL apply the same operation twice without changing state, so retries after a lost response are safe.

#### Scenario: Retry after lost response
- **WHEN** a client resends a batch because it never received the response
- **THEN** the server reports them as duplicates and the state is identical to a single delivery

### Requirement: Sync exchange
A single request SHALL push the client's pending operations and pull operations recorded after the client's cursor, excluding those authored by the requesting device. The response SHALL include the new cursor, whether more remain, the server time, the refused operations with reasons, the caller's project memberships, and the caller's workspaces with their members and groups. The client SHALL exchange until the outbox is empty and nothing remains, treating added response fields as optional, and SHALL replace its cached workspace directory with the response's on every exchange.

#### Scenario: New device catches up
- **WHEN** a device with an empty cursor syncs
- **THEN** it receives every operation ever recorded for the user's own data and for every project shared with the user, including those created through the REST API, and ends with the same tasks and projects as the other devices, partitioned into the same workspaces

#### Scenario: Offline edits upload on reconnect
- **WHEN** a device made edits offline and the network returns
- **THEN** the pending operations are uploaded without user action and other devices receive them on their next exchange

#### Scenario: Newly shared project catches up behind an existing cursor
- **WHEN** a device whose cursor is already past a project's history becomes a member of that project and syncs
- **THEN** the exchange delivers that project's full history before newer operations, reporting that more remain until the history is complete, and the device's single cursor keeps advancing monotonically

#### Scenario: Refused operations do not block the outbox
- **WHEN** a pushed batch contains an operation the caller is not allowed to make
- **THEN** the response is 200, the allowed operations are applied, the refused one is listed with its id and reason, and the device removes it from the outbox instead of retrying it

#### Scenario: Workspace directory in the response
- **WHEN** a member of "Family" syncs after a group there gained a member
- **THEN** the response's workspaces carry Family with the new group member, the device replaces its cached copy, and a client from before this change ignores the field and syncs as before

#### Scenario: Left a workspace
- **WHEN** a device of a user who was removed from "Family" syncs
- **THEN** the response no longer lists Family, the device drops it from its cache and switcher, and the projects of Family the user had through grants are purged as for a removed project member

### Requirement: Sync triggers and status
The client SHALL sync shortly after each local edit, except that a note document saved while typing is sent after the note's push cadence (`rich-text-editing` "Note push cadence": 3 seconds after the last save, at once when the editor is left, and at least every 60 seconds), when the network comes back, when the tab becomes visible, when the server signals that new operations are available, and periodically while open. Any exchange SHALL carry every pending change, note documents included. It SHALL show whether it is synced, syncing, offline (with the count of pending changes), signed out, or in error, SHALL show whether live updates are connected (in Settings → Data while sync is healthy, since the sidebar then shows nothing), and SHALL let the user trigger a sync manually. Offline, every pending change SHALL stay on the device until the next successful exchange, and convergence SHALL not depend on when a change is sent.

#### Scenario: Status while offline
- **WHEN** the device is offline with unsent edits
- **THEN** the indicator shows offline with the number of pending changes

#### Scenario: Remote change arrives promptly
- **WHEN** device A is signed in with live updates connected and device B (or an API client) records an operation for the same user
- **THEN** device A runs a sync exchange within two seconds without user action and shows the change

#### Scenario: Live state visible in Settings
- **WHEN** the live channel is connected, and later when it is disconnected
- **THEN** Settings → Data distinguishes the two states, and in the disconnected state syncing still happens on the periodic timer

#### Scenario: Note typing waits for a pause
- **WHEN** the user types in a note with one-second pauses and changes nothing else
- **THEN** no exchange runs for the note until a 3-second pause, the editor leaves focus, or 60 seconds pass, and Settings → Data shows the change as pending meanwhile

### Requirement: Clock safety
Timestamps SHALL be strictly increasing per device even if the system clock moves backwards. An operation stamped more than five minutes ahead of the server's clock SHALL NOT be stored with that timestamp, so a wrong clock cannot make a field unchangeable: a device that announces the `clock_skew` feature SHALL get it refused with reason `clock_skew` and the server's time, SHALL correct its clock and SHALL send the same change again with a new timestamp, so the edit is kept; for a device that does not announce it, the server SHALL clamp the timestamp to five minutes ahead of its clock. The client SHALL follow the server's clock while the skew exceeds two seconds, SHALL drop its correction once its clock is right again, and SHALL bring a stored clock seed more than five minutes ahead of the server back to server time. Every operation a device or the `ot vault` receives SHALL move its clock to at least that operation's timestamp, and the stored seed with it, so its next change is stamped after every value it has seen even when its clock runs behind the writer's.

#### Scenario: Device clock far in the future
- **WHEN** a device with a clock one hour ahead syncs an edit
- **THEN** the stored timestamp is at most five minutes ahead of server time and later edits from correctly set devices can still win

#### Scenario: Fast device converges
- **WHEN** a device whose clock runs one hour fast edits a task title, syncs, and a correctly set device edits the same title a minute later
- **THEN** the first device's edit is stored after its clock was corrected, the later edit wins on the server and on both devices, and the first device's next edit still wins

#### Scenario: Older client keeps clamping
- **WHEN** a client that does not announce the `clock_skew` feature sends an op stamped an hour ahead
- **THEN** the op is stored with a timestamp five minutes ahead of server time and is not reported as refused

#### Scenario: Slow device edits after receiving a newer value
- **WHEN** a device whose clock runs a second behind receives a title another device stamped by its own clock, and then edits the title
- **THEN** its edit is stamped after the received one and wins on the server and on both devices

#### Scenario: Encrypt-on-sight beats the plaintext it replaces
- **WHEN** an encrypted account's device receives a plaintext value stamped a second ahead of its clock and re-encrypts it on sight
- **THEN** the encrypted rewrite is stamped after the plaintext op and is the server's current value

### Requirement: Per-user isolation
Operations SHALL be stored and served per scope: a user's personal scope holds their Inbox, unshared projects and the tasks in them, and each shared project is its own scope. A user SHALL receive operations only from their personal scope and from the scopes of projects they are currently a member of, and SHALL be able to affect only those scopes, within their role. No user SHALL receive or affect any other scope.

#### Scenario: Two accounts on one server
- **WHEN** two users who share nothing sync against the same server
- **THEN** each receives only their own operations

#### Scenario: Shared and personal data side by side
- **WHEN** Alice and Bob share one project and each also has personal projects, and both sync
- **THEN** each receives the shared project's operations plus their own, and neither receives anything from the other's personal projects

#### Scenario: Former member
- **WHEN** Bob has been removed from a shared project and syncs
- **THEN** he receives no further operations of that project, and operations he submits for it are refused

### Requirement: Live update channel
The server SHALL offer an authenticated, long-lived event stream per device at `GET /api/v1/sync/events` that accepts the same session cookie or bearer token as every other API route and emits a wake-up event whenever operations for the authenticated user are recorded. The stream SHALL carry no stored data of its own: if it is unavailable or offline, nothing is lost, because every change is still delivered by the sync exchange and convergence is unchanged.

#### Scenario: Authenticated subscription
- **WHEN** a signed-in device opens the stream and another device later records operations for the same user
- **THEN** the stream stays open and delivers a wake-up event for those operations

#### Scenario: Unauthenticated request
- **WHEN** a request to the stream carries no valid session or token
- **THEN** the response is 401 with the error envelope and code `unauthorized`, and no stream is opened

#### Scenario: Missing device identifier
- **WHEN** a request to the stream omits the device identifier
- **THEN** the response is 400 with the error envelope and code `bad_request`

### Requirement: Wake-up carries no operation content
A wake-up event SHALL contain at most the server's latest operation cursor; it SHALL never include operation values, field names, entity ids or any task or project content. The client SHALL obtain changes only through the sync exchange after a wake-up. This keeps the stream safe to log and proxy and keeps the op log the single source of truth both online and offline.

#### Scenario: Inspecting the stream
- **WHEN** a wake-up event is captured on the wire
- **THEN** it contains no entity id, field name or value, and the client's local store changes only after the following sync exchange

#### Scenario: Cursor already reached
- **WHEN** a wake-up names a cursor the device has already stored
- **THEN** the device skips the exchange

### Requirement: Originating device is not woken
Operations recorded by a device SHALL NOT produce a wake-up on that same device's stream, while operations recorded through the REST API or by any other device SHALL wake every other connected device of the user. Offline devices simply receive nothing and catch up on reconnect; convergence does not depend on wake-ups.

#### Scenario: Own edit
- **WHEN** a device pushes its own operations in a sync exchange
- **THEN** that device receives no wake-up for them and does not start another exchange

#### Scenario: API write
- **WHEN** a script creates a task through the REST API
- **THEN** every connected device of that user receives a wake-up

### Requirement: Channel lifecycle and reconnection
The client SHALL open the channel after sign-in and close it on sign-out. When the stream drops, the client SHALL reconnect with exponential backoff starting near one second, capped at thirty seconds, with jitter, and SHALL run a sync exchange immediately after every successful (re)connection so events missed while disconnected are covered. While offline the client SHALL not attempt to connect; it resumes when the network returns.

#### Scenario: Server restart
- **WHEN** the server restarts while a device has the stream open
- **THEN** the device reconnects within the backoff window without user action, syncs once on reconnect, and the indicator returns to the connected state

#### Scenario: Edit made during the outage
- **WHEN** another device records an operation while this device's stream is down, and the stream later reconnects
- **THEN** the operation is received in the exchange that follows the reconnection

#### Scenario: Sign-out
- **WHEN** the user signs out
- **THEN** the stream is closed and no reconnection is attempted until the next sign-in

### Requirement: Polling remains the fallback
Periodic syncing SHALL continue whenever the channel is not connected, at the existing interval. While the channel is connected the client MAY lengthen the periodic interval, but SHALL still sync at least every five minutes, so a missed event can never leave devices divergent for long. A client that never opens the channel SHALL keep working exactly as before.

#### Scenario: Stream blocked by the network
- **WHEN** a proxy or firewall closes the stream immediately on every attempt
- **THEN** the device still receives remote changes through the periodic exchange and the indicator shows live updates as disconnected

#### Scenario: Missed wake-up
- **WHEN** a wake-up is lost while the stream appears connected
- **THEN** the change is still received within five minutes

### Requirement: Channel isolation per account
A stream SHALL deliver wake-ups only for the account that authenticated it. Operations of one user SHALL never wake, and SHALL never be observable through, another user's stream, and streams SHALL be closed when the session or token that opened them is revoked or expires.

#### Scenario: Two accounts on one server
- **WHEN** user A and user B both hold open streams and user B records an operation
- **THEN** only user B's other devices receive a wake-up

#### Scenario: Session revoked while connected
- **WHEN** the session that opened a stream is ended by sign-out elsewhere
- **THEN** the stream is closed within one heartbeat interval and reconnection attempts are refused with 401

### Requirement: Connection limits
The server SHALL cap concurrent streams per account; when the cap is exceeded it SHALL close the oldest stream for that account rather than refuse the new one, so a device that reconnects after a half-closed connection is never locked out. The cap SHALL be ten, so several tabs and devices coexist while one account (such as a demo sandbox) cannot hold more. The server SHALL also hold at most 20 streams per client address and 2,000 in all; a stream over either cap SHALL be refused with 503 `busy` and `Retry-After`, and the client keeps converging through its backoff and polling, since the stream carries no data.

#### Scenario: Stale connection replaced
- **WHEN** an account already has the maximum number of open streams and a device opens another
- **THEN** the new stream is accepted and the oldest one is closed; the closed client reconnects through its normal backoff

#### Scenario: Too many streams from one address
- **WHEN** one client address already holds 20 open streams, across any accounts, and opens another
- **THEN** the new stream is refused with 503 `busy` and `Retry-After`, while a client at another address can still connect

#### Scenario: Server-wide cap
- **WHEN** the server already holds its maximum number of streams and a device opens another
- **THEN** the stream is refused with 503 `busy`; once a stream closes, a new one is accepted

### Requirement: Works behind reverse proxies
The stream SHALL send a heartbeat at least every thirty seconds and SHALL set response headers that disable proxy buffering and caching, so it stays open behind common reverse proxies and NAT idle timeouts with no proxy-specific configuration in the default deployment. The service worker SHALL never intercept or cache the stream.

#### Scenario: Idle stream behind a proxy
- **WHEN** no operation is recorded for several minutes while a device is connected through the default compose deployment
- **THEN** the stream stays open and the next remote change still arrives within two seconds

#### Scenario: Installed app
- **WHEN** the installed PWA opens the stream
- **THEN** events are delivered live and never served from cache

### Requirement: Bounded pull pages
A pull page, including the history replay for a newly joined project, SHALL hold at most 1000 operations and SHALL end before the operation that would bring the summed size of served values above about 4 MB, reporting that more remain. A page SHALL carry at least one operation when any remain, so devices always progress. The response format SHALL not change; operations arrive in order and once, so convergence is unaffected.

#### Scenario: Many large notes
- **WHEN** a device pulls after another device saved twenty notes of 256 KB each
- **THEN** the first response carries at most about 4 MB of values and reports that more remain, and repeating the exchange delivers every operation exactly once

#### Scenario: Oversized operation
- **WHEN** the next operation alone is larger than the budget
- **THEN** the response carries that single operation, the cursor moves past it and the device continues

#### Scenario: Replay of a newly shared project
- **WHEN** a device joins a project whose history is larger than the budget
- **THEN** the history arrives in several pages with the cursor unchanged and more reported until it is complete

#### Scenario: Offline device reconnects
- **WHEN** a device that was offline for weeks reconnects
- **THEN** it pulls in bounded pages until nothing remains and ends with the same data as other devices

### Requirement: Notification actions share the device clock
Changes written outside the open app on the device, such as Snooze and Dismiss on a reminder notification, SHALL be stamped with the same corrected clock as the app's own edits. When such a change is uploaded without the app and is refused, or the answer is not the server's, it SHALL stay queued for the app's next sync. Offline, it is applied and queued as any other edit; convergence follows last-writer-wins.

#### Scenario: Device clock an hour slow
- **WHEN** the app has found the device clock an hour behind the server and the user snoozes a reminder from its notification with the app closed
- **THEN** the change is stamped about an hour later than the device clock reads, after the device's last stamp, like an edit made in the app

#### Scenario: Refused upload
- **WHEN** the notification action uploads its change itself and the server refuses one of its operations as stamped too far ahead
- **THEN** that operation stays queued on the device, the accepted ones leave the queue, and the app's next sync stamps it again and sends it

#### Scenario: Answer from a proxy
- **WHEN** the upload is answered with a page that is not a sync response
- **THEN** every operation of the change stays queued on the device

#### Scenario: Offline
- **WHEN** the user dismisses a reminder from its notification while the device is offline
- **THEN** the reminder is dismissed on the device and the change waits in the queue for the next sync

### Requirement: Convergence is verified under random histories
The test suite SHALL include a seeded property test of convergence: devices of more than one account with clocks from minutes slow to hours fast make random edits, exchange in random order and page sizes, and a project is shared part way through. After every device has exchanged its queued (offline) edits, every device SHALL hold the server's value and clock for each field it can see, and the server's state SHALL equal a last-writer-wins replay of its op log.

#### Scenario: Random history converges
- **WHEN** the property test runs with any seed
- **THEN** after the final exchanges every replica, the server and the replay of the op log agree on every field

#### Scenario: A failure can be replayed
- **WHEN** a run fails
- **THEN** its log names the seed, and running the test with that seed reproduces the same history

### Requirement: Op schema contract shared by server and client
One fixture file SHALL list, per entity, the op fields the server accepts, the field name prefixes, and the content fields an encrypted account encrypts. The server's test suite SHALL fail when its schema or content field list differs from the fixture, and the web client's test suite SHALL fail when its entities, row defaults or content field list differ from it, so a field cannot be added on one side only. Every content field SHALL be a schema field.

#### Scenario: Field added on the server only
- **WHEN** a field is added to the server schema but not to the fixture and the client's row defaults
- **THEN** the server's schema fixture test fails and names the difference

#### Scenario: Content field missing on the client
- **WHEN** a field is encrypted by the server's list but missing from the client's content fields
- **THEN** the client's schema fixture test fails

### Requirement: One server clock
Every operation the server writes itself (REST and assistant writes, CalDAV, public links, reminder deliveries, imports, email, unassignments) SHALL take its timestamp from one strictly increasing clock per server process, and SHALL carry the device `server:<boot id>`, chosen at process start. The bare device `server` of operations stored by older releases SHALL keep being treated as the server's. Every stored operation SHALL move that clock to at least its timestamp, and the clock SHALL start from the newest stored operations when the process starts, so a server write after a device operation stamped ahead of the server's clock is stamped after it.

#### Scenario: Two server writers in one millisecond
- **WHEN** a REST write and a reminder delivery write within the same millisecond
- **THEN** they carry different timestamps, so neither is dropped as a tie

#### Scenario: Server device stays reserved
- **WHEN** a device sends ops with device `server` or `server:abc` to `/api/v1/sync`
- **THEN** the request is refused with 400 `invalid_op`

#### Scenario: Server write after a device op stamped ahead
- **WHEN** a device's op is stored with a timestamp a minute ahead of the server's clock, and a REST write then changes the same field
- **THEN** the REST write is stamped after the device op and wins

### Requirement: Post-commit effects survive a disconnect
Once a batch has committed, the server SHALL deliver its effects (webhook queueing, assignment, mention and unblocked notifications) even when the client that sent it disconnected and its request was cancelled.

#### Scenario: Client goes away after commit
- **WHEN** a device's request is cancelled right after its batch assigning a task committed
- **THEN** the assignee's notification is still recorded with the task's title

### Requirement: Due values are real dates and times
A task's `due` SHALL name a date that exists and, when it has a time, a clock time from 00:00 to 23:59; other values SHALL be refused.

#### Scenario: Impossible due date
- **WHEN** a device sends `due` `{"date":"2026-02-31"}` or `{"date":"2026-05-01","time":"24:00"}`
- **THEN** the batch is refused with 400 `invalid_op` and nothing in it is stored

### Requirement: Entity id characters
An op's `entityId` SHALL be 1 to 64 characters from ASCII letters, digits and `.` `_` `:` `@` `+` `=` `~` `-`. The server SHALL refuse a batch containing any other id as an invalid op (400 `invalid_op` on sync, nothing stored), so a stored id can always be written into JSON and URLs. Every id the clients generate (UUIDs, name-derived UUIDs, `me`, CalDAV UIDs) SHALL stay valid, so offline devices keep converging. The server SHALL write ids into JSON with standard JSON string quoting.

#### Scenario: Control character refused
- **WHEN** a device pushes an op for task id `x\u0007`
- **THEN** the batch is refused as invalid, nothing is stored, and every member's task list still loads

#### Scenario: Client ids accepted
- **WHEN** a device pushes ops for a UUID, a CalDAV UID such as `20261017T101500Z-1234@example.com`, or the preferences row `me`
- **THEN** the ops are applied as before

### Requirement: Sign-out stops the running exchange
When the user signs out or sync stops, the client SHALL abort the sync request in flight, SHALL stop a running exchange before its next write, and SHALL wait for it before clearing the local data. Nothing sent for the previous session SHALL be stored afterwards, and the next account SHALL get a new device id. Queued edits go with the local data, as on any sign-out; the next account converges from an empty database.

#### Scenario: Sign-out while the server is answering
- **WHEN** a sync request is waiting for the server and the user signs out, and the server's answer with operations and a new cursor arrives afterwards
- **THEN** the request is aborted, none of those operations and no cursor are stored, and the cleared database stays empty

#### Scenario: New device id after sign-out
- **WHEN** the user signs out and another account signs in on the same browser
- **THEN** the first exchange of the new account uses a device id stored in the new local data, not the previous one

### Requirement: Requests have a deadline
Every request the client makes to the server SHALL have a timeout: 30 seconds for ordinary requests and 10 minutes for file and archive uploads and downloads. A request that times out SHALL count as no answer: the sync status shows offline, the outbox stays queued for offline use, the exchange is tried again with backoff (1 second doubling to 30 seconds), and a later exchange runs normally. Convergence follows from the server ignoring op ids it already holds.

#### Scenario: Hung sync request
- **WHEN** the server accepts the sync request but never answers
- **THEN** after the timeout the status shows offline, the edits stay queued, and the next exchange is sent and completes

#### Scenario: Retry after a network failure
- **WHEN** an exchange fails because the network is unreachable
- **THEN** the status shows offline and the exchange is tried again about one second later without user action

### Requirement: Offline means no answer from the server
The client SHALL show the offline state only when the browser reports no network, a request failed in the network, or a request timed out. Any other failure during an exchange, including an error in the client's own code, SHALL show the error state with its message; queued edits stay on the device in both cases.

#### Scenario: Client error during an exchange
- **WHEN** an exchange fails because of a programming error in the client while the network is up
- **THEN** the status shows an error with the message instead of offline

### Requirement: One tab syncs
Of the tabs open in one browser, the client SHALL run the sync loop (exchanges, timer, live channel) in one tab only, chosen with a browser lock; the other tabs SHALL ask it to sync after their edits and on "Sync now", and SHALL show its status. When that tab closes or stops, another open tab SHALL take over. A tab waiting for the lock SHALL check about every 20 seconds that the tab holding it answers, and after two checks without an answer SHALL take the lock from it and run the sync loop itself; a tab that loses the lock this way SHALL stop its loop and wait for the lock again. An idle leader SHALL answer pings. A leader with an active exchange SHALL answer pings only while that exchange has made progress within the two-minute exchange-watchdog interval. Without such a lock every tab SHALL sync on its own. All tabs share one local database and outbox, so their edits converge as those of one device. If the server is unavailable during takeover, edits SHALL remain queued locally and SHALL be sent when connectivity returns.

#### Scenario: A leader's exchange stops progressing
- **WHEN** a leader holds the lock but its active exchange makes no progress for two minutes
- **THEN** it stops answering pings, and after two missed checks a follower takes the lock and sends the queued edits when the server is reachable

#### Scenario: An idle leader answers
- **WHEN** the leader has no active exchange and a follower checks it
- **THEN** the leader answers the ping and keeps the lock

#### Scenario: Two tabs
- **WHEN** the app is open in two tabs and the user edits a task in the second one
- **THEN** only the first tab sends the sync request, and the second tab's indicator shows the result

#### Scenario: The syncing tab closes
- **WHEN** the tab that runs the sync loop is closed while another tab stays open
- **THEN** the remaining tab starts syncing on its own

#### Scenario: The syncing tab stops answering
- **WHEN** another client of the browser holds the lock and never answers, and the user edits in an open tab
- **THEN** within about a minute that tab takes the lock, sends the edit and pulls what other devices wrote

### Requirement: Sign-out reaches every tab
A sign-out in one tab SHALL make the other open tabs reload, and the local data SHALL be cleared only while no tab is syncing, so no tab writes the previous account's data into the cleared database.

#### Scenario: Sign-out with two tabs open
- **WHEN** the user signs out in one tab while another tab is syncing
- **THEN** the other tab reloads to the sign-in screen and the local data is cleared after its exchange stopped

### Requirement: Held changes are kept atomically
Changes a server limit refused SHALL be held and offered again in local transactions that read and write the held list together, so a change held while others are being offered again is neither lost nor queued twice. Offline, held changes stay on the device; they converge like any other change once the limit allows them.

#### Scenario: Hold during a requeue
- **WHEN** held changes are moved back to the outbox at the moment another change is held
- **THEN** every change is either queued once or still held afterwards

### Requirement: Malformed sync answers leave the device unchanged
The client SHALL check that a sync answer has the shape of a sync response before it removes anything from the outbox or applies anything. An answer that does not (for example a page served by a proxy or captive portal with a success status) SHALL leave the outbox, the cursor and the local data unchanged and SHALL show a sync error; the queued changes SHALL be sent again on the next exchange, and convergence SHALL follow from the server ignoring op ids it already holds.

#### Scenario: Proxy page with status 200
- **WHEN** the device has an offline edit queued and the sync request is answered with status 200 and an HTML page
- **THEN** the edit stays queued, the cursor is unchanged, the status shows an error, and the next successful exchange uploads the edit

### Requirement: Refusals are handled before an exchange can stop
When a sync answer is accepted, the client SHALL remove the sent batch from the outbox in the same local transaction that keeps the changes a server limit refused and forgets the local clocks of refused changes, before any later step can end the exchange. When the exchange then stops because the device holds no key for an encrypting account, the cursor SHALL stay unchanged, so the server's values arrive after unlocking and win; held changes SHALL stay on the device and be offered again later.

#### Scenario: Locked answer with a limit refusal
- **WHEN** a device sends two edits, the server refuses one for a storage limit and one as forbidden, and its answer shows that encryption was turned on elsewhere while this device has no key
- **THEN** the device shows the locked state, keeps the limited edit as held, counts it as pending, and no longer treats the forbidden edit as the newest value

### Requirement: Every entity kind is re-seeded and handled when refused
The client SHALL map every synced entity kind to its local table in one place that has no default table. Re-seeding after a server restore SHALL send every synced entity kind, custom field definitions included, with their original clocks so devices converge as by the normal rule. A field whose clock names a device only the server may write (the server itself, an AI assistant, CalDAV, a rule, an issue or calendar connection, a public link or a task page) SHALL be sent with the original timestamp and this device's id, and the same SHALL apply to any such op already waiting in the outbox, so the server never refuses the re-seed. A refused change to any entity kind SHALL have its local clock forgotten, and a row of any kind that existed only on this device and was refused SHALL be removed without failing the exchange.

#### Scenario: Custom field definitions after a restore
- **WHEN** the server is restored from a backup and the device holds a custom field definition
- **THEN** the re-seed sends the definition's fields with their original timestamps and devices

#### Scenario: A field written through the API after a restore
- **WHEN** the server is restored and the device holds a task whose title was last written through the REST API or by an AI assistant
- **THEN** the re-seed sends the title with its original timestamp and this device's id, the exchange completes, and changes written elsewhere keep arriving

#### Scenario: Refused custom field change
- **WHEN** the server refuses an offline rename of a custom field definition and sends its own value
- **THEN** the definition shows the server's name, and a definition that only existed on this device is removed

#### Scenario: Refused link attachment
- **WHEN** the server refuses a link attachment this device created offline
- **THEN** the exchange completes without an error, the attachment is removed locally and the user is told a change was not accepted

### Requirement: A first copy leaves out superseded note history
A device that copies an account for the first time (its pull starts from the beginning of the log, also after a restore's re-seed, and continues until the server reports nothing more) SHALL ask the server to leave out note history it never needs, and the server SHALL then leave out, per sharing scope and note field: every note document for which the same device wrote a later document of the same field, and every note projection (`description`) and pending-append value that is not the field's current winner. Everything else SHALL be served as before, every left-out operation SHALL be passed by the device's cursor like the device's own operations, and the byte budget of a page SHALL count only what is served. The server SHALL decide only from each operation's timestamp and device, never from its value, so it works the same on end-to-end encrypted accounts, where values stay ciphertext. Because a device's note document only grows (each save merges what the device holds), the latest document of each device holds everything that device wrote, so the new device SHALL end with the same notes, rows and winners as a device that pulled the whole log, and every device SHALL converge as before. A device that does not ask (an older client, a device that already holds the account) SHALL receive the log exactly as before. Offline, nothing changes: the device pulls nothing and keeps its changes queued.

#### Scenario: New device after a year of notes
- **WHEN** a new device signs in to an account whose 500 notes were each saved 300 times by one device
- **THEN** it receives one document and one projection per note, every other field in full, and shows the same notes as the device that wrote them

#### Scenario: Concurrent edits not merged yet
- **WHEN** devices A and B each saved a note several times without pulling the other's saves, and a new device C signs in before either syncs again
- **THEN** C receives A's latest document and B's latest document of that note, merges them, publishes the union, and ends with both edits like a device that pulled every save

#### Scenario: Older client
- **WHEN** a client that does not send the request pulls from the beginning
- **THEN** it receives every operation of the log, as before this change

#### Scenario: Encrypted account
- **WHEN** a new device of an end-to-end encrypted account makes its first copy
- **THEN** the server leaves out the same superseded note history by timestamp and device alone, and every value it serves is the stored ciphertext

#### Scenario: Interrupted first copy
- **WHEN** the first copy stops halfway (the app is closed or the network drops) and resumes later
- **THEN** the device keeps asking for the latest documents until the server reports nothing more, and asks no more after that

### Requirement: Sync error visible in compact layouts

When sync fails with an error, the status control SHALL keep its label ("Sync error") beside the alert icon in the expanded sidebar, and on the icon rail SHALL show the alert icon in the danger tone with the label and the detail in its tooltip and accessible name. The failure SHALL be announced once as an alert, and activating the control SHALL open a popover with the full error sentence, Copy and Retry in both layouts. The popover SHALL close when sync recovers. When sync is healthy, no control SHALL be shown in either layout.

#### Scenario: Error in the icon rail

- **WHEN** sync fails while the sidebar is in compact mode
- **THEN** the alert icon shows in the danger tone, "Sync error" is announced once, and a tap opens the full error sentence with Copy and Retry

#### Scenario: Healthy compact mode stays quiet

- **WHEN** sync is idle with nothing pending in compact mode
- **THEN** no sync control and no alert is shown

#### Scenario: Error clears

- **WHEN** a later sync succeeds
- **THEN** the popover closes, the alert and the control disappear

### Requirement: A refusal on an unknown field keeps the change on the device
The client SHALL announce `invalid_ops`. It SHALL keep an operation the server refused with reason `unknown_field`: the row SHALL keep its value, the change SHALL count as pending, and it SHALL be offered again with the changes a server limit holds. A held change, of either kind, SHALL be dropped instead of offered again once its field was written again since (the row's clock for the field wins over the change's under the last-writer-wins rule, whether the newer write was made on this device or pulled from another). A held change whose row is in the Trash SHALL stay held and SHALL NOT be offered while the row is there; once the row is restored it SHALL be offered again. A held change of `deleted_at` itself SHALL be offered as before. The rest of the outbox SHALL keep syncing. While such a change is held, the sync status SHALL show the error state with a sentence that says a change could not be accepted and stays on the device. An operation refused with reason `invalid` SHALL end like any refused change: it SHALL NOT be held or offered again, the field SHALL take the server's value, or its default when the server has none, and the not-accepted notice SHALL say that the server could not accept the value.

#### Scenario: One change the server cannot accept
- **WHEN** the server refuses one of two edits with reason `unknown_field`
- **THEN** both tasks keep their edited values, the other edit is synced, the status shows the error with that sentence and one pending change, and the held edit is sent again a minute later

#### Scenario: Accepted later
- **WHEN** a held change is sent again and the server now accepts it
- **THEN** the status returns to synced and nothing is pending

#### Scenario: A value the server will never accept
- **WHEN** the server refuses an edit of a task's title with reason `invalid` and sends its stored title
- **THEN** the task shows the stored title, nothing is pending or offered again, the status reads synced, and a notice says one change was not accepted because the server could not accept the value

#### Scenario: Written again before it is accepted
- **WHEN** a held change of a task's title is waiting and the user edits the title again, and the server applies the new edit
- **THEN** the held change is not offered again, and once nothing else is held the status returns to synced

#### Scenario: Held while in the Trash
- **WHEN** a held change of a task's title is waiting, the task is moved to the Trash and later restored
- **THEN** the change is not offered while the task is in the Trash, the task keeps its edited title, and after the restore the change is offered again with the next retry

### Requirement: Push-only exchange
A device that only writes MAY send the optional feature `push_only` in a sync request. The server SHALL then apply the pushed operations exactly as in an ordinary exchange (validation, refusals, idempotence, waking other devices) and SHALL answer with the applied and duplicate counts, the refused operations with reasons, the head cursor of the caller's operations, the server time, `hasMore: false` and empty `ops`, `memberships` and `workspaces` lists. A server that does not know the feature SHALL ignore it and answer with an ordinary page, which a push-only device discards. The route keeps its policy: a signed-in session or a `full` token, `read` and `agent` tokens refused.

#### Scenario: Push without pulling
- **WHEN** a device with an empty cursor sends one task creation with `features: ["push_only"]` to an account holding 30,000 operations
- **THEN** the task is applied, the answer carries no operations, its cursor is the account's head, and the user's other devices are woken

#### Scenario: Duplicate push
- **WHEN** the same push-only batch is sent twice
- **THEN** the second answer counts the operations as duplicates and nothing changes

#### Scenario: Refused operation
- **WHEN** a push-only batch holds an operation on a project where the caller is a viewer
- **THEN** the answer is 200 and lists that operation as refused with its reason, and the other operations are applied

#### Scenario: Not signed in
- **WHEN** a push-only request carries no session and no token, or a `read` token
- **THEN** the answer is 401, or 403 `insufficient_scope` for the `read` token, and nothing is applied

### Requirement: An exchange never stops the sync loop
The client SHALL give up an exchange that has made no progress for 2 minutes, whatever step it waits on. A given-up exchange SHALL write nothing more. The status SHALL show an error, the edits SHALL stay queued, and the next exchange SHALL run with the usual backoff. Sign-out and passing the sync lock to another tab SHALL NOT wait on a given-up exchange.

#### Scenario: A step of the exchange never finishes
- **WHEN** the tab that runs the sync loop still answers the other tabs, but one step of its exchange never settles
- **THEN** within about two minutes the status shows an error, and the next exchange sends the queued edits and pulls what other devices wrote

#### Scenario: A slow first copy
- **WHEN** a first sync pulls many pages over several minutes, each page answered within the request deadline
- **THEN** the exchange is not given up

### Requirement: Uploads keep an entity's changes together
The client SHALL send every queued operation of one entity in the same sync request, with about 500 operations per request and never more than the server's 1,000 operations or 2 MB, each request's operations in outbox order. The 2 MB count each operation's value in UTF-8 with room for encryption, so a request stays within the server's 4 MB body limit in any language and on an encrypted account. A comment, attachment, time entry or habit tally SHALL be sent no later than the task, comment, note or series it names when that parent is queued too. The one exception is an entity with more than 1,000 queued operations or more than 2 MB: it SHALL be sent alone over consecutive requests within both limits, its fields outside the `fields.`, `appends.` and `reactions.` families (its project, series, author and the like) in the first. Offline, nothing changes: the outbox keeps the operations until a request is answered. Convergence is unchanged, since the server resolves every field by its clock whatever request carries it.

#### Scenario: A new section of a shared project after 499 queued operations
- **WHEN** a member of a shared project adds a section while 499 other operations are queued before it
- **THEN** the section's name, project, position and the rest of its fields go in one request, and the other members see the section in the project

#### Scenario: More than 1,000 queued operations
- **WHEN** 70 tasks with 17 queued operations each are waiting
- **THEN** no request carries more than 1,000 operations and each task's operations go in one request

#### Scenario: One entity with more than 1,000 operations
- **WHEN** one task has 1,100 queued custom field values besides its occurrence date, project and series
- **THEN** they go in two requests, and the first carries the occurrence date, the project and the series

#### Scenario: Notes in a script of three bytes a character
- **WHEN** an encrypted account has 204 notes of 20,000 Japanese characters each waiting
- **THEN** they go over several requests, each within the server's 4 MB body limit after encryption

#### Scenario: An attachment queued before its note
- **WHEN** a re-seed queues a note's attachment before the note
- **THEN** the note's operations go in the same request as the attachment's or an earlier one

### Requirement: Copy safe sync diagnostics

The sync status popover SHALL offer Copy and Retry. Copy SHALL include only bounded operational fields, exclude server response bodies and report success only after copying succeeds. Retry SHALL request an immediate sync.

#### Scenario: Inspect and retry a failed sync

- **WHEN** a person taps the sync error in the expanded sidebar
- **THEN** the popover shows the full error sentence with Copy and Retry
- **AND** choosing Retry starts a sync and the popover closes when it succeeds

#### Scenario: Rejected copy

- **WHEN** the platform cannot write to the clipboard
- **THEN** the status does not indicate that the report was copied

### Requirement: A device gets what it skipped once it knows the kind
A client that receives an operation on a kind of entity it does not know SHALL skip it without failing the exchange, and SHALL remember the cursor from before the first one it skipped of each kind. Once an update taught it the kind, its next exchange SHALL pull again from there. A device that synced before this record was kept SHALL pull everything once. Pulling again SHALL NOT change a value the device already has, drop a queued edit or hide the lists.

#### Scenario: Written on another device before this one updated
- **WHEN** a phone keeps a person while the laptop runs a build that does not know people, the laptop syncs, and then updates
- **THEN** the person is on the laptop after its next exchange

#### Scenario: Nothing was skipped
- **WHEN** an updated device that skipped nothing syncs
- **THEN** it pulls only what is new
