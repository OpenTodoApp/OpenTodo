## ADDED Requirements

### Requirement: Week ahead template
The Week ahead template SHALL create four unpinned saved filters over the due date, each with its rule, and one pinned board of the four in this order: **Today** `due <= today` (overdue included) with due today, **Tomorrow** `tomorrow` with due tomorrow, **Rest of the week** `due > tomorrow & due <= this week` with due in two days, and **Later** `due > this week` with due next week. Each query SHALL parse under the published grammar on the client and the server.

#### Scenario: Columns by due date
- **WHEN** on Wednesday 2026-10-14, with weeks from Monday, the board shows tasks due 2026-10-12, 2026-10-14, 2026-10-15, 2026-10-17 and 2026-10-22 and one undated task
- **THEN** the first two are in Today, then one each in Tomorrow, Rest of the week and Later, and the undated task is in none

## MODIFIED Requirements

### Requirement: On-drop rule
A list view SHALL carry an optional on-drop rule of at most one choice per kind: `add_labels` and `remove_labels` (label ids), `priority` (1 to 4), `due` (`today`, `tomorrow`, `next-week`, `clear`, or `{in_days: n}` from 0 to 365 days after today; a drop keeps the due time), `start` (`someday`, `clear`), `section` (a project id and one of its sections or none) and `state` (`complete`, `reopen`). It SHALL be edited on the board, synced as one view field that works offline and converges whole by last-writer-wins, and SHALL act only on a drop.

#### Scenario: Edit a column's rule
- **WHEN** the user opens Arrange on a board, chooses Rule on the panel "Errands" and sets "add label errand" and "due today"
- **THEN** the panel shows that it has a rule, its description reads "Adds errand, due today", and the rule is present on other devices after sync

#### Scenario: Rule set offline
- **WHEN** the device is offline and the user gives a column the rule "priority 1"
- **THEN** a card dropped into that column at once gets priority 1, and both the rule and the priority change reach other devices after the network returns

#### Scenario: Rule names a deleted label
- **WHEN** a rule adds the label "errand" and that label is deleted afterwards
- **THEN** the rule editor shows the label as removed, a drop adds nothing for it, and the other parts of the rule still apply

#### Scenario: Day after tomorrow
- **WHEN** on Wednesday 2026-10-14 a task due 2026-10-22 at 09:30 is dropped on a column whose rule is `due: {in_days: 2}`
- **THEN** it is due Friday 2026-10-16 at 09:30
