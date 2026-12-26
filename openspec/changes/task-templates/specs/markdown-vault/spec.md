## ADDED Requirements

### Requirement: Templated tasks have no line
The vault SHALL derive the templated tasks (`task-templates` "A task can be a template") from the rows it holds, by the rule's shared vectors, in `ot vault` and in the Obsidian plugin alike. A templated task SHALL have no task line and, in a linked TaskNotes folder, no note.

When a task becomes a template, the next sync SHALL take the lines of its whole tree out of their file as it does for tasks trashed in the app: a line unchanged since the last sync is removed, and a line edited in the file since then goes to the conflict file and is reported. A TaskNotes note unchanged since the last write SHALL be deleted; an edited one SHALL be kept, no longer synced and reported as a conflict. The vault SHALL push no operation for these removals, and SHALL forget that it wrote these lines, so neither this sync nor a later one, after the user changes the same file, reads their absence as lines the user removed: no task is trashed by them. When the task stops being a template, the next sync SHALL write the lines again in their places, and the notes again.

A line that carries the `🆔` of a templated task SHALL be reported and left in the file as text, with the lines indented under it, as for an id the account does not know: it SHALL NOT be read as a task line, so neither its text nor a `[x]` on it changes the template. These rules read the vault's local files and state, so they apply on its next sync wherever it runs, offline included. A vault engine from before this rule keeps such tasks as lines; an edit made there is an ordinary operation on the template and converges as any edit does.

#### Scenario: A project file loses a template
- **WHEN** `Home.md` holds "House cleaning" with a line per room and steps under each, the app makes "House cleaning" a template, and the vault syncs
- **THEN** `Home.md` no longer holds any of those lines, no task is trashed, and the sync pushes no operation

#### Scenario: Edited in the file at the same time
- **WHEN** the user renamed the step "Windows" in `Home.md` since the last sync and "House cleaning" became a template in the app
- **THEN** the lines are removed, the edited line is in `Home.conflict.md`, the sync reports one conflict, and the template keeps the app's title

#### Scenario: A line pasted back
- **WHEN** the user pastes a line `- [x] Windows` with the `🆔` of a templated step into `Home.md` and syncs
- **THEN** the sync reports the line and leaves it as text, and the step is neither completed nor renamed

#### Scenario: The file changes later
- **WHEN** the lines of "House cleaning" were taken out of `Home.md` by an earlier sync, and the user then adds a new task line to `Home.md` and syncs
- **THEN** the new task is created, and no task of the template is trashed or changed

#### Scenario: Stop using as template
- **WHEN** the user chooses Stop using as template on "House cleaning" and the vault syncs
- **THEN** `Home.md` holds the task and its subtasks again, in their order

#### Scenario: The plugin and the CLI agree
- **WHEN** the shared sync vectors with a templated tree run in `ot vault` and in the Obsidian plugin
- **THEN** both write the same bytes and push no operation
