## ADDED Requirements

### Requirement: The planned day is the do date
Every text of the interface that names the day a task is planned for SHALL call it the **do date** ("Do date", "Do time", "Do on {date}", "Do today"), and "due" SHALL not name it; the **deadline** SHALL keep its name. Where another requirement names a control or option "Due date" or "Due time", the interface SHALL read "Do date" or "Do time". The stored field, the API, filter keywords and quick add's words SHALL not change.

#### Scenario: The reminder menu
- **WHEN** the user opens Add reminder on a task with a do time and a deadline
- **THEN** its sections read "Before the do time" and "Before the deadline"

#### Scenario: Quick add still reads due
- **WHEN** the user types "Pay rent due friday remind me at due time"
- **THEN** the task's do date is Friday and it has a reminder at its do time
