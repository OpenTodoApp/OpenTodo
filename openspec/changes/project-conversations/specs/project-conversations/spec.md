## ADDED Requirements

### Requirement: A conversation per shared project
Every project with at least one member besides its owner SHALL have one conversation, open from the project's header on a computer and from its menu on a phone, readable and writable by every member who can read the project. A message SHALL be a comment whose project is set and whose task is empty, and SHALL support everything a comment supports: Markdown, replies, mentions, reactions, editing and deleting one's own message. A message written offline SHALL be kept on the device and sent at the next sync; messages from several devices SHALL converge through the operation log and show in the order of their clocks on every device. A project shared with nobody SHALL offer no conversation.

#### Scenario: A household project
- **WHEN** Alex and Sam share the project Home and Alex writes "We're out of milk" in its conversation
- **THEN** Sam sees the message in Home's conversation after the next sync, with Alex as its author

#### Scenario: Written offline
- **WHEN** Sam writes a message on a phone without a connection and Alex writes one a minute later on a laptop
- **THEN** after both devices sync, both show both messages in the same order

#### Scenario: A private project
- **WHEN** a project has no member besides its owner
- **THEN** it offers no conversation

### Requirement: Make a task from a message
A member who can add tasks to the project SHALL be able to make a task from a message with one action. The task SHALL take the message's text as its title (the first line, and the rest as its note), go to the project's Inbox section or no section, link back to the message, and be undone with one Undo. The message SHALL show that it became a task, with a link to it.

#### Scenario: Milk
- **WHEN** Sam chooses Make task on Alex's message "We're out of milk"
- **THEN** Home gains the task "We're out of milk", the message shows a link to it, and one Undo removes the task and the link

### Requirement: Calm conversation notifications
A new message SHALL NOT notify anyone by default. A mention SHALL notify the person mentioned as a comment mention does. Each device SHALL offer a "Conversations" notification category, off by default, which notifies every new message in the person's shared projects. The project SHALL show how many messages are new since the person last opened its conversation, nowhere else, and not at all while quiet mode is on.

#### Scenario: No interruption
- **WHEN** Alex writes three messages in Home and Sam has not turned on the Conversations category
- **THEN** Sam's devices show no notification, and Home's conversation control reads "3 new" until Sam opens it

### Requirement: Conversation route
`GET /api/v1/projects/{id}/conversation` SHALL return the project's messages, newest last, paged with a cursor, to a signed-in member who can read the project. A request without a session or token SHALL be refused with 401 `unauthorized`; a request for a project the caller cannot read, or that does not exist, SHALL be refused with 404 `not_found`. Messages SHALL be written through `/api/v1/sync` like every comment.

#### Scenario: Not signed in
- **WHEN** a request without a session or token asks for a project's conversation
- **THEN** the server answers 401 `unauthorized`

#### Scenario: Not a member
- **WHEN** a signed-in user who is not a member of Home asks for Home's conversation
- **THEN** the server answers 404 `not_found` and reveals nothing about the project
