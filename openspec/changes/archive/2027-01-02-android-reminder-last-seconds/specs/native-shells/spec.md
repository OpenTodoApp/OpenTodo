## ADDED Requirements

### Requirement: A reminder rings on time in its last seconds on Android
Android moves an alarm set less than five seconds ahead to five seconds from then. When the Android shell is handed a schedule with a reminder that close to its time, it SHALL show the reminder at its time itself while the app runs, and the alarm SHALL show it when Android stopped the app before then. A later hand-over that no longer lists the reminder because its time has passed SHALL NOT keep it from showing. The reminder SHALL show once. A reminder that leaves the schedule or moves before its time SHALL NOT show at the old time. This needs no network: it follows the schedule stored on the phone, and nothing is written.

#### Scenario: Edits on a computer around the reminder
- **WHEN** the app is alive in the background, a reminder is due at 15:00:00, and tasks are edited on a computer at 14:59:58 and at 15:00:01
- **THEN** the phone shows the reminder at 15:00:00, once

#### Scenario: The phone's clock is behind
- **WHEN** the phone's clock runs two seconds behind the server's, and the server records the reminder as delivered just before the phone's own time for it
- **THEN** the phone still shows the reminder when its own clock reaches the time

#### Scenario: Completed in the last seconds
- **WHEN** the task is completed three seconds before its reminder and the phone is handed the schedule without it
- **THEN** the reminder does not show

#### Scenario: Android stops the app
- **WHEN** the schedule is handed over three seconds before a reminder and Android stops the app a second later
- **THEN** the alarm shows the reminder, a few seconds late
