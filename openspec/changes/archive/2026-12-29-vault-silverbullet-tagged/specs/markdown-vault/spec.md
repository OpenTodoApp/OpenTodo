# Delta for markdown-vault

## MODIFIED Requirements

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

## ADDED Requirements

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
