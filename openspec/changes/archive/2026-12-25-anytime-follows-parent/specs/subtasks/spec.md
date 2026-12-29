## ADDED Requirements

### Requirement: Subtasks follow their parent in Anytime
An open subtask SHALL be left out of Anytime while its parent, or any open task above it, is not available now: parked in Someday, with a start date after the user's logical today, planned for a time sector whose period begins after today, or blocked by an open task. A parent planned for the current week, month or quarter, or for a carried sector, has begun and SHALL NOT hold its subtasks back; nor SHALL a parent's do-on date or deadline, nor a completed task above. The subtask's own fields SHALL NOT be changed: it SHALL return to Anytime by itself, with its own start, sector, dates and blockers, once the task above becomes available or loses the subtask. The parent itself SHALL be decided by its own fields as before, so an undated blocked parent stays in Anytime, dimmed. There SHALL be no setting for this. The rule SHALL be derived on the device from synced rows without any write, so it works offline and every device agrees once it has synced, and the agent tools and `ot` SHALL list Anytime by the same rule, checked by one shared set of test vectors.

#### Scenario: Parent parked in Someday
- **WHEN** "Learn the cello" with the undated subtask "Buy strings" is moved to Someday
- **THEN** Anytime lists neither, and "Buy strings" still has no start of its own

#### Scenario: Parent planned for next month
- **WHEN** "Paint the fence", with the undated subtask "Buy paint", is planned for Next month on 25 December
- **THEN** Anytime does not list "Buy paint", and on 1 January it lists it again without any write

#### Scenario: Parent planned for this week
- **WHEN** "Paint the fence" is planned for This week
- **THEN** Anytime lists its undated subtask "Buy paint"

#### Scenario: Blocked parent
- **WHEN** the undated task "Launch" is blocked by the open task "Approve budget" and has the undated subtask "Write the post"
- **THEN** Anytime lists "Launch" dimmed and not "Write the post", and lists "Write the post" once "Approve budget" is completed

#### Scenario: Grandparent deferred
- **WHEN** a task's parent is undated and the parent's own parent starts next week
- **THEN** Anytime lists neither the task nor its parent until that start comes

#### Scenario: Changed on another device
- **WHEN** another device parks a parent in Someday and this device syncs while Anytime is open
- **THEN** the parent's subtasks leave Anytime without a reload, and nothing is written by this device

## MODIFIED Requirements

### Requirement: Subtasks in a project's Later group
In a project's list, a subtask SHALL be listed where its top-level task is: when the top-level task is deferred or parked, the whole subtree SHALL be listed in the project's Later, nested under it as in the rest of the list, each subtask keeping its own dates and chips; when the top-level task is active, a deferred or parked subtask SHALL stay nested under its parent with its "Starts" or "Someday" chip. In a list grouped by section the subtree SHALL be in the Later of the top-level task's section (OpenSpec `start-dates` "Deferred tasks"), whatever the subtasks' own sections. Parents in Later SHALL fold like any other parent. Today, Upcoming, Someday and the sidebar counts SHALL keep deciding per task; Anytime follows "Subtasks follow their parent in Anytime". The placement SHALL be computed on the device from local data without any write, so it is the same offline and follows synced changes on every device.

#### Scenario: Parent deferred to Later
- **WHEN** "Paint the fence" with subtasks "Buy paint" and "Book the sprayer" (due tomorrow) is given a start date next week in the project "Home"
- **THEN** the Home list shows "Paint the fence" under Later with "Buy paint" and "Book the sprayer" indented beneath it, "Book the sprayer" still showing "Tomorrow", and neither subtask remains in the group the parent left

#### Scenario: Deferred subtask of an active parent
- **WHEN** "Plan trip" is due today and its subtask "Renew passport" has a start date next month
- **THEN** the project list shows "Renew passport" indented under "Plan trip" with its "Starts" chip, and the Later group does not list it

#### Scenario: Deferred on another device
- **WHEN** another device defers "Paint the fence" and this device syncs while the project is open
- **THEN** the parent and its subtasks move to Later together without a reload, and nothing is written by this device

#### Scenario: Subtree in its section's Later
- **WHEN** "Paint the fence" in the section "Garden" has the subtask "Buy paint" and is given a start date next week, in a project listed by section
- **THEN** "Garden"'s Later, once opened, shows "Paint the fence" with "Buy paint" indented beneath it, and no other section lists either
