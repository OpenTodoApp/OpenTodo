# markdown-vault Specification

## Purpose
Keeps one folder of Markdown files in two-way sync with an account, so that people who live in Obsidian or in plain text can read and edit their projects and tasks as files, with every change converging through the operation log like a change from any other device.

## Requirements

### Requirement: A vault folder is a sync device
`ot vault init <dir>` SHALL make an empty or new folder a vault of the profile's account: it SHALL create `<dir>/.opentodo/` with a state file holding a new device id of the form `vault:<random id>`, the profile name and server, an empty cursor and no last-synced values, and SHALL then run a first sync that writes every project file. The vault SHALL exchange operations with the server as an ordinary device, pulling with its cursor and pushing operations stamped with its device id through the operation log, so a change made in a file converges with the app, the REST API and every other device under the field-level last-writer-wins rule, in any order of delivery, and a change made anywhere else reaches the file on the next sync. A folder that already holds `.opentodo/` SHALL be refused by `init`; a folder that already holds `.md` files SHALL be refused unless `--adopt` is given, in which case those files become projects on the first sync as "Project files and folders" says. The vault's clock SHALL follow the server's clock as devices do, so a wrong local clock cannot make a field unchangeable.

#### Scenario: Initialise and first write
- **WHEN** the user runs `ot vault init ~/Notes/Tasks` with an account holding the projects Home and Work (Work with the sub-project Launch) and three Inbox tasks
- **THEN** the folder holds `.opentodo/state.json`, `Inbox.md`, `Home.md`, `Work/Work.md` and `Work/Launch.md`, the state file holds the cursor the sync ended on, and the command prints the number of projects and tasks written

#### Scenario: Already a vault
- **WHEN** `ot vault init` names a folder that already holds `.opentodo/`
- **THEN** the command exits with code 2, names the folder, and changes nothing

#### Scenario: Folder with notes
- **WHEN** `ot vault init` names a folder holding `Reading.md` without `--adopt`
- **THEN** the command exits with code 2 saying the folder holds Markdown files and naming `--adopt`, and creates nothing; with `--adopt` the first sync creates a project Reading from the file's task lines

#### Scenario: Edit in a file reaches every device
- **WHEN** the user ticks a task's line (`- [x]`) in `Home.md`, runs `ot vault sync`, and a phone syncs afterwards
- **THEN** the phone shows the task completed, the task's history names the vault device, and the completion is one ordinary operation in the account's log

#### Scenario: Concurrent edits converge
- **WHEN** the user changes a task's priority in the file while a phone changes its title offline, both sync in either order, and the vault syncs again
- **THEN** the file line carries the new title and the new priority, and every device shows both

#### Scenario: Vault clock ahead
- **WHEN** the vault's machine clock is one hour fast and the user edits a title in a file and syncs
- **THEN** the edit is stored with a corrected timestamp and a title edit made a minute later on a correctly set phone wins on every device, as for any device

### Requirement: Vault commands, output and scope
`ot vault sync` SHALL read the vault, exchange with the server and write the files, printing one line per project file written, task created, changed, completed or trashed, and conflict, and with `--json` an object `{written, created, updated, trashed, conflicts, warnings, cursor}` following the CLI's output conventions. `ot vault status` SHALL list, without contacting the server, the files changed since the last sync and the pending conflicts. `--dry-run` on `sync` SHALL print the operations it would push and the files it would write and change nothing. The vault commands SHALL require a `full` token: with a `read` or `agent` token they SHALL exit 5 with `insufficient_scope` before any request, and `--read-only` SHALL let `sync` pull and write files but push nothing. `ot vault` SHALL appear in `ot schema` and `ot help --json` with every flag.

#### Scenario: Sync output
- **WHEN** the user runs `ot vault sync` after adding two lines to `Home.md` and completing one task on the phone
- **THEN** the output names the two created tasks, the one file written for the completion, and `--json` reports `created: 2` and `written: 1`

#### Scenario: Dry run
- **WHEN** the user runs `ot vault sync --dry-run --json` after editing a title in a file
- **THEN** stdout lists one planned operation for that task's `title`, no file write happens, no operation is pushed and the exit code is 0

#### Scenario: Agent token
- **WHEN** a profile's token has scope `agent` and the user runs `ot vault sync`
- **THEN** no request is sent, the exit code is 5 and the error code is `insufficient_scope`

#### Scenario: Read-only flag
- **WHEN** the user runs `ot vault sync --read-only` after editing a file and completing a task in the app
- **THEN** the completion is written to the file, the file edit stays pending (shown by `ot vault status`), and nothing was pushed

#### Scenario: Status without a server
- **WHEN** the network is down and the user runs `ot vault status` after editing two files
- **THEN** the two files are listed as changed since the last sync and the command exits 0 without contacting the server

#### Scenario: Unreachable on sync
- **WHEN** the server does not answer within the timeout during `ot vault sync`
- **THEN** no file is changed, the command exits with code 4 and names the server URL

