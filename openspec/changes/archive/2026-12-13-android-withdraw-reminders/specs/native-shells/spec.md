## ADDED Requirements

### Requirement: Withdrawn reminders close on Android
When the Android shell receives a withdrawal through UnifiedPush (OpenSpec `reminders`, a completed task withdraws its reminder notifications), it SHALL close every reminder notification it shows for the task or series the withdrawal names, time and location reminders alike, including an urgent reminder's alarm and its alarm screen, and SHALL show nothing. Other notifications SHALL stay. When it closed one, the shell SHALL refresh in the background so its schedule and widgets follow the completion.

#### Scenario: Completed on the computer
- **WHEN** a reminder for "Call the dentist" shows on the phone and the user completes the task on a computer
- **THEN** the phone's notification closes without a sound, and its Done can no longer complete the task again

#### Scenario: Urgent alarm ringing
- **WHEN** an urgent reminder rings on the phone and another member completes the shared task
- **THEN** the alarm stops and its alarm screen closes

#### Scenario: Nothing showing
- **WHEN** the phone that completed the task receives the withdrawal and shows no notification for it
- **THEN** nothing happens and no background run starts
