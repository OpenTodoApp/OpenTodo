## MODIFIED Requirements

### Requirement: Labels and Show on rows on phone rows
Below 768 px a task row of a list SHALL end its line of facts with the task's labels as one fact: their names in the task's order, separated by commas, after a tag icon, ending with an ellipsis when they do not fit, leaving out deleted labels and the label whose page is open. The row SHALL show the task's deadline as a fact right after the date, in the words of the desktop row: an hourglass and the countdown (`3d`, `Today`, `2d over`), or the date when the account shows deadlines as dates, in the danger colour once the deadline has come, has passed or falls before the task's date and muted otherwise, with the accessible name "Deadline <date>, <countdown>"; a completed task SHALL NOT show it. The row SHALL keep at most four facts, in this order: when, deadline, subtasks, repeat, project, labels. The row SHALL follow the list's Show on rows (OpenSpec `list-display-options` "Display options on project and label pages", `builtin-view-options` "Display options on Today, Upcoming and the Inbox"): with Labels off it SHALL show no labels, with Deadline off no deadline, with Date off no date, with Project off no project; every property is shown until the person turns it off. The task page SHALL still show every label. Presentation only: nothing is written, so it is the same offline and on every device that has synced the list's choice.

#### Scenario: Labels on a phone row
- **WHEN** the Inbox is open on a 390 px screen and a task in it has the labels "store" and "errand"
- **THEN** its row's facts end with "store, errand" after a tag icon

#### Scenario: Turn labels off on the phone
- **WHEN** the user turns off Labels under Show on rows in the Inbox's Display options on a phone
- **THEN** no Inbox row shows labels, the task page still does, and the user's other devices hide them in the Inbox too

#### Scenario: The label's own page
- **WHEN** the label "errand" is open on a phone and a task has the labels "errand" and "store"
- **THEN** its row shows "store" and not "errand"

#### Scenario: Four facts at most
- **WHEN** a repeating task with a date, subtasks, a project and a label is listed on a phone
- **THEN** its row shows the date, the subtasks, the repeat and the project, and the labels are on its task page

#### Scenario: A deadline on a phone row
- **WHEN** Today is open on a 390 px screen and a task planned for today has its deadline in three days
- **THEN** its row shows the date, then an hourglass and "3d", and a screen reader hears "Deadline" with the date and "3d"

#### Scenario: A passed deadline
- **WHEN** a task's deadline was two days ago and it is listed on a phone
- **THEN** its row shows "2d over" in the danger colour, and once it is completed the row shows no deadline
