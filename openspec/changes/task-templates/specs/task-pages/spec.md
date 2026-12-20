## MODIFIED Requirements

### Requirement: Task page lifecycle
Every request to a page SHALL re-check it against current state. A page SHALL answer 404 `page_invalid` when it is revoked or expired; when its task is deleted or is a template (`task-templates` "A task can be a template") or its project deleted or archived; when the publisher is deactivated or no longer may publish the task (moved into a project where they are not owner or admin); and, for an encrypted task, until a snapshot exists. Restoring the condition (the task from the Trash, the project unarchived, Stop using as template) makes it work again unless it was revoked. When a task moves between an encrypted personal scope and a shared, unencrypted project, the page SHALL switch between snapshot and live serving: on entering an encrypted scope it stays unavailable until the publisher's device uploads a snapshot; on leaving it the snapshot and wrapped key are deleted.

#### Scenario: Task deleted and restored
- **WHEN** the task is moved to the Trash, a guest opens the page, the task is restored and the guest reloads
- **THEN** the first request answers 404 `page_invalid` and the second 200

#### Scenario: Moved where the publisher is an editor
- **WHEN** the owner moves a published task into a shared project where they are an editor
- **THEN** the page answers 404 `page_invalid`

#### Scenario: Expiry
- **WHEN** a page published with `expiresInDays: 7` is opened on the eighth day
- **THEN** it answers 404 `page_invalid` and the page says it has expired

#### Scenario: A published task becomes a template
- **WHEN** "Packing list" has a page with tick rights, it becomes a template, a guest reloads the page and tries to tick a step, and the owner later chooses Stop using as template
- **THEN** the page and the tick answer 404 `page_invalid` and nothing is written while it is a template, and the same link answers 200 again afterwards
