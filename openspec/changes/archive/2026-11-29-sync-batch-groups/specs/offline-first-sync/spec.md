## ADDED Requirements

### Requirement: Uploads keep an entity's changes together
The client SHALL send every queued operation of one entity in the same sync request, in outbox order, with about 500 operations per request and never more than the server's 1,000. The queued operations of a project SHALL be sent no later than those of a task, section, custom field, note or routine whose `project_id` names it. An entity with more than 1,000 queued operations SHALL be sent alone over consecutive requests, its `project_id` in the first. Offline, nothing changes: the outbox keeps the operations until a request is answered. Convergence is unchanged, since the server resolves every field by its clock whatever request carries it.

#### Scenario: A new section of a shared project at the end of a request
- **WHEN** a member of a shared project adds a section while 499 other operations are queued before it
- **THEN** the section's name, project, position and the rest of its fields arrive in one request, the section is stored in the shared project, and the other members see it

#### Scenario: More than 1,000 queued operations
- **WHEN** 70 tasks with 17 queued operations each are waiting
- **THEN** no request carries more than 1,000 operations and each task's operations arrive in one request

#### Scenario: One entity with more than 1,000 operations
- **WHEN** one note of a shared project has 1,200 queued operations
- **THEN** they go in two requests of 1,000 and 200, and the first carries the note's project

#### Scenario: A project queued after its child
- **WHEN** a task was queued before the project its `project_id` names
- **THEN** the project's queued operations are sent in the same request as the task's or an earlier one
