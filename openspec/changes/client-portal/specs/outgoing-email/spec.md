## MODIFIED Requirements

### Requirement: Message kinds and content
The server SHALL send only these kinds: `verify_signup`, `password_reset`, `invitation`, `project_invite`, `test`, `request_received`, `request_reply`, `request_resolved`, `client_invitation`, `client_password_reset` and `client_signup`. Every message SHALL be plain text (UTF-8), SHALL name the server by its public origin, SHALL carry at most one action link on its own line, SHALL state when the link expires, SHALL carry `Auto-Submitted: auto-generated` and a Message-ID, and SHALL contain no other person's email address. No message SHALL contain task, project, label or comment content, except the three request kinds: each is sent only to the request's requester, or for a request linked to a client (OpenSpec `client-portal`) only to that client's address and only when the client's preferences allow it, and carries only what the request page or the portal shows (the request's title, and for `request_reply` the public reply's text), with the request page's link or, for a linked request, the portal's link to it. The three client kinds SHALL carry no desk, project or task content: `client_invitation` names the inviter and the server, `client_password_reset` and `client_signup` name the server.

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

#### Scenario: Client invitation
- **WHEN** Alice invites ana@example.ch as a client of the desk "Support"
- **THEN** the `client_invitation` message names Alice and the server, carries the `/portal/accept/…` link and says it expires in 7 days, and does not name the desk

#### Scenario: Linked request reply
- **WHEN** an agent replies publicly to a request linked to the client Ana, whose requester field a member changed to another address
- **THEN** the `request_reply` message goes to Ana's client address with the portal link to the request, and nothing goes to the other address
