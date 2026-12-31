## ADDED Requirements

### Requirement: A reminder typed as a time of day keeps that time
A relative reminder made in quick add from a time of day on a task with a due date ("remind me at 14:00") SHALL keep that time of day: when the task's due date or time changes, the device or server that writes the due SHALL write the reminder's offset and firing time again so that it fires at that time, on the same day counted from the due as before. A reminder written as a distance from the due SHALL keep following the due. A reminder set again by hand, or one an app without this rule has moved, SHALL follow the due as before. Reminders saved before this rule SHALL not change.

#### Scenario: The due gets a time
- **WHEN** "Tax office on 2 January, remind me at 14:00" is saved and the task later gets a due time of 10:00
- **THEN** the reminder still fires on 2 January at 14:00

#### Scenario: The date moves
- **WHEN** that task is moved to 5 January at 16:30
- **THEN** the reminder fires on 5 January at 14:00

#### Scenario: A distance follows the due
- **WHEN** the same task also has "1 hour before" and its due time becomes 10:00
- **THEN** that reminder fires at 09:00

#### Scenario: Set by hand
- **WHEN** the 14:00 reminder is changed by hand to "30 minutes before"
- **THEN** it follows the due from then on

#### Scenario: Another device moves it later
- **WHEN** an older app moves the task's date after the time was kept
- **THEN** the reminder fires at 14:00 on the new day
