## MODIFIED Requirements

### Requirement: Done today group
When the Done today preference reads shown, Today SHALL end with a folded **Done today** group with its count, listing the tasks completed during the user's logical today that the user can see, whatever their date, newest first, including completed occurrences of recurring tasks (OpenSpec `builtin-view-options` "Completed tasks on Today"). Its circle SHALL reopen a task. Its open state is per device. It SHALL never count toward the limit, SHALL work offline and SHALL follow synced completions and reopenings live. The preference SHALL be an additive personal field (`shown` or `hidden`) synced like the limit and switched with Completed tasks in Today's display options; an empty or unknown value SHALL read as shown, in every mode. In "Simple lists" the group SHALL be left out while nothing was completed today. While the limit is on and the group is shown, the lead line SHALL add the count ("3 of 5 · 4 done").

#### Scenario: Two done today
- **WHEN** the user in "Lists with method hints" completed two tasks today and one yesterday
- **THEN** Today ends with "Done today · 2" listing the two, newest first

#### Scenario: Reopen from the group
- **WHEN** the user clicks the circle of a task in Done today
- **THEN** the task is reopened, leaves the group and returns to its open place in Today

#### Scenario: After midnight with a day start
- **WHEN** the day start is `04:00` and a task was completed at 01:30
- **THEN** it is in Done today until 04:00 and absent from it afterwards

#### Scenario: Simple lists
- **WHEN** a user in "Simple lists" who never changed the preference opens Today, then completes one task
- **THEN** Today first has no Done today group, then ends with "Done today · 1", folded

### Requirement: Where the closed list is set
Settings → General → Start view and briefing SHALL offer a Today limit card with the limit (Off, 3, 5, 7, 10, Custom from 1 to 20) and the Done today switch, for every mode. Today's overflow menu SHALL offer "Limit Today…" only in the modes "Lists with method hints" and "Full Open Loops method", or while a limit is set; the Done today group SHALL be switched in Today's display options (Completed tasks) in every mode, and not from the menu. The palette SHALL list "Limit Today…", "Take a slot", "Give back the slot" and "Log a win" without default keys. Viewers of a shared project SHALL be able to take a slot for its tasks, since the list is personal.

#### Scenario: Simple lists see nothing new
- **WHEN** a user in "Simple lists" opens Today's overflow menu
- **THEN** it has no Today limit item, and Today differs from before only by the folded Done today group once a task is completed

#### Scenario: Custom limit
- **WHEN** the user picks Custom and types 12 in Settings → General → Start view and briefing → Today limit
- **THEN** the limit is 12; typing 25 is refused with a message and the stored value is unchanged

#### Scenario: Phone
- **WHEN** a user with a limit long-presses a waiting task on a 360 px screen
- **THEN** the task menu offers "Take a slot", and Today shows no new row of chrome

#### Scenario: One switch
- **WHEN** a user in "Full Open Loops method" opens Today's overflow menu
- **THEN** it offers "Limit Today…" and no "Show done today" or "Hide done today", and Display options offer Completed tasks
