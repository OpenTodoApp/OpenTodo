## ADDED Requirements

### Requirement: Uploads keep an entity's changes together
The client SHALL send every queued operation of one entity in the same sync request, with about 500 operations or 2 MB per request and never more than the server's 1,000 operations, each request's operations in outbox order. A comment, attachment, time entry or habit tally SHALL be sent no later than the task, comment, note or series it names when that parent is queued too. The one exception is an entity with more than 1,000 queued operations: it SHALL be sent alone over consecutive requests, its fields outside the `fields.`, `appends.` and `reactions.` families (its project, series, author and the like) in the first. Offline, nothing changes: the outbox keeps the operations until a request is answered. Convergence is unchanged, since the server resolves every field by its clock whatever request carries it.

#### Scenario: A new section of a shared project after 499 queued operations
- **WHEN** a member of a shared project adds a section while 499 other operations are queued before it
- **THEN** the section's name, project, position and the rest of its fields go in one request, and the other members see the section in the project

#### Scenario: More than 1,000 queued operations
- **WHEN** 70 tasks with 17 queued operations each are waiting
- **THEN** no request carries more than 1,000 operations and each task's operations go in one request

#### Scenario: One entity with more than 1,000 operations
- **WHEN** one task has 1,100 queued custom field values besides its occurrence date, project and series
- **THEN** they go in two requests, and the first carries the occurrence date, the project and the series

#### Scenario: An attachment queued before its note
- **WHEN** a re-seed queues a note's attachment before the note
- **THEN** the note's operations go in the same request as the attachment's or an earlier one
