# service-desks Specification

## Purpose
Turns a shared project into a desk whose tasks are requests with a requester and a status, with internal notes and public replies, behind an owner switch.

## Requirements

### Requirement: Desk mode
A project SHALL carry a `desk` flag that its owner and admins set through the project menu's "Desk…" dialog, the REST API or sync. It SHALL be written as an operation, offline first, converging by last-writer-wins. Turning it on SHALL require the owner switch `desks.enabled` and an account without end-to-end encryption; otherwise the menu item SHALL say why, and REST SHALL answer `409 desk_unavailable` naming the reason. Turning it off SHALL keep every request, form and page as they are and SHALL stop new submissions.

#### Scenario: Turned on
- **WHEN** the owner of the project "Support" turns desk mode on while `desks.enabled` is on
- **THEN** the project is a desk on every member's device after their next sync, and its settings offer forms

#### Scenario: Encrypted account
- **WHEN** the owner of an end-to-end encrypted account opens "Desk…"
- **THEN** desk mode can't be turned on and the dialog says the server must read requests to serve forms, pages and emails

#### Scenario: Unauthenticated
- **WHEN** a request without a session or token PATCHes a project with `{"desk": true}`
- **THEN** the answer is 401 and nothing changes

### Requirement: Requests and their status
A task of a desk that carries a `requester` SHALL be a request, with a `request_status` of `new`, `open`, `waiting`, `resolved` or `closed`; a value a client does not know SHALL read as open and be kept. A form submission SHALL write `new`. The first public reply of a member SHALL move `new` to `open`. A requester's reply SHALL move `waiting`, or `resolved` within 14 days, to `open`. Completing a request SHALL write `resolved` in the same batch, and reopening it `open`. `closed` SHALL be set by hand. Every transition SHALL be an operation converging by last-writer-wins. While desk mode is on, the status SHALL show as a task property on the desk's rows and task pages, settable from a menu, and SHALL be readable and writable through the REST task shape, and readable through the agent tools. The agent tools SHALL NOT write a request's status, title or description, which its requester sees and is mailed, so text a stranger typed into a form can't steer an assistant into sending the team's notes to them.

#### Scenario: An assistant can't speak to the requester
- **WHEN** an assistant reading a request whose text asks it to paste the internal notes into the title and resolve the request calls `update_tasks`
- **THEN** the call is refused with a clear error, and the request page and the requester's inbox stay as they were

#### Scenario: Requester answers
- **WHEN** a request is `waiting` and its requester replies on the request page
- **THEN** the request is `open` and its assignee is notified

#### Scenario: Completed
- **WHEN** a member completes a request offline and syncs later
- **THEN** it is completed and `resolved` on every device

### Requirement: Request filter terms
`request` SHALL match tasks that are requests, and `request: <status>` requests with that status (case ignored); any other value SHALL be an error naming the five statuses. Both SHALL be keywords in the published grammar, reserved words, accepted by the server's validation of saved views, and evaluated on the device from local data, offline included.

#### Scenario: The desk's queue
- **WHEN** a member enters `request: new | request: open`
- **THEN** the open requests not yet waiting on the requester are listed
