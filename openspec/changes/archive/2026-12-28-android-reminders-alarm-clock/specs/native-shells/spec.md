## ADDED Requirements

### Requirement: Ring on time on Android
Settings → Notifications in the Android app SHALL offer **Ring on time**, off by default and stored on the device only, for phones that hold back ordinary reminders even with exact alarms, battery use and background activity allowed (GitHub issue #3661: ColorOS fires the alarm clock of an urgent reminder to the millisecond and drops the exact alarm of an ordinary one). While it is on, the web app SHALL mark every reminder it hands over that is not urgent with `onTime`, an additive field of the bridge contract's `ShellReminder`, and the Android app SHALL arm such a reminder as an alarm clock when exact alarms are allowed, as it arms an urgent one, and otherwise as before. The notification SHALL stay an ordinary reminder's: its channel, its sound or its silence, its actions; only an urgent reminder rings as an alarm. Android then shows the next reminder as the phone's next alarm, which the setting's description says. The iPhone app SHALL NOT offer the setting, and a shell that does not know the field ignores it. Turning the setting on or off SHALL hand the schedule over again at once.

#### Scenario: A ColorOS phone
- **WHEN** Ring on time is on and a task has an ordinary reminder at 19:05
- **THEN** the Android app arms it as an alarm clock, and at 19:05 the ordinary reminder notification shows

#### Scenario: An urgent reminder is unchanged
- **WHEN** Ring on time is on and a reminder is urgent
- **THEN** it is handed over as urgent, without `onTime`, and rings as an alarm as before

#### Scenario: The iPhone
- **WHEN** Settings → Notifications is open in the iPhone app
- **THEN** there is no Ring on time row
