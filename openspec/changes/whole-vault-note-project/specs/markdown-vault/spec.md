## ADDED Requirements

### Requirement: A note's project in its properties
In a whole vault that is not a SilverBullet space, a note whose front matter has a `project` key with one text value on its line SHALL put every task line of the note without its own `[project:: …]` in the project that value names, read as `[project:: …]` is read (a path or a name, `Inbox` for the Inbox), and its folder SHALL NOT become a project for that note. A value that names no project SHALL be warned about, and those lines SHALL stay in the note's folder's project. A line's own `[project:: …]` SHALL win over the note's. When a line is written again, a task in the note's project SHALL get no `[project:: …]` and a task in another project SHALL get it. The sync SHALL NOT write or change the key. It changes no op or field: offline edits and convergence stay as for every vault line.

#### Scenario: One project for a meeting note
- **WHEN** `Meetings/Acme call.md` starts with `---`, `project: "Clients/Acme"`, `---` and holds `- [ ] Send the offer` with the subtask `- [ ] Ask legal`, and `- [ ] Book the demo`, and a whole vault syncs
- **THEN** the three tasks are in the project Acme under Clients, the lines get only their ids, and the note's front matter is unchanged

#### Scenario: A line names its own project
- **WHEN** the same note also holds `- [ ] Fix the boiler [project:: Home]`
- **THEN** that task is in Home

#### Scenario: Moved in the app
- **WHEN** a task of that note is moved to Home in the app
- **THEN** its line gets `[project:: Home]`, and moved back to Acme it loses it

#### Scenario: A project that is not there
- **WHEN** a note's `project` names no project
- **THEN** the sync warns, and its lines are in the folder's project

#### Scenario: Not front matter
- **WHEN** `project: Acme` is a line of a note's text, not inside front matter at the top
- **THEN** it names nothing, and the note's lines are in the folder's project
