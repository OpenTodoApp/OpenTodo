## ADDED Requirements

### Requirement: Internal and public comments on requests
A comment SHALL carry `visibility`, `""` or `public`, written once when it is created and never changed. On a request (OpenSpec `service-desks`), a comment without `public` SHALL be internal: it SHALL never reach the requester through the request page, an email or any other route a requester can reach, and the server SHALL enforce this. The composer on a request SHALL offer **Internal note**, the default, and **Reply to requester**, and the thread SHALL mark public replies as sent to the requester. Guest replies on a request page SHALL be public. On any other task, `visibility` SHALL have no effect.

#### Scenario: Internal note stays internal
- **WHEN** an agent writes an internal note "Customer is on the old firmware" and the requester reloads the request page
- **THEN** the page and every email show nothing of it

#### Scenario: Reply sent
- **WHEN** an agent writes a reply with Reply to requester
- **THEN** the request page shows it and the requester gets a `request_reply` email
