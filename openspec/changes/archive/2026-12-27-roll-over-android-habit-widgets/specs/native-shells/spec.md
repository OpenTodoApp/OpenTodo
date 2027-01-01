## ADDED Requirements

### Requirement: Habit widgets change with the current cycle

The engine SHALL tell the widget when a check or progress lasts beyond the logical day and which day holds a completed cycle’s check. The Android widget SHALL redraw from its private copy at the configured day start, when added or restored, and after restart, app update or a clock or time zone change. Rollover SHALL work offline without writing, moving or clearing a record. The widget SHALL calculate the date again on tap, keep an undo on the day of the displayed check and accept synced corrections on the next publication. The usual dated operations SHALL converge through the op log. A locked publication SHALL reveal no cycle dates or actions.

#### Scenario: An offline morning
- **WHEN** a daily habit or amount was checked yesterday and the logical day begins with no connection
- **THEN** the check and today’s amount reset, yesterday’s record stays on yesterday, and the next tap checks the new day

#### Scenario: Week and month boundaries
- **WHEN** a once-weekly or once-monthly habit has been checked
- **THEN** the check remains through the last logical day of the configured week or calendar month and clears on the first day of the next cycle, including after a refresh

#### Scenario: Several check-ins in one period
- **WHEN** one day of a three-day weekly target has been recorded
- **THEN** the next logical day offers a new check with the count still at one, the third check holds through the week, and the next week starts at zero

#### Scenario: Correcting a carried check
- **WHEN** the person undoes a weekly check on a later day of that week
- **THEN** the action names the day actually checked and leaves the other days alone

#### Scenario: A late redraw
- **WHEN** a clock change, reboot or app update passes a day start before a new publication arrives
- **THEN** the widget shows the current cycle from local data and schedules the following day

#### Scenario: An older tiny check
- **WHEN** a tiny check still covers the current cycle and the history grid no longer contains its date
- **THEN** it remains a tiny check and upgrading it targets the original date

#### Scenario: Travelling to an earlier date
- **WHEN** a time zone change moves the local date back while a check is still within its cycle
- **THEN** the widget keeps checks made on or before that date and hides future checks

#### Scenario: An older widget publication
- **WHEN** an app update finds an unlocked habit publication without cycle dates
- **THEN** it redraws locally and requests one connected refresh so the engine can restore checks from earlier in the current cycle
