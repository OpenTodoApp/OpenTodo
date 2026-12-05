## MODIFIED Requirements

### Requirement: Message kinds and content
The server SHALL send only these kinds: `verify_signup`, `password_reset`, `invitation`, `project_invite`, `test`, `request_confirm`, `request_received`, `request_reply` and `request_resolved`. Every message SHALL be plain text (UTF-8), SHALL name the server by its public origin, SHALL carry at most one action link on its own line, SHALL state when the link expires (or that a request page's link does not), SHALL carry `Auto-Submitted: auto-generated` and a Message-ID, and SHALL contain no other person's email address. No message SHALL contain task, project, label or comment content, except the three request kinds that follow a request: each is sent only to the request's requester and carries only what the request page shows (the request's title, and for `request_reply` the public reply's text), with the request page's link.

#### Scenario: Password reset message
- **WHEN** a reset message is sent for `/reset/otr_…` expiring in 24 hours
- **THEN** the body says that a password reset was requested for this address at this server, carries the link on its own line, says it expires in 24 hours and can be ignored if not requested, and has no HTML part

#### Scenario: Invitation message names the inviter
- **WHEN** Alice sends an invitation to bob@example.com
- **THEN** the message says Alice invited bob@example.com to this server, carries the invite link and its expiry, and shows Alice's name but not her email address

#### Scenario: Link secrets never logged
- **WHEN** any message is sent or fails
- **THEN** no log line and no audit event contains the link or its secret

#### Scenario: Reply to the requester
- **WHEN** an agent replies publicly to a request with an internal note written before it
- **THEN** the requester's `request_reply` message carries the public reply and the page link, and nothing of the internal note

#### Scenario: Confirming a submission
- **WHEN** a visitor submits a form that needs email confirmation
- **THEN** a `request_confirm` message reaches the address they typed, with the confirmation link and its expiry of 24 hours, and nothing of what they wrote
