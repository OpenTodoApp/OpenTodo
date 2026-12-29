## ADDED Requirements

### Requirement: Entries name the task as it was then
Updates, a project's Activity, a workspace's Activity and the assistant's activity block SHALL name the task of each entry by its title at the entry's time (activity-log "Task title at the time of an event"), and by its current title when that is unknown, so an entry never shows a blank or an error. Older entries loaded from the server SHALL follow the same rule. Choosing the task in an entry SHALL still open it by its id. The wording of entries, their order and grouping, the filters and the unread counts SHALL be unchanged. Offline, the lists SHALL use the title operations the device holds.

#### Scenario: Three renames in Updates
- **WHEN** Bob creates a task "Title 1" in a shared project, renames it to "Title 2" and then to "Title 3", and Alice opens Updates
- **THEN** the three entries name the task "Title 1", "Title 2" and "Title 3", and choosing any of them opens the task

#### Scenario: Offline
- **WHEN** Alice opens Updates without a network after those renames synced to her device
- **THEN** the entries name the task "Title 1", "Title 2" and "Title 3"

#### Scenario: Server without the field
- **WHEN** an older page comes from a server that does not return the title at the time
- **THEN** its entries name the task by its current title, as before

#### Scenario: Unread counts unchanged
- **WHEN** the entries' titles change because a late rename arrives
- **THEN** the sidebar's unread counts stay what they were
