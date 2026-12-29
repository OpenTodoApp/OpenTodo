## MODIFIED Requirements

### Requirement: Subtasks follow their parent in Anytime
An open subtask SHALL be left out of Anytime while its parent, or any open task above it, is planned or blocked: it has a do-on date (past, today or ahead), a deadline, a start (Someday or any date, including one that has come) or a time sector of any period, or it is blocked by an open task. A completed task above SHALL NOT hold a subtask back. The subtask's own fields SHALL NOT be changed: a subtask with a date of its own SHALL be listed by that date as before, and an undated one SHALL return to Anytime by itself, with its own start, sector, dates and blockers, once no open task above it is planned or blocked, or it loses its parent. The parent itself SHALL be decided by its own fields as before, so an undated blocked parent stays in Anytime, dimmed. Today and Upcoming SHALL keep deciding per task, so the parent is listed on its day and no subtask is listed a second time for it. There SHALL be no setting for this. The rule SHALL be derived on the device from synced rows without any write, so it works offline and every device agrees once it has synced, and the agent tools and `ot` SHALL list Anytime by the same rule, checked by one shared set of test vectors.

#### Scenario: Parent parked in Someday
- **WHEN** "Learn the cello" with the undated subtask "Buy strings" is moved to Someday
- **THEN** Anytime lists neither, and "Buy strings" still has no start of its own

#### Scenario: Parent due tomorrow
- **WHEN** "Service the boiler", due tomorrow and repeating monthly, has the undated subtasks "Bleed the radiators" and "Check the pressure"
- **THEN** Anytime lists neither subtask, Upcoming lists "Service the boiler" tomorrow with its subtask progress, and neither subtask gets a due date

#### Scenario: Parent with only a deadline
- **WHEN** "Tax return" has a deadline next month, no do-on date, and the undated subtask "Find the receipts"
- **THEN** Anytime lists neither, and "Find the receipts" is listed again once the deadline is cleared

#### Scenario: Subtask with its own date
- **WHEN** "Plan trip" is due Friday and its subtask "Renew passport" is due Monday
- **THEN** Upcoming lists "Renew passport" on Monday and "Plan trip" on Friday, and Anytime lists neither

#### Scenario: Parent planned for next month
- **WHEN** "Paint the fence", with the undated subtask "Buy paint", is planned for Next month on 25 December
- **THEN** Anytime does not list "Buy paint", nor on 1 January while the parent stays planned for that month, and "Buy paint" still has no sector of its own

#### Scenario: Parent planned for this week
- **WHEN** "Paint the fence" is planned for This week and has the undated subtask "Buy paint"
- **THEN** Anytime does not list "Buy paint"

#### Scenario: Blocked parent
- **WHEN** the undated task "Launch" is blocked by the open task "Approve budget" and has the undated subtask "Write the post"
- **THEN** Anytime lists "Launch" dimmed and not "Write the post", and lists "Write the post" once "Approve budget" is completed

#### Scenario: Grandparent deferred
- **WHEN** a task's parent is undated and the parent's own parent starts next week
- **THEN** Anytime lists neither the task nor its parent, before or after that start, until the start is cleared

#### Scenario: Grandparent dated
- **WHEN** a task's parent is undated and the parent's own parent is due next week
- **THEN** Anytime lists neither the task nor its parent

#### Scenario: Changed on another device
- **WHEN** another device gives a parent a due date and this device syncs while Anytime is open
- **THEN** the parent's subtasks leave Anytime without a reload, and nothing is written by this device
