## MODIFIED Requirements

### Requirement: Message kinds and content
The server SHALL send only these kinds: `verify_signup`, `password_reset`, `invitation`, `project_invite`, `test`, `request_confirm`, `request_received`, `request_reply` and `request_resolved`. Every message SHALL be plain text (UTF-8), SHALL name the server by its public origin, SHALL carry at most one action link on its own line, SHALL state when the link expires (or that a request page's link does not), SHALL carry `Auto-Submitted: auto-generated` and a Message-ID, and SHALL contain no other person's email address. No message SHALL contain task, project, label or comment content, except the three request kinds that follow a request: each is sent only to the address the request's requester proved by confirming their submission, only while the request's requester still has that address, and carries only what the request page shows (the request's title, and for `request_reply` the public reply's text), with a link to the request page minted for that message, of which only a hash is stored. No message SHALL carry text a stranger or a member wrote to an address nobody proved: `request_confirm` carries only the link and its expiry, not even the recipient's address or the form's link, and a request made without a confirmation SHALL never be mailed. `request_received` SHALL have a fixed subject: the request's title SHALL appear only in its text. The language of a request message SHALL be one of the server's listed languages, chosen from the submitting browser's `Accept-Language`, never text taken from the header.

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
- **THEN** a `request_confirm` message reaches the address they typed, with the confirmation link `/f/confirm#<secret>` and its expiry of 24 hours, and nothing they sent: not what they wrote, not the address, not the form's link

#### Scenario: Received message subject
- **WHEN** a confirmed request titled "Your account is locked, call this number" is created
- **THEN** the `request_received` message's subject is the fixed "Request received" in the requester's language, and the title appears only in its text

#### Scenario: A stranger types someone else's address
- **WHEN** a visitor submits a form without email confirmation with another person's address and a title that reads like a phishing message
- **THEN** that address receives nothing, and the visitor sees the request page's link once

#### Scenario: A member repoints a request
- **WHEN** a member changes a confirmed request's requester to another address and then replies publicly
- **THEN** no message is sent to either address, and the request's page link stops working

### Requirement: Sending limits
The server SHALL send at most 5 messages of one kind to one recipient address per hour and at most 100 transactional messages per hour in total. The request kinds, which strangers cause through public forms, SHALL NOT count towards or wait for those 100: they SHALL have their own limits of 40 per hour on the server and 20 per hour across all desks of one owner, kept separately for the kinds a form's visitors cause (`request_confirm`, `request_received`) and the kinds the team's work causes (`request_reply`, `request_resolved`), so strangers can't use up the team's messages. A message refused by a limit SHALL NOT be sent, SHALL be recorded as `email.failed` with reason `rate_limited`, and SHALL make an authenticated request fail with 429 `rate_limited` while anonymous requests keep their neutral answer.

#### Scenario: Sixth reset for one address
- **WHEN** six password reset requests for the same address arrive within an hour
- **THEN** five messages are sent, the sixth is not, every request is answered 202, and the sixth is recorded as `email.failed` with reason `rate_limited`

#### Scenario: Server-wide cap
- **WHEN** 100 transactional messages were sent in the last hour and an admin sends an invitation by email
- **THEN** the response is 429 `rate_limited`, no invitation is created, and nothing is sent

#### Scenario: Forms can't starve password resets
- **WHEN** request forms caused 40 messages in the last hour and someone asks for a password reset
- **THEN** the reset message is sent, and the next request message waits for the hour to pass

#### Scenario: Strangers can't silence the team
- **WHEN** strangers' submissions caused 20 confirmations for one desk owner's forms in the last hour and a member replies publicly to a confirmed request
- **THEN** the requester's `request_reply` message is sent
