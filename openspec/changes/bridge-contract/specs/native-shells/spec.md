## ADDED Requirements

### Requirement: Bridge payloads are defined once
Every payload the web app and a shell exchange, in bridge version 1 and version 2, SHALL be defined once in the repository's bridge contract. The web app's types and each shell's parsers SHALL be generated from it, and the repository's checks SHALL fail when the generated code or the shared fixtures no longer match the contract. Every fixture SHALL be valid against its definition. A change to the contract SHALL only add definitions or fields: a field SHALL never be renamed, retyped, removed or made required later. This touches no synced data, so offline behaviour and convergence are unchanged.

#### Scenario: A field added on one side only
- **WHEN** a change adds a field to the widget data in the web app's code without adding it to the contract
- **THEN** the checks fail and name the payload, until the contract has the field and the code is regenerated

#### Scenario: A field renamed in the contract
- **WHEN** a change renames a field of a published definition
- **THEN** the contract check fails and says that fields are only added

#### Scenario: Version 1 unchanged
- **WHEN** the version 1 payloads are produced from the generated types
- **THEN** every version 1 fixture is byte-identical to the one before the migration, and both apps behave as before

### Requirement: Bridge version 2 beside version 1
A shell that supports native surfaces SHALL list the capability `surfaces` and state the contract version it was built with. The web app SHALL open a version 2 message channel only with such a shell, only for the configured server's origin, and only while a person is signed in, and SHALL keep using version 1 for every version 1 capability. A shell or a web app without version 2 SHALL keep today's behaviour. The web app SHALL send a shell only the views, fields and events its contract version knows, and each side SHALL ignore fields it does not know. No new server route is added; the channel lives inside the app and uses no network.

#### Scenario: A shell without surfaces
- **WHEN** a web app that speaks version 2 runs in a shell that lists no `surfaces`
- **THEN** no version 2 channel is opened, and reminders, widgets and every other version 1 capability work as before

#### Scenario: Another origin
- **WHEN** the web view shows a sign-in page of another origin during a sign-in flow
- **THEN** that page has neither the version 1 bridge nor the version 2 channel

#### Scenario: An older contract in the shell
- **WHEN** the shell was built with contract version 3 and the web app with version 5
- **THEN** the web app sends that shell only what version 3 defines, and the shell works

### Requirement: Views, subscriptions and intents over the channel
Over the version 2 channel a shell SHALL be able to ask for a named view once, subscribe to it and receive each new version as the data changes, and send an intent. Each message SHALL be checked against the contract by its receiver. An invalid request SHALL get an answer with the code `invalid`, and an invalid answer or push SHALL be dropped. A subscription's versions SHALL be numbered in order, so a shell can drop a stale one, and SHALL be sent at most once per 16 ms. An intent SHALL be applied by the web app through its own operations, never by the shell, and SHALL be answered `applied` (with an undo token and the web app's message), `queued` (stored on the device as operations while offline, to be synced with the next sync) or `refused` (with one of the codes `not-found`, `locked`, `forbidden`, `invalid`, `conflict` and a message). An intent sent twice with the same id within 10 minutes SHALL be applied once and answered the same way twice. Intents converge with edits on other devices through the op log like any other edit. A message larger than 512 KB, or a seventeenth open subscription, SHALL be refused.

#### Scenario: Subscribe to the counts
- **WHEN** the shell subscribes to `counts` and a task due today is added on the laptop and synced
- **THEN** the shell receives a new version with the Today count one higher and a higher sequence number

#### Scenario: Many changes at once
- **WHEN** a sync applies 300 operations at once
- **THEN** the subscription receives at most one new version per 16 ms, the last one matching the data after the sync

#### Scenario: Intent offline
- **WHEN** the phone has no network and the shell sends an intent the web app accepts
- **THEN** the answer is `queued`, the operations are in the outbox, and they reach the server with the next sync

#### Scenario: The same intent twice
- **WHEN** the web view reloads and the shell resends an intent with the same id
- **THEN** the web app applies it once and answers the resend with the first answer

#### Scenario: A malformed request
- **WHEN** the shell sends a query for a view name the contract does not define
- **THEN** the answer carries the code `invalid` and nothing else happens

### Requirement: Lifecycle events between the web app and a shell
Over the version 2 channel the web app SHALL tell the shell when it is ready, when an encrypted account is locked and unlocked, when the person signs out, when the route changes (with the page's title and whether Back has somewhere to go), when the account's look changes and when it is about to reload after a server upgrade. The shell SHALL tell the web app when the app becomes visible or hidden and when the system reports low memory. An event that the receiver does not know SHALL be ignored. Events carry no task content except a page's title, which follows the encrypted-account rule. They touch no synced data.

#### Scenario: Lock
- **WHEN** an encrypted account locks after its idle time
- **THEN** the shell receives `locked`, and every subscribed view's next version carries counts only

#### Scenario: Sign-out
- **WHEN** the person signs out in the web app
- **THEN** the shell receives `signed-out` and drops every view it holds
