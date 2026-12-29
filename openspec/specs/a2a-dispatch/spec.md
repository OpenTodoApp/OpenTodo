# a2a-dispatch Specification

## Purpose
Lets an owner delegate tasks assigned to an agent account to an external A2A agent, so the agent works on them on its own runtime and reports back in the task, while a human still decides when a task is done.

## Requirements

### Requirement: Owner switch, off by default
The server SHALL have an owner switch "Send assigned tasks to agents" that is off by default. While it is off, no delegation SHALL be queued, polled or sent, and existing connections SHALL be kept but inactive. The switch SHALL be changeable only by the owner.

#### Scenario: Assignment while the switch is off
- **WHEN** a task is assigned to an agent account with an enabled connection and the owner switch is off
- **THEN** the assignment is stored as usual and no delegation is queued

#### Scenario: Only the owner changes the switch
- **WHEN** a non-owner calls the switch route
- **THEN** the server refuses with 403 `forbidden` and changes nothing

### Requirement: A2A connection of an agent account
The owner of an agent account SHALL be able to create, edit, enable, disable and delete one A2A connection for it. A connection SHALL hold an Agent Card URL, an optional bearer credential, and an enabled flag. The credential SHALL be write-only: it is accepted on write and never returned. Both the Agent Card URL and the endpoint the card declares SHALL pass the outbound policy (`internal/outbound`). A connection SHALL be refused unless its Agent Card declares protocol version 1.0.

#### Scenario: Creating a connection
- **WHEN** the owner of an agent account creates a connection with a valid Agent Card URL that declares version 1.0
- **THEN** the server stores it, returns it without the credential, and records an audit event

#### Scenario: Card URL on a private network
- **WHEN** the Agent Card URL resolves to a private or loopback address and the owner has not allowed private targets
- **THEN** the server refuses with 400 `invalid_input` naming `card_url` and stores nothing

#### Scenario: Card declares an unsupported version
- **WHEN** the fetched Agent Card declares a protocol version other than 1.0
- **THEN** the server refuses the connection with 400 `invalid_input` naming the version and stores nothing

#### Scenario: Only the agent's owner manages its connection
- **WHEN** another human user calls the connection routes for the agent account
- **THEN** the server responds with 404 `not_found` and changes nothing

### Requirement: Delegation on assignment
When a task is assigned to an agent account whose connection is enabled, and the owner switch is on, the server SHALL queue exactly one delegation for that assignment. This includes a turn passed to the agent by a rotating task. An assignment made by the agent account itself SHALL NOT queue a delegation. Queued delegations SHALL survive a restart and be sent in order per agent account.

#### Scenario: Assignment delegates once
- **WHEN** a member assigns a task to an agent account with an enabled connection
- **THEN** one delegation is queued and sent to that agent, and reassigning the same task to the same agent without a change of assignee queues nothing

#### Scenario: Rotation hands a turn to an agent
- **WHEN** a rotating task passes its turn to an agent account with an enabled connection
- **THEN** one delegation is queued for the new turn

#### Scenario: Sending survives a restart
- **WHEN** the server restarts while a delegation is queued
- **THEN** the delegation is sent after restart, at most once per assignment

### Requirement: Delegation content and privacy
A delegation SHALL contain only the task's title, description, project name and due date, and an identifier the server chose for the delegation. It SHALL NOT contain other tasks, comments, labels, members, or any credential of OpenTodo. A task in an encrypted project SHALL NOT be delegated: the assignment is stored, the delegation is not queued, and the connection shows "not sent: encrypted project". Delegation content SHALL NOT appear in logs or audit details.

#### Scenario: Encrypted project is not delegated
- **WHEN** a task in an end-to-end encrypted project is assigned to an agent with an enabled connection
- **THEN** no delegation is queued and the connection's last status reads "not sent: encrypted project"

#### Scenario: Content stays out of logs
- **WHEN** a delegation is sent
- **THEN** the audit event records the connection, the task id and the outcome, and no title or description

### Requirement: Retried delegations do not duplicate
Each delegation SHALL carry an identifier chosen by the server. If sending is retried after a timeout, the agent SHALL receive the same identifier so the same work is not started twice.

#### Scenario: Timeout then retry
- **WHEN** a delegation times out and is retried
- **THEN** the retry carries the same delegation identifier as the first attempt

### Requirement: Open delegations are polled with backoff
While a delegation is open, the server SHALL poll the agent for its task status with exponential backoff, capped at a fixed interval. Polling SHALL stop when the delegation closes.

#### Scenario: Backoff grows and is capped
- **WHEN** the agent keeps reporting a non-final state
- **THEN** the interval between polls grows exponentially up to the cap and stays there

#### Scenario: Agent unreachable
- **WHEN** polling fails repeatedly
- **THEN** the connection's last error is recorded and, after a fixed number of consecutive failures, the delegation is marked failed and polling stops

