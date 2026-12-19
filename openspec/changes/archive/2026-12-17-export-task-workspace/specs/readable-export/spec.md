## MODIFIED Requirements

### Requirement: Spreadsheet files of tasks and notes
Settings → Data SHALL offer, for every account, a tasks CSV and a notes CSV built on the device the same way. Each file SHALL be UTF-8 with a byte order mark, lines ending in CRLF, a header row, and each field quoted when it holds a comma, a quote, a carriage return or a line feed, a quote inside doubled. A cell that starts with `=`, `+`, `@`, a tab or a carriage return, or with `-` not followed by a space, a tab or a digit, after any number of `'`, SHALL get one more `'` in front, so spreadsheet apps do not run it as a formula; a Markdown list item (`- item`) and a negative number (`-30`) SHALL stay as they are. The tasks file SHALL have the columns `id`, `title`, `description`, `project`, `section`, `parent`, `priority`, `due_date`, `due_time`, `labels`, `completed_at`, `created_at`, `recurrence`, `reminder`, `deadline`, `start`, `workspace` and `workspace_id` (names where the export holds ids, label names joined with ", " and a name holding a comma or quote quoted inside the cell, times in ISO 8601 UTC, pending reminders as minutes before or an instant), so the CSV importer reads it again. A task's workspace SHALL be the one the app places it in: its project's (a sub-project's root project's) when it has one, else its parent task's, else its own; none, or a workspace the account is no longer in, SHALL be the default workspace. A task without a title SHALL be left out and counted. The notes file SHALL have `id`, `title`, `project`, `labels`, `created_at` and `description`. Rows in the Trash SHALL be left out. On an account without encryption the files carry what the server serves; on an encrypted account the content comes from the device as for the readable JSON.

#### Scenario: Quoting
- **WHEN** a task is titled `Buy "milk", eggs` and its note has two lines
- **THEN** the title field is written `"Buy ""milk"", eggs"`, the note field is quoted with its line break kept, and every row ends in CRLF

#### Scenario: A formula-looking title
- **WHEN** a task is titled `=1+1 is two`, another `-A1*2`, and a note starts with `- gloves`
- **THEN** the title cells are `'=1+1 is two` and `'-A1*2`, and the note is written as it is

#### Scenario: Opens in a spreadsheet
- **WHEN** the tasks file is opened in a spreadsheet app
- **THEN** it starts with the UTF-8 byte order mark, so accented and non-Latin text reads correctly

#### Scenario: Imports again
- **WHEN** the tasks file is imported as CSV
- **THEN** every task arrives with its title (`=1+1 is two` without the added `'`), project, section, labels (`Errands, town` as one label), priority, due date, completion, recurrence, reminders, deadline and start

#### Scenario: The workspace of each task
- **WHEN** an account has the workspaces Home (its default) and Work, a task in a sub-project of a Work project, its subtask, and an Inbox task with no workspace
- **THEN** the first two rows end with `Work` and Work's id, and the Inbox task's with `Home` and Home's id
