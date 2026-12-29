## MODIFIED Requirements

### Requirement: Planning fields in list output
`ot list` and its siblings SHALL accept `--someday` (open tasks parked in Someday), `--anytime` (open tasks neither scheduled nor parked, and not held back by a task above them as `subtasks` "Subtasks follow their parent in Anytime" says) and `--blocked` (open tasks waiting for an open task), evaluated on the client from the task fields with the same rules as the app's views, combinable with `--project` and `--limit`. The human table SHALL add a `BY` column with the deadline when any listed task has one, mark a deadline that has passed like an overdue date, and append `(someday)`, `starts <date>`, `evening` and `waiting` to the `DUE` cell when they apply; `--json` output SHALL carry `deadline`, `start`, `evening`, `blocked_by` and `location` on every task, and the `task` schema of `ot schema` SHALL describe them within output version 1.

#### Scenario: Someday list
- **WHEN** the user runs `ot list --someday`
- **THEN** only open tasks with `start: "someday"` are printed, each marked `(someday)` in the table

#### Scenario: Deadline column
- **WHEN** one of the listed tasks has a deadline of 2026-11-06
- **THEN** the table has a `BY` column showing `2026-11-06` on that row and blank on the others, and a deadline earlier than today is marked overdue

#### Scenario: Schema describes the fields
- **WHEN** an agent runs `ot schema --json` on a machine with no profile and no network
- **THEN** the `task` schema lists `deadline`, `start`, `evening`, `blocked_by` and `location` with their types, and the `add` and `edit` commands list the new flags

#### Scenario: Skill file names the flags
- **WHEN** an agent runs `ot skill`
- **THEN** the text tells it to use `--start`, `--deadline`, `--evening` and `--blocked-by` for planning instead of forcing a due date on every task, and names `--location`

#### Scenario: Anytime follows the parent
- **WHEN** the user runs `ot list --anytime` and the undated subtask "Buy strings" belongs to "Learn the cello", parked in Someday
- **THEN** neither task is printed
