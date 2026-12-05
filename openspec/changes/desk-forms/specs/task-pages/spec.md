## ADDED Requirements

### Requirement: Request pages
Every request SHALL have a task page with reply rights, label "Request" and no expiry, published when the request is created. A request page SHALL show the request's status in words and, among the comments, only public ones, written at any time; it SHALL take the guest name from the request's requester instead of asking for one, and its replies SHALL be public comments. What makes a page a request page SHALL be the page itself, recorded when it is published: it SHALL stay one, failing closed, whatever later happens to its task, including a requester cleared or replaced, and any page of a task with a requester SHALL be served the same way. The desk's owner and admins SHALL revoke it and send a new one. A task page of any other task SHALL keep showing every comment written after publishing.

#### Scenario: Status shown
- **WHEN** an agent sets a request to waiting and the requester reloads its page
- **THEN** the page says the team is waiting for the requester's answer

#### Scenario: Ordinary task page unchanged
- **WHEN** a task outside a desk is published as a page and its owner comments
- **THEN** the guest sees the comment, as before

#### Scenario: Requester cleared
- **WHEN** a member clears a request's requester after the team wrote internal notes, subtasks and links on it
- **THEN** its request page still shows only public comments and no subtask, file, link or place, and a reply there is still public
