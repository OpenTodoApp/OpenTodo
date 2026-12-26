## MODIFIED Requirements

### Requirement: Public read of a project
`GET /api/v1/public/{token}` SHALL need no authentication and no cookie and SHALL return the project's name and colour, the link's rights, its sections, its open tasks (id, title, due, priority, section, parent, position, completion time) and tasks completed in the last 24 hours, plus the server time. A templated task (`task-templates` "A task can be a template") SHALL be among neither, whatever its completion. It SHALL serve no notes, descriptions, labels, assignees, comments, member names or ids of accounts. It reads the server's materialised state; nothing is stored on the reading device.

#### Scenario: Valid view link
- **WHEN** an anonymous client requests a view link's route
- **THEN** the response is 200 with `projectName`, `rights: "view"`, `sections`, `tasks` and `serverTime`, the tasks carry no `description`, `notes_doc`, `labels` or `assignee_id`, and no `Set-Cookie` header is sent

#### Scenario: Recently completed tasks included
- **WHEN** a task was completed two hours ago and another two days ago
- **THEN** the first is returned with its `completed_at` and the second is absent

#### Scenario: Session ignored
- **WHEN** a signed-in member of another project requests a link's route with their session cookie
- **THEN** the response is the same as for an anonymous client

#### Scenario: Invalid link
- **WHEN** the secret is unknown, expired or revoked
- **THEN** the response is a 404 `link_invalid` error with the same shape in every case

#### Scenario: A link handed out before the task became a template
- **WHEN** a guest holds a link to the project Home, an editor makes "House cleaning" a template, and the guest reloads
- **THEN** the response is 200 without "House cleaning" and its subtasks, the link stays valid, and the tasks are listed again after Stop using as template

### Requirement: Ticking through a public link
`POST /api/v1/public/{token}/tick` with `{taskId, completed}` SHALL, for a `tick` link, complete or reopen one open or recently completed task of the project that is not templated (`task-templates` "A task can be a template") as operations authored by the link's creator with device `public:<link-id>` and server time, through the same path as an API write. Devices receive it on their next sync and concurrent edits converge by last-writer-wins. A recurring task SHALL complete its occurrence as an API completion does.

#### Scenario: Tick a task
- **WHEN** a guest posts `{"taskId":"t1","completed":true}` to a tick link
- **THEN** the response is 200 with the task's new `completed_at`, the stored op carries device `public:<link-id>` and the creator as actor, and the members' devices are woken to sync

#### Scenario: Reopen a mis-tap
- **WHEN** the guest posts `{"taskId":"t1","completed":false}` within 24 hours
- **THEN** the task is open again on every device after their next sync

#### Scenario: Recurring task
- **WHEN** the guest ticks a task that repeats every week
- **THEN** an occurrence record is created and the task's due date moves to the next week, as when the API completes it

#### Scenario: Concurrent edit on a device
- **WHEN** the guest ticks a task while a member, offline, changes its title, and the member syncs afterwards
- **THEN** every device shows the task completed with the new title

#### Scenario: View link
- **WHEN** a guest posts a tick to a `view` link
- **THEN** the response is a 403 `forbidden` error and nothing changes

#### Scenario: Task outside the project
- **WHEN** the body names a task of another project, a deleted task, a templated task or an unknown id
- **THEN** the response is a 404 `not_found` error and nothing changes

#### Scenario: Invalid link or body
- **WHEN** the secret is invalid, or `completed` is missing
- **THEN** the response is 404 `link_invalid` for the secret and 400 `invalid_input` for the body, and nothing changes
