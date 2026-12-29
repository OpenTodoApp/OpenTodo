## MODIFIED Requirements

### Requirement: Today's sessions
The Focus screen's menu SHALL offer "Today's sessions", which opens a sheet (a popover from 768 px) listing the time entries of the user's logical today that were written by the Focus screen (a set `focus_mode`), newest first. Each line SHALL show the start time, the task's title, the mode and the length, and the sheet SHALL start with the count and the total. It reads local rows only, writes nothing, works offline and shows the same on every device once the entries have synced. With no session today it SHALL show one sentence and no action.

#### Scenario: Three sessions
- **WHEN** the user ran two 25-minute Pomodoro sessions on "Write the report" and a 40-minute Flowtime session on "Inbox zero" today and opens Today's sessions
- **THEN** the sheet reads "3 sessions · 1 h 30 min" and lists the three with their start times, newest first

#### Scenario: Other time entries are not sessions
- **WHEN** the user also tracked 20 minutes on a task from its Time entries today
- **THEN** that entry is not in Today's sessions

#### Scenario: Offline
- **WHEN** the device is offline and the user opens Today's sessions
- **THEN** the sheet lists the sessions from local rows
