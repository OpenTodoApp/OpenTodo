## MODIFIED Requirements

### Requirement: Comment events
A comment SHALL produce `comment.created`, `comment.updated` or `comment.deleted` by the same precedence as other entities (created, then deleted, otherwise updated). The delivery SHALL include `data.comment` (the comment's current state) and `data.task` (the task's current state, shaped as in a task event). `changes` SHALL list the comment fields that changed, including `body` with `from` and `to` on an edit. `source` and `device` SHALL be the same as for other events. For a comment on a standalone note's passage, `data.note` (the note's `id`, `title`, `project_id`, `labels`, `workspace_id`, `created_at` and `deleted_at`, never its text or the editor document, which go only to note events) SHALL take the place of `data.task`, and `data.comment` SHALL carry `note_id`, `anchor` (the passage as JSON text) and `resolved_at`; resolving or reopening a thread SHALL be a `comment.updated` of its first comment with `resolved_at` in `changes`. A project filter SHALL match when the comment's task, or its note, is in that project. On an encrypted account the note's title, the body and the anchor SHALL be the stored ciphertext. Delivery, signature, retries and the delivery log SHALL be as for other events.

#### Scenario: A comment is created
- **WHEN** a comment is added to a task and a webhook subscribes to `comment.created`
- **THEN** one delivery is queued whose `data.comment` has the comment's id, task, author and body and whose `data.task` is that task's current state

#### Scenario: A comment is edited
- **WHEN** a comment's body changes
- **THEN** one `comment.updated` delivery is queued and `changes.body` has the previous and new text

#### Scenario: A comment is deleted
- **WHEN** a comment gets a tombstone
- **THEN** one `comment.deleted` delivery is queued

#### Scenario: Project filter follows the task
- **WHEN** a webhook is limited to project P and a comment is added to a task in project Q
- **THEN** no delivery is queued for that webhook

#### Scenario: A receiver recognizes its own agent write
- **WHEN** a comment is written by a device whose id starts with `agent:`
- **THEN** the delivery's `source` is `device` and its `device` is that id

#### Scenario: A comment on a note's passage
- **WHEN** Ada comments on a passage of the shared note "Pitch" in project P and a webhook limited to P subscribes to `comment.created`
- **THEN** one delivery is queued whose `data.comment` has the note's id, the anchor and the body, whose `data.note` is the note "Pitch", and which has no `data.task`

#### Scenario: A thread is resolved
- **WHEN** Bob resolves that thread
- **THEN** one `comment.updated` delivery is queued for its first comment with `changes.resolved_at` going from null to the time