### Requirement: Agent states are written back as comments
Each agent state SHALL be written as a comment on the task, authored by the agent account and stamped with device `a2a:<connection-id>`, once per delegation. `input-required` is written as the agent's question, `completed` as its final text, and `failed`, `rejected` or `canceled` as a plain note with the agent's reason. Only text parts are stored; any other part type is replaced by a note that it was not stored.

#### Scenario: Agent asks a question
- **WHEN** the agent reports `input-required` with a message
- **THEN** a comment with that message is written to the task by the agent account and the delegation stays open

#### Scenario: Agent completes
- **WHEN** the agent reports `completed` with a text artifact
- **THEN** the text is written as a comment and the task remains open for a human to complete

#### Scenario: Agent returns a file
- **WHEN** the agent's artifact contains a file part
- **THEN** a comment notes that a file was not stored, and no file is written

### Requirement: Results never complete or move a task
The server SHALL NOT complete, reopen, unassign, move, reschedule or delete a task because of anything an agent reports. Agent text SHALL be treated as data written by an external party: it SHALL be shown as the agent's comment and SHALL NOT be interpreted as instructions to OpenTodo.

#### Scenario: Agent reports completion
- **WHEN** an agent reports `completed` for a delegated task
- **THEN** the task's completion state is unchanged

#### Scenario: Agent text asks for an action
- **WHEN** an agent's text says to complete or move the task
- **THEN** the task is unchanged and the text appears only as a comment

### Requirement: Human reply continues the delegation
A comment written by a human on a task whose delegation is in `input-required` SHALL be sent to the agent as the reply in the same A2A conversation. A comment by the agent account itself SHALL NOT be sent back.

#### Scenario: Reply to a question
- **WHEN** a human comments on a task whose agent is waiting for input
- **THEN** the comment text is sent to the agent in the same conversation and the delegation returns to polling

#### Scenario: Agent's own comment is not echoed
- **WHEN** the agent account writes a comment on the task
- **THEN** nothing is sent to the agent

### Requirement: Cancellation when the work is withdrawn
When a delegated task is unassigned, deleted, or its agent account's connection is disabled or deleted, the server SHALL request cancellation of the open delegation if the agent supports cancellation, and stop polling it. Cancellation that the agent does not support SHALL be recorded as "could not cancel" on the connection.

#### Scenario: Unassigning a delegated task
- **WHEN** a delegated task is unassigned from the agent
- **THEN** cancellation is requested, polling stops, and the task keeps its comments

#### Scenario: Agent does not support cancellation
- **WHEN** the agent refuses the cancellation request
- **THEN** the connection shows "could not cancel" and no further polls are made for that delegation

### Requirement: Limits
Each server SHALL allow at most 50 open delegations across all connections and at most 10 open delegations per agent account. Delegation content SHALL be at most 20,000 characters; longer descriptions SHALL be truncated with a visible marker. A delegation over the open limit SHALL stay queued and SHALL NOT be dropped.

#### Scenario: Open limit reached
- **WHEN** a server already has 50 open delegations and another task is assigned to an agent
- **THEN** the new delegation stays queued until a slot frees up and is not dropped

#### Scenario: Long description
- **WHEN** a delegated task's description exceeds 20,000 characters
- **THEN** the delegation carries the first 20,000 characters followed by a truncation marker

### Requirement: Credentials and outbound requests
Connection credentials SHALL be stored in `<data>/secrets/a2a.json` and SHALL NOT appear in exports, logs, audit details or API responses. Every request to an agent SHALL go through `internal/outbound` with the same policy as webhooks, without redirects to other hosts, and with its response size limited.

#### Scenario: Credential is never returned
- **WHEN** the owner reads a connection
- **THEN** the response contains a flag that a credential is set and never the credential

#### Scenario: Redirect to another host
- **WHEN** an agent's endpoint answers with a redirect to a different host
- **THEN** the redirect is not followed and the delegation is marked failed with the reason

### Requirement: Offline behavior and convergence
Delegation is server work and needs no device to be online. Results are ordinary comment ops and converge on all devices like any other comment. Connection management and delegation status SHALL need a connection to the server and SHALL say so when there is none; the delegated task and its comments SHALL keep working offline from the local copy.

#### Scenario: Results reach an offline device
- **WHEN** an agent's result is written while a device is offline
- **THEN** the comment reaches that device on its next sync

#### Scenario: Managing a connection offline
- **WHEN** the owner opens connection settings without a connection to the server
- **THEN** editing is disabled with a notice, and the last known status is shown as read-only

### Requirement: Status and errors in Settings
Settings → AI assistants SHALL show, for each connection, its enabled state, the last successful poll time, the number of open delegations, and the last error in plain words. The status SHALL NOT show delegated task content.

#### Scenario: Last error is shown
- **WHEN** the last delegation failed with an unreachable endpoint
- **THEN** the connection shows "agent unreachable" with the time of the last attempt
