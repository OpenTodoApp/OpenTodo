## ADDED Requirements

### Requirement: SilverBullet format
`ot vault init --format silverbullet <dir>` SHALL make a vault whose files follow SilverBullet's conventions; `--format obsidian` and no flag SHALL keep the Obsidian format of "Task lines" and "Project files and folders", and a vault's format SHALL never change after it is made. In the SilverBullet format:
- A task SHALL be a `-` or `*` list line with a checkbox followed by text; the bullet SHALL be kept as written. `[x]` and `[X]` SHALL be completed; any other state without `:` (`[DOING]`) SHALL be an open task whose state stays on the line while the task is open, and a task completed in the app SHALL be written `[x]`. A checkbox with nothing after it SHALL NOT be a task yet.
- Fields SHALL be SilverBullet attributes, written `[name: value]` with strings in double quotes, numbers and booleans bare, and read with one colon or two, quoted or not: `due`, `time`, `tz`, `start`, `someday`, `deadline`, `estimate`, `evening`, `daypart`, `span`, `energy`, `sector`, `priority` (1 to 3), `repeat`, `blocked` (ids separated by commas), `created`, `completed` (the completion date), the read-only `origin`, `location`, `tracked` and `field:<name>`, and `ot` for the task id, written last. Values SHALL mean and be checked as the Obsidian fields of the same meaning, with the same reports for values that do not parse, naming the attribute. `#tags` SHALL be labels. Other attributes, empty values, a priority that is not a number from 1 to 4, `[[links]]` and Obsidian's emoji SHALL be kept on the line as written and never synced.
- A project with live sub-projects SHALL keep its file `<name>.md`, its sub-projects SHALL be in the folder `<name>/` beside it, and a file in a folder SHALL belong to the project of the file beside that folder; `<name>/<name>.md` SHALL be a sub-project named like its parent. The folder `Library/` at the top SHALL never be read, and a top-level project with sub-projects named Library SHALL get the folder `Library 2/`.
- A note's checklist line SHALL be written `+ [ ]` so it is never read as a subtask.
- A whole vault (`--whole`) and a TaskNotes folder SHALL be refused, with exit code 2 and nothing changed.
- The vault's state SHALL be written as format version 3, which earlier versions of `ot` and the Obsidian plugin refuse; an Obsidian vault's state SHALL stay version 2.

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
- **WHEN** the user runs `ot vault init ~/space --whole --format silverbullet`
- **THEN** the command exits with code 2, says a whole vault works with the Obsidian format only, and creates no state

## MODIFIED Requirements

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
