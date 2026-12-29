## ADDED Requirements

### Requirement: Who created a task
A task SHALL record in `created_by` the account id of whoever created it, or null when unknown. The write that creates a task SHALL set it in the same batch; server writes on a user's behalf SHALL set it to that user. It SHALL never change after creation: a write that would change a stored value, or give one to a task that exists without it, SHALL be refused, except in the batch that copies a task into another sharing scope, which SHALL keep the original's value. An occurrence record and a split series SHALL carry their series' value, not the writer's. It SHALL be an ordinary, unencrypted task field: written offline, synced, converged by last-writer-wins, exported, and returned by the REST API and the assistant tools.

#### Scenario: Created on a device
- **WHEN** a signed-in user adds a task while offline and the device later syncs
- **THEN** the task has `created_by` set to that user's id on every device and in `GET /api/v1/tasks/{id}`

#### Scenario: Another member edits it
- **WHEN** Ben edits the title of a task Ana created in a shared project
- **THEN** `created_by` is still Ana's id

#### Scenario: A later write is refused
- **WHEN** a device sends a `created_by` op naming another account for an existing task
- **THEN** the server refuses it with reason `created_by_set` and the device gets the stored value back

#### Scenario: Recurring occurrence
- **WHEN** Ben completes a chore with `every day` that Ana created
- **THEN** the occurrence record carries `created_by` Ana and `completed_by` Ben

#### Scenario: Existing tasks
- **WHEN** a task was created before the field existed
- **THEN** its `created_by` is null and no later write can set it, except a copy into another sharing scope, which keeps null

#### Scenario: Concurrent creations converge
- **WHEN** two devices write the same occurrence record offline and both sync
- **THEN** every device shows the same `created_by`
