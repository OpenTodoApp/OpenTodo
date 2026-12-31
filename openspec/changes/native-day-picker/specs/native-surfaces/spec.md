## ADDED Requirements

### Requirement: A day picked in the quick sheet
With Native screens on, on an iPhone, Choose… in a task's quick sheet SHALL open a month calendar in the sheet, without leaving it, with the task's day marked and the week starting on the person's first day of the week. A tap on a day SHALL set the task to that day through the same write as the sheet's picks, with its Undo. Every word and every change SHALL come from the web app.

#### Scenario: Another day
- **WHEN** the person taps Choose… in the quick sheet and taps next Thursday
- **THEN** the task is due next Thursday, the sheet shows it, and the toast offers Undo

### Requirement: The web date sheet behind the day picker
More options under the quick sheet's calendar SHALL open the web app's date sheet, as Choose… did before. When the web app gives no calendar (an older server), Choose… SHALL open the web date sheet as before. A read-only or done task SHALL show no calendar.

#### Scenario: A time or a repeat
- **WHEN** the person taps More options under the calendar
- **THEN** the quick sheet closes and the web date sheet opens for the task

#### Scenario: Older server
- **WHEN** the web app gives no calendar
- **THEN** Choose… opens the web date sheet
