## MODIFIED Requirements

### Requirement: Done today group
When the Done today preference reads shown, Today SHALL end with a folded **Done today** group with its count, listing the tasks completed during the user's logical today that the user can see, whatever their date, newest first, including completed occurrences of recurring tasks (OpenSpec `builtin-view-options` "Completed tasks on Today"). When any of those tasks was completed by someone else, the group and the phone's Today glance SHALL list and count only the tasks the user completed; a task with no completer on record SHALL count as the user's. Its circle SHALL reopen a task. Its open state is per device. It SHALL never count toward the limit, SHALL work offline and SHALL follow synced completions and reopenings live. The preference SHALL be an additive personal field (`shown` or `hidden`) synced like the limit and switched with Completed tasks in Today's display options; an empty or unknown value SHALL read as shown, in every mode. In "Simple lists" the group SHALL be left out while nothing was completed today. While the limit is on and the group is shown, the lead line SHALL add the count ("3 of 5 · 4 done").

#### Scenario: Two done today
- **WHEN** the user in "Lists with method hints" completed two tasks today and one yesterday
- **THEN** Today ends with "Done today · 2" listing the two, newest first

#### Scenario: Someone else's completion in a shared list
- **WHEN** the user completed one task today and a member of a shared project completed another task due today
- **THEN** Today ends with "Done today · 1", listing only the user's task

#### Scenario: Reopen from the group
- **WHEN** the user clicks the circle of a task in Done today
- **THEN** the task is reopened, leaves the group and returns to its open place in Today

#### Scenario: After midnight with a day start
- **WHEN** the day start is `04:00` and a task was completed at 01:30
- **THEN** it is in Done today until 04:00 and absent from it afterwards

#### Scenario: Simple lists
- **WHEN** a user in "Simple lists" who never changed the preference opens Today, then completes one task
- **THEN** Today first has no Done today group, then ends with "Done today · 1", folded
