## MODIFIED Requirements

### Requirement: Task scope is fixed by its project
A task SHALL belong to the sharing scope of its project: members see it in a shared project, only its owner sees it in the Inbox or an unshared project. Moving a task into another scope SHALL be a copy plus a soft delete of the original, so no operation changes who can see an existing task; the mover's own live comments SHALL be written again on the copy in the same batch, replies under their copied parent, and other people's comments, which only their authors may write, SHALL stay with the original. Only the owner SHALL delete a shared project, which soft-deletes it and its tasks for every member and copies open tasks into the owner's Inbox. All of this works offline and converges by last-writer-wins.

#### Scenario: Move a task out of a shared project
- **WHEN** an editor moves a task from a shared project to their personal Inbox
- **THEN** a new task with the same fields appears in their Inbox, the original is soft-deleted in the shared project for every member, and the move works while offline

#### Scenario: Scope change by direct operation
- **WHEN** a device submits an operation that sets a shared task's project to a project in another scope
- **THEN** the operation is rejected with reason `scope_change` and the task stays where it was for every member

#### Scenario: Owner deletes a shared project
- **WHEN** the owner deletes a shared project that has three open tasks
- **THEN** the project and its tasks are hidden on every member's devices after sync and the owner's Inbox lists copies of the three open tasks

#### Scenario: Comments follow the move
- **WHEN** a person who commented twice on a task in their Inbox moves it into a shared project
- **THEN** the moved task shows both comments, the reply still under the first, on every member's device after sync

## ADDED Requirements

### Requirement: A project shared with no one else
A shared project whose member list holds only one person, with no group and no open invitation, SHALL read as not shared: no shared mark in the sidebar and no members count in its header. It stays its own sharing scope, so sharing it again needs no move. This is read from the device's memberships, offline too.

#### Scenario: The last other member leaves
- **WHEN** the owner removes the only other member of "Garden"
- **THEN** the sidebar shows "Garden" without the shared mark and its header without "1 member"
