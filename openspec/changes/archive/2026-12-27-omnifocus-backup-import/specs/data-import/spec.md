## ADDED Requirements

### Requirement: OmniFocus backup structure and attributes
The server SHALL import OmniFocus's backup or database package as the named format `omnifocus-backup`: a ZIP of a `.ofocus-backup` or `.ofocus` package, whose transaction archives are named `<14 digits>=…zip` and each hold a `contents.xml` in the namespace `http://www.omnigroup.com/namespace/OmniFocus/v2`, or a single such `contents.xml`. It SHALL be detected by that layout or that namespace. Transactions SHALL be applied in name order, honouring `add`, `update` and `delete` and ignoring `reference`. The mapping SHALL be:
- folders to projects, nested folders and the projects in a folder to its sub-projects;
- projects to projects (done or dropped ones archived with a warning, on-hold ones active with a warning);
- actions and action groups to tasks and subtasks in their project, actions in the Inbox to the Inbox or the target project;
- the order of folders, projects and actions within each level kept as OmniFocus ranks it;
- the context and every tag of an action to labels;
- `start` to the start date, `due` to the due date and time, `planned` to the due date with `due` then the deadline, `completed` to `completed_at`, a dropped action completed with a warning;
- `estimated-minutes` to the estimate, `flagged` to priority 1, the note's text to the description;
- `repetition-rule` to a recurrence rule, "after completion" when the repetition method repeats from completion; a rule that cannot be expressed SHALL leave the task without a repeat and warn with the rule.

The source id SHALL be the OmniFocus id, so importing a newer backup skips what was imported. Choosing `omnifocus-csv` for a backup, or `omnifocus-backup` for a CSV export, SHALL read the file in the format it is. Imports run on the server and write ordinary ops, so offline behaviour and convergence are those of any import.

#### Scenario: Folders, projects and order
- **WHEN** a backup has folder "Work" holding project "Launch" with actions ranked "Write copy", "Review", "Ship", and the XML lists them in another order
- **THEN** "Launch" is created as a sub-project of "Work" and its tasks are in the order "Write copy", "Review", "Ship"

#### Scenario: Repeats
- **WHEN** an action has `repetition-rule` `FREQ=WEEKLY;INTERVAL=2` with method `fixed`, and another `FREQ=DAILY` with method `start-after-completion`
- **THEN** the first task repeats every 2 weeks and the second every day after completion

#### Scenario: Later transactions win
- **WHEN** the master names an action "Draft" and a later dated transaction updates it to "Final draft" and deletes another action
- **THEN** the import creates "Final draft" and not the deleted action

#### Scenario: Format chosen for the other OmniFocus file
- **WHEN** someone picks OmniFocus in "Switching from…" (format `omnifocus-csv`) and uploads a compressed backup
- **THEN** the preview reports `omnifocus-backup` and reads its folders and repeats

#### Scenario: Re-import of a newer backup
- **WHEN** a backup was imported and a newer backup of the same database is imported
- **THEN** the items already imported are reported as `skip` with reason `already_imported`

### Requirement: OmniFocus backup limits
An OmniFocus backup SHALL be read in memory under the archive limits: at most 1,000 entries in the outer archive and in each inner one, and all archives together unpacked to at most ten times the upload limit, counted while reading. Unsafe entry names SHALL be refused. The XML SHALL be refused when it has a document type declaration, is nested more than 64 elements deep or is not well formed, and entity references other than the predefined five SHALL not be expanded. A package that is encrypted SHALL be refused with a message telling how to export a readable backup. A refused file SHALL write nothing and create no job.

#### Scenario: Archive bomb
- **WHEN** a backup ZIP holds a transaction ZIP that unpacks past ten times the upload limit
- **THEN** the preview fails saying the archive is too large when unpacked, and nothing is imported

#### Scenario: Entity expansion
- **WHEN** a `contents.xml` declares a DOCTYPE with entities
- **THEN** the preview fails as an unreadable file and no entity is expanded

#### Scenario: Encrypted database
- **WHEN** the uploaded package holds an `encrypted` file or transactions that are not ZIP archives
- **THEN** the preview fails saying the database is encrypted and how to export a backup document
