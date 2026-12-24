## MODIFIED Requirements

### Requirement: Whole Obsidian vault
`ot vault init --whole <dir>` SHALL make a folder that already holds notes a whole vault: its folders SHALL be projects and its task lines SHALL stay in the notes where they are written. A folder SHALL match a live project of the same name, case ignored, under the parent folder's project, else the sync SHALL create one; a folder without task lines SHALL make no project; a note at the top SHALL hold Inbox tasks. A line with `[project:: <path or name>]` SHALL belong to that project. A sync SHALL change only task lines: a new line SHALL get its `🆔` appended and a line whose task changed in the app SHALL be written again from the app, keeping its indentation and line end; every other byte of every note SHALL stay as it was, and the sync SHALL NOT add front matter or create, move, rename or remove a note. Only a line's own fields SHALL sync for an existing task: the text under it, its heading and its nesting SHALL stay the note's. A task moved to another project in the app SHALL keep its line, which SHALL get `[project:: …]`. Open tasks without a line SHALL be added to `OpenTodo.md` in their project's folder, or at the top of the vault. Hidden folders, the templates folders, Obsidian's excluded files, code blocks and quotes SHALL NOT be read, and with the Tasks plugin's global filter tag only lines carrying it SHALL be tasks. Each note SHALL be copied to `.opentodo/backup/` before its first change. A line SHALL be written again only when its task changed in the app since the last sync, so text the app cannot represent stays until then. A note gone from the vault SHALL count as its lines removed, and a line that comes back with the id of a task trashed that way SHALL restore it. A task trashed or purged in the app that was live at the last sync SHALL lose its line, with the line's end and nothing else of the note; a line edited in the note since the last sync SHALL be kept in `.opentodo/conflicts/<note>`. Lines of tasks trashed before, or trashed by the vault for a removed line, SHALL stay. A task restored from the Trash in the app SHALL be added to `OpenTodo.md`. Only a note emptied entirely SHALL be held as being saved; a note that got shorter SHALL be read on that sync. Notes not read (excluded, over the limits, not plain UTF-8) SHALL keep their lines' tasks as they are, and a read-only run SHALL leave changed notes to the next sync. A sync that would trash more than 20 tasks, or take out more than 20 lines of tasks trashed in the app, SHALL stop before sending or writing anything, with exit code 2 and `vault_trash`, until it is run with `--allow-trash`, and SHALL say how many tasks and how many lines. Edits made offline SHALL be sent at the next sync and SHALL converge per field like every vault edit.

#### Scenario: Lines stay where they are
- **WHEN** a whole vault's first sync reads `Work/Acme/Meeting.md` holding prose and `- [ ] Send the offer`
- **THEN** the project Acme is created under the existing Work project, the line ends with `🆔 <id>`, and every other byte of the note is unchanged

#### Scenario: Changed in the app
- **WHEN** a task's title changes in the app and the task is moved to Home
- **THEN** only its line is written again, with the new title and `[project:: Home]`, and it stays in its note

#### Scenario: Templates are not tasks
- **WHEN** the vault's templates folder holds `- [ ] Review the day`
- **THEN** no task is created for it and the template is not changed

#### Scenario: A note comes back
- **WHEN** a note with two open task lines is deleted and a sync runs, then the note is restored
- **THEN** the first sync trashes the two tasks and the next one restores them, and no line is added anywhere

#### Scenario: Many lines gone
- **WHEN** a note that held 25 task lines is emptied
- **THEN** the sync exits with code 2 and `vault_trash`, nothing is sent or written, and `ot vault sync --allow-trash` trashes the 25 tasks

#### Scenario: Trashed in the app
- **WHEN** a task with a line in `Work/Plan.md` is trashed in the app and the vault syncs
- **THEN** its line is gone from the note, every other byte of the note is unchanged, and no conflict is written

#### Scenario: Trashed in the app while the line was edited
- **WHEN** a task is trashed in the app while its line was ticked in the note, and the vault syncs
- **THEN** the line is gone from the note, the ticked line is in `.opentodo/conflicts/Work/Plan.md`, and the task stays in the Trash

#### Scenario: Restored in the app
- **WHEN** that task is restored from the Trash
- **THEN** the next sync adds its line to `Work/OpenTodo.md`

#### Scenario: A line deleted in a note without a final line break
- **WHEN** a task line is deleted from a note whose last line has no line break
- **THEN** the next sync trashes the task
