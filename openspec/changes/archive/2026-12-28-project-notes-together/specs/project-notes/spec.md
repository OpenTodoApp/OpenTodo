# project-notes Specification Delta

## ADDED Requirements

### Requirement: The project's notes on its page
A project's page in the List layout SHALL show, after its tasks, a Notes group with the project's standalone notes that are neither deleted nor shelved, the most recently changed first, at most 5, and a way to see all of them in Notes narrowed to the project. A row SHALL open its note. Editors SHALL have Make task in each row's menu and New note in the header. With no such notes no group SHALL be drawn. It SHALL be read from the device's own data, offline included.

#### Scenario: A project with a note
- **WHEN** the project "Birthday dinner" has two open tasks and one standalone note
- **THEN** its page shows the two tasks and, under them, a Notes group with the note

#### Scenario: Make task from the project page
- **WHEN** an editor picks Make task on the note's row
- **THEN** a task is made from the note in the project, and the note stays in the group

#### Scenario: No notes
- **WHEN** the project has no standalone notes, or only shelved ones
- **THEN** no Notes group is drawn

#### Scenario: A viewer
- **WHEN** a viewer of a shared project opens its page
- **THEN** the notes show without Make task and without New note

#### Scenario: Many notes
- **WHEN** the project has 8 notes
- **THEN** the group shows the 5 most recently changed and "Show all 8", which opens Notes narrowed to the project

#### Scenario: A note arrives from another device
- **WHEN** another device adds a note to the project while the page is open
- **THEN** the note appears in the group once it has synced