### Requirement: Project files and folders
Each project SHALL be one Markdown file named after the project (`<name>.md`, with `/`, `\` and characters the file system refuses replaced by `-`; a name clash resolved by a numeric suffix), tasks without a project SHALL be in `Inbox.md`, and a project with live sub-projects SHALL be a folder named after it holding its own file `<name>/<name>.md` and one file or folder per child. A project file SHALL start with front matter holding `opentodo-id`, `opentodo-color` and `opentodo-icon` (when set); other front-matter keys SHALL be preserved. The vault SHALL match files to projects by `opentodo-id`: a renamed file renames the project, a file moved into another project's folder re-parents it, a `.md` file without `opentodo-id`, or whose `opentodo-id` is not an id at all (damaged), at a path the last sync wrote for a live project SHALL stay that project's file (its lines merge as the project's lines, missing front matter changes neither colour nor icon, and the front matter, with the project's own id, is written again on the next sync; a damaged id is reported as a warning; a well-formed id of no project of the account still makes a new project), and any other `.md` file without `opentodo-id` anywhere in the vault SHALL create a project named after the file (nested under the folder's project) and gain the front matter on the next sync. Archived and trashed projects SHALL have no file; archiving or trashing a project in the app SHALL remove its file on the next sync when the file is unchanged since the last sync, and SHALL rename it `<name>.conflict.md` when it is not. Deleting a file SHALL never archive or trash a project: the file is written again from the app on the next sync and the output says so. The vault syncs from its local files and state, so these rules apply on its next sync wherever it runs, offline devices included, and its ops converge with every device as any other edit does.

#### Scenario: Rename a file
- **WHEN** the user renames `Home.md` to `Household.md` and syncs
- **THEN** the project is named Household on every device, the file keeps its `opentodo-id`, and no task is created or trashed

#### Scenario: New file
- **WHEN** the user creates `Garden.md` with three `- [ ]` lines and syncs
- **THEN** a project Garden exists with three tasks in that order, and the file now starts with front matter carrying the project's id and each line carries `🆔`

#### Scenario: Front matter deleted from a known file
- **WHEN** the user deletes the front matter of `Home.md`, keeps its lines and syncs
- **THEN** no project is created, the lines stay Home's tasks, Home's colour and icon are unchanged, and the file starts with Home's front matter again

#### Scenario: Project id damaged in a known file
- **WHEN** the `opentodo-id` of `Home.md` is damaged so that it is no longer an id, its lines kept, and the user syncs
- **THEN** no project is created, the lines stay Home's tasks, the sync warns that the id is not in the account, and the file starts with Home's id again

#### Scenario: File emptied on purpose
- **WHEN** the user empties `Home.md` and leaves it empty past the half-saved hold, syncing each time
- **THEN** Home's tasks are trashed, the project Home is unchanged and no other project is created, no `Home 2.md` appears, and `Home.md` holds Home's front matter

#### Scenario: Move a file into a folder
- **WHEN** the user moves `Garden.md` into `Home/` and syncs
- **THEN** Garden is a sub-project of Home on every device

#### Scenario: Deleted file comes back
- **WHEN** the user deletes `Work/Launch.md` and syncs
- **THEN** the file is written again from the app with every task, the project is unchanged, and the output names the file as restored

#### Scenario: Project archived in the app
- **WHEN** a project is archived in the app and its file is unchanged since the last sync
- **THEN** the next sync removes the file; when the file was edited since the last sync, it is renamed `<name>.conflict.md` instead and the sync reports it

#### Scenario: Name that the file system refuses
- **WHEN** a project is named `Q4/Q1: plans?` on Windows
- **THEN** its file is `Q4-Q1- plans-.md` and the project's name on every device is unchanged

### Requirement: Task lines
A task SHALL be one list line `- [ ] <title> <fields>` (or `- [x]` when completed) whose fields, in any order after the title, are: `📅 YYYY-MM-DD` the do-on date (`due.date`), `🛫 YYYY-MM-DD` the start date, `✅ YYYY-MM-DD` the completion date, `➕ YYYY-MM-DD` the creation date, `🔁 <rule>` the recurrence rule, one of `🔺` (priority 1), `⏫` (2), `🔼` (3), nothing (4) with `🔽` and `⏬` read as 4, `🆔 <task id>`, `⛔ <id>[,<id>…]` the blockers, `#<tag>` labels, and the inline fields `[time:: HH:MM]`, `[tz:: Area/City]`, `[deadline:: YYYY-MM-DD]`, `[estimate:: <duration>]` (`45m`, `1h30m`, `2h`), `[someday:: true]` and `[evening:: true]`. The vault SHALL write fields in that order with one space between them and SHALL read them in any order. A line without `🆔` SHALL create a task and receive its id on the next write; a `🆔` the account does not know SHALL be reported and the line left as it is. `⏳ YYYY-MM-DD` and any other text on the line after the title that the vault does not understand SHALL be kept in the title's trailing text and round-trip unchanged. A date that does not exist, a time outside `00:00`–`23:59`, a duration outside 1 minute to 7 days or an `⛔` id outside the task's project sharing SHALL be reported for that line and leave the task's field unchanged.

#### Scenario: Full line written
- **WHEN** a task "Book the plumber" in project Home has do-on 2026-10-25 at 09:00, deadline 2026-10-30, priority 2, estimate 45 minutes, label Errands, and waits for task `8c2a…`
- **THEN** its line is `- [ ] Book the plumber 📅 2026-10-25 [time:: 09:00] [deadline:: 2026-10-30] [estimate:: 45m] ⏫ #errands ⛔ 8c2a… 🆔 <id>`

#### Scenario: Fields in any order
- **WHEN** a file line reads `- [ ] ⏫ Call mum #family 📅 2026-10-26 🆔 <id>` and the user syncs
- **THEN** the task has priority 2, the label Family and do-on 2026-10-26, and the line is rewritten in the vault's order with the title first

#### Scenario: New line without an id
- **WHEN** the user adds `- [ ] Order compost 📅 2026-11-02` to `Garden.md` and syncs
- **THEN** a task Order compost due 2026-11-02 exists in Garden, and the line now ends with `🆔` and the task's id

#### Scenario: Unknown text preserved
- **WHEN** a line reads `- [ ] Water the plants ⏳ 2026-10-24 [[Garden notes]] 🆔 <id>`
- **THEN** the task's title is `Water the plants`, the text `⏳ 2026-10-24 [[Garden notes]]` is kept on the line after every sync, and no do-on date is set from it

#### Scenario: Low priority read as default
- **WHEN** a line carries `🔽`
- **THEN** the task has priority 4 and the marker is dropped on the next write

#### Scenario: Bad date reported
- **WHEN** a line carries `📅 2026-02-30`
- **THEN** the sync reports the file, line and reason, the task's do-on date is unchanged, and the rest of the file is synced

#### Scenario: Blocker in another sharing
- **WHEN** a line's `⛔` names a task of a shared project the task's own project is not shared with
- **THEN** the sync reports it and the task's blockers are unchanged

### Requirement: Completion and recurrence in files
Ticking a line (`- [x]`) SHALL complete the task with the `✅` date when present (at 12:00 local on that day) and the sync time otherwise; unticking SHALL reopen it. For a recurring task the vault SHALL write the current occurrence only; completing it in the file SHALL complete the series the way the app does (the next occurrence appears on the line after the sync, and the done occurrence is not written). The rule after `🔁` SHALL be OpenTodo's rule grammar with `after completion` written as the Obsidian Tasks phrase `when done` and read back from either phrase; a rule that does not parse SHALL be reported for that line and leave the task's rule unchanged.

#### Scenario: Tick with a done date
- **WHEN** the user changes a line to `- [x] Pay rent ✅ 2026-10-20 🆔 <id>` and syncs
- **THEN** the task is completed at 12:00 local on 2026-10-20 and every device shows it in Completed on that day

#### Scenario: Complete a recurring task from the file
- **WHEN** a line with `🔁 every week` and `📅 2026-10-26` is ticked and synced
- **THEN** the line reads `- [ ]` with `📅 2026-11-02`, the done occurrence exists in the app's Completed, and the file does not list it

#### Scenario: Rule phrasing
- **WHEN** a task's rule is `every 3 days after completion`
- **THEN** its line carries `🔁 every 3 days when done`, and a line with either phrase reads back as that rule

#### Scenario: Rule that does not parse
- **WHEN** a line carries `🔁 every blursday`
- **THEN** the sync reports the line with the grammar's message, the task's rule is unchanged and the text stays on the line

### Requirement: Labels, sections, subtasks and notes
Labels SHALL be `#tags` whose text is the label name with each space replaced by `-`; a tag matching no label this way SHALL create a label named after the tag. Sections SHALL be `## <section name>` headings: lines under a heading that names a section belong to it, lines before the first section heading belong to no section, a heading naming no section SHALL create one, and a heading with no task lines is kept. Subtasks SHALL be task lines indented under their parent's line (two spaces or one tab per level). A task's note SHALL be the lines indented under the task line that are not task lines, written as Markdown into `description`, so that the app's rich-text note shows it on the next open; the note the app holds SHALL be written back as that block. The order of lines within a section SHALL set the tasks' order; a line moved SHALL get a new position between its new neighbours and no other line's position changes.

#### Scenario: Label from a tag
- **WHEN** a line carries `#deep-work` and the account has a label "Deep work"
- **THEN** the task gets that label and no label is created

#### Scenario: New tag
- **WHEN** a line carries `#errands` and no label matches
- **THEN** a label `errands` is created and set on the task

#### Scenario: Heading creates a section
- **WHEN** the user adds `## Next week` above three lines in `Work/Work.md` and syncs
- **THEN** a section Next week exists in Work with those three tasks in that order

#### Scenario: Nested line is a subtask
- **WHEN** `- [ ] Pack` has `  - [ ] Passport` indented under it
- **THEN** Passport is a subtask of Pack on every device, and the panel shows one of one subtasks open

#### Scenario: Note round trip
- **WHEN** a task's note in the app is a heading and a check list, and the file is written
- **THEN** the lines under the task line hold the equivalent Markdown, and editing them in the file updates the note that the app shows on its next open

#### Scenario: Reorder
- **WHEN** the user moves one line from the bottom of a section to its top and syncs
- **THEN** only that task's position changes, and every device lists it first in that section

### Requirement: What the file does not round-trip
Comments, attachments and time entries SHALL NOT be written to the file. A task's origin, location, tracked minutes and custom field values SHALL be written as read-only inline fields (`[origin:: <url or id>]`, `[location:: <name>]`, `[tracked:: <duration>]`, `[field:<name>:: <value>]`) after the fields of "Task lines"; an edit to one of them in the file SHALL be reported and the field written back from the app, never pushed. Prose, headings that name no section, non-task list items and front-matter keys the vault does not own SHALL be preserved on every write and never synced.

#### Scenario: Read-only field edited
- **WHEN** the user changes `[tracked:: 1h20m]` to `[tracked:: 3h]` and syncs
- **THEN** the sync reports the line as read-only, the file reads `[tracked:: 1h20m]` again, and no time entry changes

#### Scenario: Prose kept
- **WHEN** `Home.md` holds a paragraph and a `## Ideas` heading with plain bullet points above the task lines, and tasks change in the app
- **THEN** the next write keeps the paragraph, the heading and the bullets exactly, and no section Ideas is created when the heading has no task lines

### Requirement: Merge and conflict rules
The vault SHALL keep, per task and project it has written, the last-synced value of every field it maps, and SHALL merge on each sync field by field: a field changed only in the file since the last sync is pushed; a field changed only in the app is written to the file; a field changed on both sides keeps the app's value, and the file's version of that whole line is appended to `<file>.conflict.md` with the field named, listed in the output and by `ot vault status`. A task line removed from a file SHALL trash the task when no field of that task changed in the app since the last sync, and SHALL otherwise keep the task, write its line again and report it. A task trashed or purged in the app SHALL lose its line; a line edited in the file at the same time SHALL go to the conflict file. Files whose content hash matches the last write SHALL be skipped without parsing. A file read while it is being saved SHALL NOT trash its tasks: a file that held text when the last sync wrote it and is now empty, or cut short of what that sync wrote (shorter, with everything up to its last line end equal to a part of the written text that ends at a line end; for a file of more than 5000 lines, shorter and without its last line end), SHALL be held for up to five minutes from the first sync that sees it so: an empty file unless every task line it lost is in another file, a file cut short only when it lost a task line that is in no other file. A held file is neither read nor written, and a change made in the app meanwhile to a task in it SHALL count as the app's change once the file is read. A file still empty or cut short past the hold SHALL sync as it is, its removed lines trashing their tasks as above. The hold is the vault's own state; offline it holds the same way, and what it pushes afterwards are ordinary ops that converge as any edit does. The conflict file is never read by the vault.

#### Scenario: Different fields on both sides
- **WHEN** the file changes a task's priority and the app changes its do-on date since the last sync
- **THEN** after the sync the task has both, the file line shows both and no conflict is reported

#### Scenario: Same field on both sides
- **WHEN** the file changes a task's title to "Call the plumber" and the app changed it to "Call the electrician" since the last sync
- **THEN** the task keeps "Call the electrician", the file line reads that, `Home.conflict.md` gains the file's line with the note `title`, and the sync reports one conflict

#### Scenario: Line removed
- **WHEN** the user deletes a task's line and nothing changed on that task in the app since the last sync
- **THEN** the task is trashed (restorable from the app's Trash) and reported as trashed

#### Scenario: Line removed while the app changed it
- **WHEN** the user deletes a task's line while a phone completed the task since the last sync
- **THEN** the task stays, its line is written again as completed, and the output says the line was restored

#### Scenario: Trashed in the app and edited in the file
- **WHEN** a task is trashed in the app and its line was edited in the file since the last sync
- **THEN** the line is removed from the file, the edited line goes to the conflict file, and the task stays in the Trash

#### Scenario: Unchanged file skipped
- **WHEN** ten project files are unchanged since the last write and one app change touches one project
- **THEN** only that project's file is parsed and written

#### Scenario: Save in progress
- **WHEN** a sync reads `Home.md` cut short in the middle of an editor's save, a phone completes one of its tasks, and the save finishes before the next sync
- **THEN** no task is trashed or created by the cut, the task stays completed and its line shows it, and the next sync reads the saved file

#### Scenario: End of a file deleted on purpose
- **WHEN** the user deletes the last task line of `Home.md` and syncs, and syncs again more than five minutes later
- **THEN** the first sync holds the file and trashes nothing, and the later sync trashes the task

### Requirement: Watch mode
`ot vault watch` SHALL run `sync` once, then keep the folder in sync until stopped: it SHALL open the server's live update stream for its device and sync within two seconds of a wake-up, and SHALL check the files' modification times every two seconds and sync when one changed, waiting until a changed file has not been saved for the quiet time: one second, ten seconds in a SilverBullet vault, or the duration given with `--quiet` (0s to 10m). It SHALL fall back to a 30-second poll while the stream is down, SHALL not exit on a failed sync but print the error and retry with backoff, and SHALL exit cleanly on an interrupt with the state file consistent.

Every sync (`sync` and each cycle of `watch`) SHALL read a project file or a task note again right before it writes or removes it, and SHALL leave the file as it is when its content differs from what the sync read, reporting it as skipped. Such a file SHALL count as changed for the next sync, which SHALL merge it against the values it was printed from, so a save made while a sync ran reaches the app and the app's changes made meanwhile reach the file, with neither reverted. A line or a note the sync turned into a task SHALL still get its id written into the saved file, so its task is not created twice. Offline, the check is the same: it reads only the folder. Convergence is unchanged: the save becomes ordinary ops on the next sync.

#### Scenario: App change reaches the file
- **WHEN** `ot vault watch` runs and a phone creates a task in Home
- **THEN** `Home.md` holds the new line within a few seconds

#### Scenario: File save reaches the app
- **WHEN** `ot vault watch` runs and the user saves `Home.md` in Obsidian with a new line
- **THEN** the task exists in the app within a few seconds and the line has its `🆔`

#### Scenario: Server away
- **WHEN** the server becomes unreachable while `watch` runs
- **THEN** the command keeps running, prints one line per failed attempt with growing intervals, and syncs again once the server answers

#### Scenario: Save during a sync
- **WHEN** a phone renames "Pay rent" to "Pay the rent" and the user saves `Home.md` with a due date on "Call mum" after the sync read the folder and before it writes
- **THEN** that sync leaves `Home.md` as saved and reports it skipped, and the next sync sends the due date to the app and writes "Pay the rent" into the file

#### Scenario: New line saved again during its sync
- **WHEN** the sync creates the task of a new line "Order compost" and the user saves the file again, with another new line, before the sync writes
- **THEN** the saved file gets the `🆔` of "Order compost", and the next sync creates only the other line's task

#### Scenario: Removed file saved meanwhile
- **WHEN** a project is archived in the app and its file is saved after the sync read it
- **THEN** the file is not removed, and the next sync renames it to a conflict file holding the save

#### Scenario: Quiet time for an editor that autosaves
- **WHEN** `ot vault watch --quiet 10s` runs and the person types a new line in `Home.md` in an editor that saves every second
- **THEN** the vault reads `Home.md` only once it has not been saved for ten seconds, and the line becomes one task with its whole title

### Requirement: Encrypted accounts in the vault
For an account with end-to-end encryption the vault SHALL read every content value as ciphertext from the operation log and decrypt it on the user's machine with the key stored by `ot encryption unlock`, SHALL encrypt every content value it pushes so the server receives only ciphertext, and SHALL write plaintext only into the vault folder. Without a stored key, or with a key whose version differs from the account's, `ot vault sync` and `watch` SHALL refuse before any request with error code `encryption_enabled`, exit 5 and name `ot encryption unlock`. A value that does not decrypt for its entity and field SHALL be written as the encrypted placeholder and never pushed back. `ot vault init` SHALL print once that the folder holds the account's content in plaintext.

#### Scenario: Encrypted title round trip
- **WHEN** an unlocked encrypted account's task is titled "Renew passport" and the user edits the line to "Renew passports" and syncs
- **THEN** the server received only a ciphertext envelope for the new title, and every unlocked device shows "Renew passports"

#### Scenario: Locked
- **WHEN** the profile has no stored key and the user runs `ot vault sync` for an encrypted account
- **THEN** no request is sent, the exit code is 5, the error code is `encryption_enabled` and the message names `ot encryption unlock`

#### Scenario: Undecryptable value
- **WHEN** a task's title envelope does not authenticate for that task
- **THEN** the line shows the encrypted placeholder as its title, and editing other fields of the line pushes those fields only

### Requirement: Vault limits
A sync SHALL stop before any write or push, naming the file, when a project file exceeds 1 MB or 5,000 task lines, when the vault would hold more than 20,000 tasks, or when a task's note exceeds 64 KB; the state file SHALL be unchanged. An account that already exceeds a limit SHALL be refused by `init` with the same message.

#### Scenario: File too large
- **WHEN** `Home.md` grows past 1 MB and the user syncs
- **THEN** the command exits with code 2 naming `Home.md` and the limit, nothing is pushed, and no file is written

#### Scenario: Large account refused at init
- **WHEN** an account holds 25,000 open tasks and the user runs `ot vault init`
- **THEN** the command exits with code 2 naming the task limit and creates nothing

### Requirement: Vault guide and shared vectors
The documentation SHALL include a guide that shows the file format with one complete example file, the Obsidian setup (the folder inside an Obsidian vault, the Tasks plugin reading the lines, a Dataview query over `🆔` and the inline fields), the merge and conflict rules, the limits and the encrypted-account notice. A fixture vault SHALL pin the parser and the printer: every file in it SHALL parse to the recorded entities and print back byte for byte, and the example file in the guide SHALL be one of them.

#### Scenario: Fixture round trip
- **WHEN** the vault tests run
- **THEN** every fixture file parses to its recorded tasks and projects and prints back identical bytes, and the guide's example is among the fixtures

#### Scenario: Guide names the commands
- **WHEN** the documentation check runs
- **THEN** every `ot vault` command and flag the guide names exists in `ot schema`

### Requirement: Linking a TaskNotes folder
`ot vault tasknotes <folder>` SHALL link one TaskNotes folder to a vault, outside the vault folder (inside only with `--inside`), and record it in the state file; `--off` SHALL unlink it and keep the notes as they are. Nothing SHALL be linked without the command. `ot vault init` SHALL print a hint naming the command when its folder lies inside an Obsidian vault with TaskNotes installed. The command SHALL appear in `ot schema` and `ot help --json` and need a `full` token.

#### Scenario: Link a folder next to the vault
- **WHEN** the user runs `ot vault tasknotes ../TaskNotes/Tasks` in a vault folder and then `ot vault sync`
- **THEN** every task note in that folder is matched or created as a task and the output counts them

#### Scenario: Not a folder
- **WHEN** `ot vault tasknotes` names a path that does not exist or is a file
- **THEN** the command exits with code 2 naming the path and the state file is unchanged

#### Scenario: Unlink
- **WHEN** the user runs `ot vault tasknotes --off` and then `ot vault sync`
- **THEN** no note is read or written, the notes keep their `opentodo-id`, and their tasks stay in the account

### Requirement: One note is one task
Every note in the linked folder that TaskNotes counts as a task, by the task tag or task property its settings name, SHALL be one task, matched by the frontmatter key `opentodo-id`. A task note without it SHALL create a task and gain the key on the next write; an id the account does not know SHALL be reported and the note left as it is. Notes SHALL never be read as project files, and a task SHALL live in a note or a line, never both. Tasks created elsewhere SHALL go to project files.

#### Scenario: New note becomes a task
- **WHEN** the user creates `Fix ebook cover.md` in the linked folder with the task tag and syncs
- **THEN** a task "Fix ebook cover" exists in the account and the note's frontmatter holds `opentodo-id` with its id, every other line unchanged

#### Scenario: Notes are not projects
- **WHEN** the linked folder lies inside the vault folder and holds 40 task notes
- **THEN** the sync creates 40 tasks and no project, and writes no project file for them

#### Scenario: Plain note in the folder
- **WHEN** the linked folder holds a note without the task tag or property
- **THEN** the vault does not read, change or report it

### Requirement: The user's TaskNotes settings
The vault SHALL read TaskNotes' settings from `.obsidian/plugins/tasknotes/data.json`, found by walking up from the linked folder, on every sync: field names, statuses and which count as completed, priorities and their weights, the default status and priority, and how task notes are identified. Without the file it SHALL use TaskNotes' documented defaults and print a warning once per sync. A settings file that does not parse SHALL stop the sync before any write or push, naming the file.

#### Scenario: Renamed field
- **WHEN** the TaskNotes settings name the due field `deadline` and a note holds `deadline: 2026-12-01`
- **THEN** the task's deadline is 1 December 2026, and a deadline set in the app is written to the `deadline` key

#### Scenario: Custom status counts as completed
- **WHEN** the settings define a status `shipped` marked completed and the user sets a note's status to `shipped`
- **THEN** the task is completed on the next sync

#### Scenario: Broken settings
- **WHEN** `data.json` is not valid JSON
- **THEN** the sync exits with code 2 naming the file, writes nothing and pushes nothing

### Requirement: Note fields
A note SHALL map title, status (completed or not), priority (by weight, the default priority as 4), scheduled as the do-on date and time, due as the deadline, tags and contexts other than the task tag as labels, the first project link naming a project file as the project, time estimate, recurrence with completed instances, completed date, time entries and the body as the description. Every other key, value and line SHALL be preserved byte for byte; only changed keys SHALL be rewritten.

#### Scenario: Sample note
- **WHEN** a note holds `status: open`, `priority: normal`, `due: 2026-12-01`, `recurrence: DTSTART:20260802;FREQ=YEARLY`, `tags: [financial/maintenance, task]` and `contexts: [home]` with default settings
- **THEN** the task is open, priority 4, deadline 1 December 2026, repeats every year, and has the labels "financial/maintenance" and "home"

#### Scenario: Completion from the app
- **WHEN** the task of a note is completed on the phone and the vault syncs
- **THEN** the note's status is the first completed status, its completed date is that day, `dateModified` is updated, and no other line changes

#### Scenario: Recurring occurrence completed in the note
- **WHEN** a note of a recurring task gains the current occurrence's date in its completed instances and the vault syncs
- **THEN** the occurrence is completed the way the app completes it and the note's scheduled date moves to the next occurrence

#### Scenario: Unsupported value
- **WHEN** a mapped key holds a value the vault cannot read, such as a multi-line block for the title or an RRULE the rule grammar cannot express
- **THEN** that field is reported for the note, the task's field is unchanged, and the note keeps its text

### Requirement: Merging note fields
Note fields SHALL merge like line fields: changed only in the note it is pushed, only in the app it is written, on both sides the app wins and the note's value goes to `tasknotes.conflict.md` in the vault folder. A field the note expresses approximately SHALL count as changed in the note only when its value differs from what the vault writes for the last-synced value. Edits made offline wait for the next sync and converge with every device under the field-level last-writer-wins rule.

#### Scenario: Approximate priority does not bounce
- **WHEN** the user's settings have only `high` above the default and the task is set to priority 2 in the app
- **THEN** the note is written with `high`, and the next sync pushes nothing for the priority

#### Scenario: Both sides changed
- **WHEN** the note's title and the app's title both changed since the last sync
- **THEN** the note gets the app's title, `tasknotes.conflict.md` records the note's title with the note's path, and the output lists the conflict

#### Scenario: Offline edit
- **WHEN** the user edits a note's scheduled date with the server unreachable and syncs later while a phone changed the title meanwhile
- **THEN** the task has the new date and the phone's title on every device, and the note shows both

### Requirement: Deleted, trashed and archived notes
Deleting a note SHALL trash its task when no field of it changed in the app since the last sync, and otherwise write the note again and report it. Trashing or purging the task in the app SHALL delete the note when it is unchanged since the last write, and otherwise keep it, stop syncing it and report a conflict. A note carrying TaskNotes' archive tag SHALL stop syncing and leave its task unchanged; removing the tag SHALL resume it.

#### Scenario: Note deleted in Obsidian
- **WHEN** the user deletes a synced note whose task did not change in the app and syncs
- **THEN** the task is in the account's trash and the output names it

#### Scenario: Trashed in the app while edited
- **WHEN** the task is trashed on the phone while its note's body was edited, and the vault syncs
- **THEN** the note stays on disk, is no longer synced, and the output and `ot vault status` report the conflict

#### Scenario: Archived note
- **WHEN** the user archives a note in TaskNotes and the task's title changes in the app afterwards
- **THEN** the note is not written and the task is not changed by the vault until the archive tag is removed

### Requirement: Part of the day in task lines
A task line SHALL carry the inline field `[daypart:: morning]` or `[daypart:: afternoon]` when the task has that part (OpenSpec `day-parts`), written right after the place of `[evening:: true]` in the field order; an evening task SHALL keep `[evening:: true]` and never carry `[daypart:: …]`. Reading the field SHALL set the part with the evening flag cleared; a line with both SHALL read as Evening. Removing the field SHALL clear the part on the next sync, merged per field like every vault field. Another value SHALL be reported for that line and leave the task's part unchanged.

#### Scenario: Morning task written
- **WHEN** a task "Stretch" due 2026-10-25 is set to Morning
- **THEN** its line is `- [ ] Stretch 📅 2026-10-25 [daypart:: morning] 🆔 <id>`

#### Scenario: Unknown value
- **WHEN** the user writes `[daypart:: night]` on a line
- **THEN** the sync reports the line and the task's part is unchanged

### Requirement: Energy in task lines
A task line SHALL carry the inline field `[energy:: deep|medium|low|minimal]` when the task has an energy, written after `[evening:: true]` and read in any order. Removing the field from a line SHALL clear the energy on the next sync, merged per field like the other inline fields. Any other value SHALL be reported for that line and leave the energy unchanged. The field SHALL be pinned in `docs/vault.md` and the vault's fixture.

#### Scenario: Written
- **WHEN** "Clean the windows" has energy Low and the evening flag
- **THEN** its line ends with `[evening:: true] [energy:: low] 🆔 <id>`

#### Scenario: Read from a file
- **WHEN** the user adds `[energy:: Deep]` to a line and syncs
- **THEN** the task's energy is Deep and the line is rewritten as `[energy:: deep]`

#### Scenario: Invalid value
- **WHEN** a line reads `[energy:: high]`
- **THEN** the sync reports that line and the task's energy is unchanged

### Requirement: Single occurrences in files
An open occurrence record (OpenSpec `recurring-tasks`, "Occurrence records") SHALL be written as an ordinary task line of its project, without `🔁`, and ticking it SHALL complete that occurrence alone, leaving the series line unchanged. Done and skipped records SHALL NOT be added to a file; a ticked occurrence line stays as any ticked line does. Completing the series line SHALL move it to the next occurrence that is not an exception date, as the app does. A line edited in the file that changes a record's do-on date SHALL move that occurrence and never change its occurrence date.

#### Scenario: Moved session in the file
- **WHEN** Wednesday's "Study" occurrence was moved to Thursday in the app and the vault syncs
- **THEN** the project file holds the series line with its current do-on date and a separate line `- [ ] Study 📅 <Thursday> [time:: 18:00] 🆔 <record id>`

#### Scenario: Tick the series past an exception
- **WHEN** the series line `🔁 every day` with `📅 2026-10-12` is ticked and the 13th has a skipped record
- **THEN** after the sync the line reads `📅 2026-10-14`

#### Scenario: Tick a single occurrence
- **WHEN** the user ticks the line of Thursday's moved occurrence and syncs
- **THEN** that occurrence is done in the app, its line stays ticked, and the series line is unchanged

### Requirement: Multi-day flag in task lines
A task drawn as a span (OpenSpec `multi-day-tasks`) SHALL carry the inline field `[span:: true]` written directly after the place of `[evening:: true]` in the vault's field order; the range is the line's `🛫` and `📅` dates. The vault SHALL read the field in any order, `[span:: false]` or its absence clearing the flag when the line changes, and SHALL report a value other than `true` or `false` for that line and leave the task's flag unchanged.

#### Scenario: Span written
- **WHEN** a task "Lisbon trip" is a span from 2026-11-03 to 2026-11-05
- **THEN** its line carries `📅 2026-11-05`, `🛫 2026-11-03` and `[span:: true]` in the vault's field order, and a file without the field round-trips unchanged for tasks that are not spans

#### Scenario: Span made in the file
- **WHEN** the user adds `[span:: true]` to a line with `🛫 2026-11-03` and `📅 2026-11-05` and syncs
- **THEN** the task is a span from 3 to 5 November on every device after their next sync

#### Scenario: Bad value
- **WHEN** a line carries `[span:: soon]`
- **THEN** the sync reports the file, line and reason, and the task's flag is unchanged

### Requirement: Time sector in task lines
A task line SHALL carry the sector (OpenSpec `time-sectors`) as the inline field `[sector:: <period>]`, written after `[evening:: true]` and read in any order, omitted when empty. Removing the field from a line SHALL clear the sector through the vault's merge rules. An invalid period SHALL be reported for that file and line and leave the task's sector unchanged. The vault guide's shared vectors SHALL include a line with a sector.

#### Scenario: Written to the file
- **WHEN** a task "Plan the offsite" in Work has the sector `2026-11` and the vault syncs
- **THEN** its line reads `- [ ] Plan the offsite [sector:: 2026-11] 🆔 <id>`

#### Scenario: Set in the file offline
- **WHEN** the user adds `[sector:: 2026-W46]` to a line while the server is unreachable, then syncs later
- **THEN** the task's sector is `2026-W46` on every device after the sync

#### Scenario: Invalid period
- **WHEN** a line carries `[sector:: 2026-Q7]`
- **THEN** the sync reports the file, line and reason, the task's sector is unchanged, and the rest of the file is synced

### Requirement: Standalone notes in the vault
While a vault's notes are on, each live standalone note the account can read SHALL be one file `Notes/<title>.md` at the vault's root, named by the vault's file-name rules (refused characters as `-`, a clash resolved by a numeric suffix, "Untitled note" for an empty title). The file SHALL start with front matter holding `opentodo-id`, `project` as an Obsidian link to the project's file (absent for a note without a project) and `tags` with the note's labels in the vault's tag spelling; other front-matter keys SHALL be preserved byte for byte. The body SHALL be the note's Markdown. Files SHALL be matched to notes by `opentodo-id`: renaming a file SHALL rename the note, changing `project` SHALL move it, changing `tags` SHALL set its labels (a tag naming no label creating one), and a `.md` file in `Notes/` without `opentodo-id` SHALL create a note titled after the file and gain the front matter on the next sync. A title change in the app SHALL rename the file. A note a viewer of a shared project cannot edit SHALL be written, and its file's edits SHALL be reported and written back from the app, never pushed. Every change SHALL be ordinary note operations from the vault's device, so edits made in the file offline converge with every device under the field-level last-writer-wins rule and the document merge on the next sync.

#### Scenario: Notes written
- **WHEN** the user runs `ot vault init ~/Notes/Tasks` for an account holding the standalone notes "Packing list" in Home and "Wi-Fi" without a project
- **THEN** the folder holds `Notes/Packing list.md` with `project: "[[Home]]"` and `Notes/Wi-Fi.md` without `project`, each with its `opentodo-id` and body

#### Scenario: Rename a file
- **WHEN** the user renames `Notes/Wi-Fi.md` to `Notes/Home network.md` and syncs
- **THEN** the note is titled "Home network" on every device and keeps its id

#### Scenario: New file
- **WHEN** the user creates `Notes/Recipes.md` with two paragraphs and `tags: [cooking]` and syncs
- **THEN** a standalone note "Recipes" with that text and the label cooking exists on every device, and the file gains `opentodo-id`

#### Scenario: Move by front matter
- **WHEN** the user changes `project` of a note's file from `"[[Home]]"` to `"[[Work/Work]]"` and syncs
- **THEN** the note is in Work on every device

#### Scenario: Unknown project link
- **WHEN** a note's `project` names a file that is no project file
- **THEN** the sync reports the note, its project is unchanged, and the file keeps the value

#### Scenario: Viewer's note
- **WHEN** the user is a viewer of a shared project and edits the file of one of its notes
- **THEN** the sync reports the note as read-only, writes the app's text back, and pushes nothing for it

### Requirement: Merging a note's body
The vault SHALL keep each note's last-synced title, project, labels and body. Title, project and labels SHALL merge per field like task fields. The body SHALL merge as text: changed only in the file, it SHALL be pushed as a plain-text write that the next app folds into the note's document; changed only in the app, it SHALL be written to the file; changed on both sides since the last sync, it SHALL be merged line by line against the last-synced body, non-overlapping edits combined and pushed, and when edits overlap the app's lines SHALL be kept and the file's body appended to `Notes/<title>.conflict.md`, listed in the output and by `ot vault status`. A body push SHALL carry the version the vault last pulled, so a body changed on the server meanwhile is merged on the next sync and never overwritten. Edits made offline wait for the next sync and converge.

#### Scenario: Different lines on both sides
- **WHEN** the file gains a line at the end of "Packing list" while a phone edits its first line, both since the last sync
- **THEN** after the sync the note holds both edits on every device and in the file, and no conflict is reported

#### Scenario: Same line on both sides
- **WHEN** the file and the app both changed the second line of a note since the last sync
- **THEN** the note keeps the app's line, `Notes/<title>.conflict.md` gains the file's body, and the sync reports one conflict

#### Scenario: Changed on the server during the sync
- **WHEN** a phone edits the note after the vault pulled and before its body push
- **THEN** the push is refused as stale, nothing is overwritten, and the next sync merges the three versions

### Requirement: Links between note files
On write, a link to a note or a project in a note's Markdown (`[text](?note=<id>)`, `[text](?project=<id>)`) SHALL be written as a relative Markdown link to that note's or project's file when it exists, and on read a relative link to a vault file holding an `opentodo-id` SHALL be read back as the id form. Links to tasks, links to items without a file and every other link SHALL be kept as written. A round trip of a note without edits SHALL leave its Markdown in the app unchanged.

#### Scenario: Link opens in Obsidian
- **WHEN** the note "Trip" links to the note "Ferry times" and the vault writes it
- **THEN** `Notes/Trip.md` holds `[Ferry times](Ferry%20times.md)`, and the app still shows the link to the note after the next sync

#### Scenario: Link written in the file
- **WHEN** the user adds `[Home](../Home.md)` to a note's file and syncs
- **THEN** the note's Markdown in the app holds `[Home](?project=<Home's id>)` and shows a link to the project

### Requirement: Deleting and trashing note files
Deleting a note's file SHALL move the note to the Trash when nothing changed on it in the app since the last sync, and SHALL otherwise write the file again and report it. A note trashed or purged in the app SHALL lose its file when the file is unchanged since the last write, and SHALL have the file renamed `<title>.conflict.md` when it is not. A note restored from the Trash SHALL be written again. The checks of "Watch mode" before each write or removal SHALL apply to note files.

#### Scenario: File deleted
- **WHEN** the user deletes `Notes/Recipes.md` and nothing changed on the note in the app since the last sync
- **THEN** the note is in the Trash on every device and the output names it

#### Scenario: Deleted while edited in the app
- **WHEN** the user deletes a note's file while a phone edited the note since the last sync
- **THEN** the note stays, its file is written again with the phone's text, and the output says it was restored

#### Scenario: Trashed in the app while edited
- **WHEN** a note is trashed on a phone and its file was edited since the last sync
- **THEN** the file is renamed `<title>.conflict.md` and the note stays in the Trash

### Requirement: Turning notes on and off
`ot vault init` SHALL turn notes on. A vault created by an earlier version SHALL keep syncing without notes until `ot vault notes on`, which SHALL write every note on the next sync and create notes from `.md` files already in `Notes/` without `opentodo-id`. `ot vault notes off` SHALL stop reading and writing `Notes/`, keep the files and keep the last-synced values, so turning notes on again creates no duplicate. The choice SHALL be the optional `notes` member of `.opentodo/state.json`, ignored by older versions. Both commands SHALL work offline, change only the state file and apply on the next sync. `ot vault sync` SHALL count notes written, created, changed and trashed in its output and its `--json` object, and the commands SHALL appear in `ot schema`.

#### Scenario: Existing vault
- **WHEN** a vault made by an earlier version syncs with this version
- **THEN** no `Notes/` folder is written until the user runs `ot vault notes on`

#### Scenario: Off and on again
- **WHEN** the user runs `ot vault notes off`, syncs, runs `ot vault notes on` and syncs
- **THEN** the files in `Notes/` are matched to their notes by `opentodo-id` and no note is created twice

#### Scenario: Sync output
- **WHEN** the user edits one note's file and creates another, and syncs with `--json`
- **THEN** the object reports one note created and one note changed

### Requirement: Note limits and encryption in the vault
A sync SHALL stop before any write or push, naming the file, when a note's body exceeds 64 KB or the vault would hold more than 5,000 notes, with the state file unchanged; `ot vault notes on` on an account over a limit SHALL report it on the next sync and write nothing. For an encrypted account the vault SHALL decrypt a note's title, body and labels on the machine and encrypt every value it pushes, as for tasks; a value that does not decrypt SHALL be written as the encrypted placeholder and never pushed back.

#### Scenario: Note too large
- **WHEN** a note's file grows past 64 KB and the user syncs
- **THEN** the command exits with code 2 naming the file and the limit, nothing is pushed and no file is written

#### Scenario: Encrypted note
- **WHEN** an unlocked encrypted account edits a note's file and syncs
- **THEN** the server receives only ciphertext for the body, and every unlocked device shows the edit

### Requirement: Refused changes

The vault SHALL announce the sync feature `invalid_ops`, so the server refuses an operation it cannot accept on its own and applies the rest of the sync. A sync SHALL report each refused operation as a warning naming the field, the entity and the server's reason, SHALL NOT fail because of it, and SHALL write the file from the server's value of that field. The vault SHALL NOT keep a refused operation to send again.

#### Scenario: A value the server refuses

- **WHEN** a sync pushes a task line whose priority the server refuses as `invalid` together with a new due date
- **THEN** the sync succeeds with a warning that names the priority and `invalid`, the server holds the new due date and its own priority, the line shows both, and the next sync is idle

### Requirement: Vault sync in the Obsidian plugin
The OpenTodo plugin for Obsidian SHALL offer, in its settings, to sync one folder inside the Obsidian vault (default `OpenTodo/`) as a vault: on a folder without `.opentodo/` it SHALL do what `ot vault init` does (refusing a folder that holds Markdown files unless the user confirms adopting them), and on a folder with a state file it SHALL continue from it. It SHALL apply the same file format, merge and conflict rules, limits and encrypted-account rules as `ot vault`, read and write the same state file, and exchange as the same kind of device (`vault:<id>`) over the sync route with the plugin's `full` token, so a folder synced by the plugin can later be synced by `ot vault` and the other way round. It SHALL sync when the plugin loads, after a file in the folder has been stable for one second following a change, every 30 seconds while Obsidian is visible, and on the command "Sync vault with OpenTodo now"; it SHALL not sync while Obsidian is closed or in the background, and the settings tab SHALL say so. A failed sync SHALL change no file and no state, be shown with its reason, and be retried with growing intervals. A folder with a TaskNotes folder linked SHALL be refused with a message naming `ot vault`. For the same inputs, the plugin's engine and `ot vault` SHALL push the same operations and write the same bytes, which shared vectors verify.

#### Scenario: Phone-only user
- **WHEN** a user with Obsidian only on an iPhone turns on vault sync for `OpenTodo/` and the account holds the projects Home and Work
- **THEN** the folder holds `Home.md`, `Work.md` and `.opentodo/state.json`, and ticking a line in `Home.md` completes the task on every device after the next sync

#### Scenario: App change reaches the phone
- **WHEN** Obsidian is open on the phone with vault sync on and a task is created in Home on the laptop
- **THEN** `Home.md` on the phone holds the new line within about 30 seconds

#### Scenario: Offline edit
- **WHEN** the user edits three lines with no connection and the network returns while Obsidian is visible
- **THEN** the next sync pushes the three edits and they converge with edits made elsewhere under the field-level last-writer-wins rule

#### Scenario: Same result as ot vault
- **WHEN** the shared sync vectors run
- **THEN** for every case the plugin's engine and `ot vault` produce the same pushed operations, the same file bytes, the same conflict files and the same state

#### Scenario: Locked encrypted account
- **WHEN** the account is encrypted and the plugin is locked
- **THEN** the sync is skipped with "Unlock OpenTodo to sync the vault", no request is sent and no file changes

#### Scenario: TaskNotes linked
- **WHEN** the chosen folder's state file has a TaskNotes folder linked
- **THEN** the plugin refuses to sync it and names `ot vault`

#### Scenario: File not downloaded yet
- **WHEN** iCloud has not downloaded `Work.md` yet and only its placeholder is present
- **THEN** the sync skips `Work.md` with a report, and no task of Work is trashed

### Requirement: One syncing device per vault folder
The vault state file SHALL record which installation syncs the folder (`owner`: its kind, `cli` or `obsidian`, a random installation id and a readable label) and until when (`lease_until`, five minutes after its last sync; `ot vault watch` and the plugin renew it on every cycle). `ot vault sync`, `ot vault watch` and the plugin SHALL refuse to sync a folder whose state names another installation, before any request, with error code `vault_owned` (exit 2 for `ot`) and a message naming the owner's label and whether its lease is still running. Taking over (`--take-over` on `sync` and `watch`, "Take over syncing here" in the plugin) SHALL give the folder a new device id and owner and run a first sync that compares every known line with the server's values, keeping the server's value for any field that differs and writing the file's line to the conflict file, and creating tasks for lines without an id. A state without an owner SHALL be owned by the first installation that syncs it. `--take-over` SHALL appear in `ot schema` and `ot help --json`.

#### Scenario: Replicated folder, two devices
- **WHEN** `ot vault watch` runs on the laptop for a folder that Obsidian Sync also replicates to the phone, and the phone's plugin has vault sync on for the same folder
- **THEN** the phone's plugin shows "Synced by laptop" and sends nothing, and an edit made on the phone reaches OpenTodo through the laptop's next sync

#### Scenario: Owner gone
- **WHEN** the laptop that owned the folder is retired and the user picks "Take over syncing here" on the phone
- **THEN** the phone syncs the folder from then on as a new vault device, no task is created twice, and any line whose fields differ from the server is listed in the conflict file

#### Scenario: Refused on the command line
- **WHEN** the user runs `ot vault sync` on a folder the phone's plugin owns
- **THEN** no request is sent, the exit code is 2, the error code is `vault_owned` and the message names the phone and `--take-over`

#### Scenario: Older state file
- **WHEN** `ot vault sync` runs on a folder whose state was written before this change
- **THEN** the sync runs, and the state now names this installation as the owner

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

### Requirement: SilverBullet format
`ot vault init --format silverbullet <dir>` SHALL make a vault whose files follow SilverBullet's conventions; `--format obsidian` and no flag SHALL keep the Obsidian format of "Task lines" and "Project files and folders", and a vault's format SHALL never change after it is made. In the SilverBullet format:
- A task SHALL be a `-` or `*` list line with a checkbox followed by text; the bullet SHALL be kept as written. `[x]` and `[X]` SHALL be completed; any other state without `:` (`[DOING]`) SHALL be an open task whose state stays on the line while the task is open, and a task completed in the app SHALL be written `[x]`. A checkbox with nothing after it SHALL NOT be a task yet.
- Fields SHALL be SilverBullet attributes, written `[name: value]` with strings in double quotes, numbers and booleans bare, and read with one colon or two, quoted or not: `due`, `time`, `tz`, `start`, `someday`, `deadline`, `estimate`, `evening`, `daypart`, `span`, `energy`, `sector`, `priority` (1 to 3), `repeat`, `blocked` (ids separated by commas), `created`, `completed` (the completion date), the read-only `origin`, `location`, `tracked` and `field:<name>`, and `ot` for the task id, written last. Values SHALL mean and be checked as the Obsidian fields of the same meaning, with the same reports for values that do not parse, naming the attribute. `#tags` SHALL be labels. Other attributes, empty values, a priority that is not a number from 1 to 4, `[[links]]` and Obsidian's emoji SHALL be kept on the line as written and never synced.
- A project with live sub-projects SHALL keep its file `<name>.md`, its sub-projects SHALL be in the folder `<name>/` beside it, and a file in a folder SHALL belong to the project of the file beside that folder; `<name>/<name>.md` SHALL be a sub-project named like its parent. The folder `Library/` at the top SHALL never be read, and a top-level project with sub-projects named Library SHALL get the folder `Library 2/`.
- A note's checklist line SHALL be written `+ [ ]` so it is never read as a subtask.
- A TaskNotes folder SHALL be refused, with exit code 2 and nothing changed. A whole vault (`--whole`) in this format SHALL be a SilverBullet space, as "Tagged lines in a SilverBullet space" says.
- The vault's state SHALL be written as format version 3, which earlier versions of `ot` and the Obsidian plugin refuse, and a SilverBullet space's as version 4; an Obsidian vault's state SHALL stay version 2.

The vault syncs from its local files and state, so these rules apply on its next sync wherever it runs, offline included, and its ops converge with every device as any other vault edit does: the format changes only how lines are written, never which ops are sent.

#### Scenario: Line written in the SilverBullet format
- **WHEN** a SilverBullet vault prints a task "Submit statistics" with the label Work, do-on 2026-12-21 and priority 1
- **THEN** its line is `- [ ] Submit statistics #work [due: "2026-12-21"] [priority: 1] [ot: "<id>"]`

#### Scenario: Attribute typed in SilverBullet
- **WHEN** the user changes that line's `[due: "2026-12-21"]` to `[due: 2026-12-22]` and syncs
- **THEN** the task's do-on date is 2026-12-22 on every device and the line is written back with the date quoted

#### Scenario: Custom state kept
- **WHEN** the user changes `- [ ]` to `* [DOING]` on a task line and syncs, and later the task is renamed in the app
- **THEN** the task stays open, and the line written with the new title still starts with `* [DOING]`

#### Scenario: Completed in the app
- **WHEN** a task whose line is `* [DOING] …` is completed on a phone
- **THEN** the line becomes `* [x] …` with `[completed: "<date>"]`

#### Scenario: Line being typed
- **WHEN** SilverBullet saves `Work.md` while it ends with `* [ ]`
- **THEN** no task is created for that line and the line is left as it is

#### Scenario: Page keeps its place
- **WHEN** a sub-project Launch is added to Work in the app
- **THEN** Work's file stays `Work.md` and Launch's file is `Work/Launch.md`

#### Scenario: New page in a folder
- **WHEN** the user creates `Work/Hiring.md` with a task line and syncs
- **THEN** a project Hiring exists under Work, holding the task

#### Scenario: Library left alone
- **WHEN** the vault folder holds `Library/Config.md` with a task line
- **THEN** no project or task is created from it and the file is not changed

#### Scenario: Older reader refused
- **WHEN** an `ot` from before this change, or the Obsidian plugin, opens a SilverBullet vault
- **THEN** it refuses the folder as written by a newer version and changes nothing

#### Scenario: Whole vault refused
- **WHEN** the user runs `ot vault tasknotes ~/notes --vault ~/space` on a SilverBullet space
- **THEN** the command exits with code 2, says the space is a whole vault that syncs task lines in place, and links nothing

### Requirement: Won't do in files
A line `- [-]` (the Obsidian Tasks "cancelled" checkbox) SHALL be a task line in the Obsidian format, in project files and in a whole vault. It SHALL read as a task closed as won't do (`completed_at` set and `skipped` true), closed at 12:00 local on its `❌` date when present and at the sync time otherwise; `❌ <date>` SHALL be a field of the line, no longer kept as text. A won't-do task SHALL be written `- [-] … ❌ <date>`. Changing a line between `[ ]`, `[x]` and `[-]` SHALL reopen, complete or close the task as won't do. On a recurring line, `[-]` SHALL skip the current occurrence: the series moves to its next occurrence and the skipped occurrence is recorded as skipped, not done. The SilverBullet format SHALL keep writing `[x]` for a won't-do task and SHALL not change its mark. The Go engine and the Obsidian plugin's engine SHALL read and write these lines identically, pinned by the shared line vectors. Like every vault change, the result syncs as ordinary operations and converges by last-writer-wins; a device offline meanwhile receives it on its next sync.

#### Scenario: Cancel a line in Obsidian
- **WHEN** the user changes `- [ ] Call Anna 🆔 <id>` to `- [-] Call Anna ❌ 2026-12-27 🆔 <id>` and syncs
- **THEN** the task is closed as won't do at 12:00 local on 2026-12-27, and the app shows it faint among completed tasks

#### Scenario: Won't do in the app
- **WHEN** the user marks a task Won't do in the app on 2026-12-27 and the vault syncs
- **THEN** its line reads `- [-] … ❌ 2026-12-27 🆔 <id>`

#### Scenario: Cancel a recurring line
- **WHEN** a line with `🔁 every week` and `📅 2026-12-28` is changed to `- [-]` and synced
- **THEN** the line reads `- [ ]` with `📅 2027-01-04`, and no done occurrence is added

#### Scenario: Existing cancelled lines
- **WHEN** a project file already holds `- [-] Old idea ❌ 2026-03-01` from before this change and syncs
- **THEN** a task "Old idea" is created closed as won't do, and no open task appears

#### Scenario: SilverBullet
- **WHEN** a won't-do task is written in the SilverBullet format
- **THEN** its line reads `* [x]` and a later sync leaves the task won't do

### Requirement: Tagged lines in a SilverBullet space
`ot vault init --whole --format silverbullet <space>` SHALL make a SilverBullet space a whole vault in which only the task lines that carry its tag are tasks: `#ot`, or the tag given with `--tag <name>`, case ignored. Such a line on any page of the space SHALL become a task, get its `[ot: "<id>"]` and sync both ways in the SilverBullet format, and the page SHALL be the task's origin, imported from SilverBullet with the page's name. A task line without the tag, a line whose only text is the tag, and every other line SHALL never be read or changed. The space's folders SHALL NOT be projects: a new tagged line's task SHALL be in the Inbox unless the line carries `[project: "<path or name>"]` (one colon or two, quoted or not), a line that names no project SHALL leave its task in the project it is in, and a task moved to another project in the app SHALL keep its line, which gets `[project: "…"]`. Tasks made in the app SHALL NOT be written to the space: they reach SilverBullet through a vault folder. Hidden folders, `Library/`, any folder that is a vault of its own (a vault folder made by `ot vault init` inside the space), template pages (tagged `meta/template`), code blocks and quotes SHALL NOT be read, and a tagged line under an untagged task line SHALL NOT be a subtask of a tagged line above them. A tagged line that is removed, or loses its tag, SHALL count as removed. Every other rule of "Whole Obsidian vault" SHALL apply as it is: every byte of a page outside the task lines kept, a page copied to `.opentodo/backup/` before its first change, a line written again only when its task changed in the app, conflicts in `.opentodo/conflicts/`, the line of a task trashed in the app taken out, pages held while being saved, and the trash brake. A line written again from the app SHALL keep its indentation, line end, bullet, its custom state while the task is open, its tag as spelled and the text the app does not keep, and SHALL show no read-only value the line did not show. The space's state SHALL be written as format version 4, which earlier versions of `ot` refuse. `--tag` without `--whole --format silverbullet`, or with a name that is not a tag, SHALL be refused with exit code 2 and nothing changed.

The space syncs from its local files and state, so these rules apply on its next sync wherever it runs, offline included, and its ops converge with every device as any other vault edit does.

#### Scenario: A tagged line in a journal page
- **WHEN** the space's first sync reads `Journal/2026-12-29.md` holding prose, `- [ ] Buy milk` and `* [ ] Call Anna #ot [due: "2026-12-30"]`
- **THEN** a task "Call Anna" due on 2026-12-30 is in the Inbox, imported from SilverBullet with the page `Journal/2026-12-29`, its line ends with `[ot: "<id>"]`, no task is made for "Buy milk", and every other byte of the page is unchanged

#### Scenario: Project named on the line
- **WHEN** a meeting page holds `- [ ] Send the offer #ot [project: "Work"]`
- **THEN** the task is in the project Work and no project is made for the page's folder

#### Scenario: Changed in the app
- **WHEN** that task is renamed on the phone and moved to Home
- **THEN** only its line is written again, with the new title, `#ot` and `[project: "Home"]`, and it stays on its page

#### Scenario: Ticked on the page
- **WHEN** the user ticks a tagged line in SilverBullet
- **THEN** the task is completed on every device

#### Scenario: A vault folder inside the space
- **WHEN** the space holds `Tasks/`, a vault folder made with `ot vault init --format silverbullet`
- **THEN** the space reads none of its pages, and the tasks captured from the space appear there like every other task

#### Scenario: Another tag
- **WHEN** the space was made with `--tag todo` and a page holds `- [ ] Draft the talk #Todo` and `- [ ] Not mine #ot`
- **THEN** only "Draft the talk" becomes a task, and a line written again keeps `#Todo`

#### Scenario: Older ot refused
- **WHEN** an `ot` from before this change opens the space
- **THEN** it refuses the folder as written by a newer version and changes nothing

#### Scenario: Tag outside a space
- **WHEN** the user runs `ot vault init ~/space/Tasks --format silverbullet --tag ot`
- **THEN** the command exits with code 2, says `--tag` works with `--whole --format silverbullet` only, and creates no state

### Requirement: Lines sent before in a whole vault
In a whole vault, a task line without `🆔` whose `[opentodo:: <link>]` names a live task of the account with no line yet SHALL take that task's id instead of making a new task, and SHALL be written again from the app. Its task SHALL keep its project and values, except that a tick made in the note SHALL complete an open task. Other lines with a link SHALL be new tasks, and a line naming the Inbox SHALL say `[project:: Inbox]`.

#### Scenario: A line sent before is turned on
- **WHEN** `Work/Acme/Meeting.md` holds `- [ ] Call Bob tomorrow [opentodo:: https://todo.example.com/?task=t-bob]`, sent to the Inbox task "Call Bob" due 3 November, and the whole vault's first sync runs
- **THEN** the line reads `- [ ] Call Bob [opentodo:: https://todo.example.com/?task=t-bob] [project:: Inbox] 📅 2026-11-03 🆔 t-bob`, no task is created for it and `OpenTodo.md` is not written

#### Scenario: Ticked in the note
- **WHEN** a sent line is `- [x]` and its task is open in the app at that first sync
- **THEN** the task is completed and the line is written from the app with its done date

#### Scenario: Completed in the app
- **WHEN** a sent line is `- [ ]` and its task was completed in the app
- **THEN** the task stays completed and the line is written `- [x]`

#### Scenario: Two lines link one task
- **WHEN** a second line of the vault links the same task, or a line links a task that is not in the account
- **THEN** that line becomes a new task, as any new line

#### Scenario: Moved to the Inbox in the app
- **WHEN** a task with a line in `Work/Plan.md` is moved to the Inbox in the app
- **THEN** its line gets `[project:: Inbox]`
