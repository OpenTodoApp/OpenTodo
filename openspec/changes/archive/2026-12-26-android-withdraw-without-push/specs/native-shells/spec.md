## MODIFIED Requirements

### Requirement: Withdrawn reminders close on Android
When the Android shell receives a withdrawal through UnifiedPush (OpenSpec `reminders`, a completed task withdraws its reminder notifications), it SHALL close every reminder notification it shows for the task or series the withdrawal names, time and location reminders alike, including an urgent reminder's alarm and its alarm screen, and SHALL show nothing. Other notifications SHALL stay. When it closed one, the shell SHALL refresh in the background so its schedule and widgets follow the completion.

A phone without UnifiedPush SHALL follow too: the Android shell SHALL list `withdraw-reminders`, in the visible app and in a background run, and SHALL close each time reminder's notification the web app names as completed ("Withdrawn reminders close on the iPhone") whose reminder fired at or before that completion, with its alarm. A reminder that fired after the completion, such as a repeating task's next occurrence, SHALL stay. Offline, a completion made on the phone closes its notification at once and one made elsewhere closes it once the phone has synced; handing the same completions again closes nothing more.

#### Scenario: Completed on the computer
- **WHEN** a reminder for "Call the dentist" shows on the phone and the user completes the task on a computer
- **THEN** the phone's notification closes without a sound, and its Done can no longer complete the task again

#### Scenario: Urgent alarm ringing
- **WHEN** an urgent reminder rings on the phone and another member completes the shared task
- **THEN** the alarm stops and its alarm screen closes

#### Scenario: Nothing showing
- **WHEN** the phone that completed the task receives the withdrawal and shows no notification for it
- **THEN** nothing happens and no background run starts

#### Scenario: Completed in the app without UnifiedPush
- **WHEN** a reminder for "Call the dentist" shows on a phone without UnifiedPush and the user completes the task in the app, online or offline
- **THEN** the notification closes

#### Scenario: Completed elsewhere without UnifiedPush
- **WHEN** the same task is completed on a computer while the phone's app is closed
- **THEN** the notification closes at the phone's next background refresh, or when the app is opened

#### Scenario: The next occurrence without UnifiedPush
- **WHEN** yesterday's occurrence of a daily task was completed and today's reminder shows
- **THEN** today's notification stays

### Requirement: Withdrawn reminders close on the iPhone
The web app SHALL hand a shell that lists `withdraw-reminders` the reminders of tasks completed in the last 7 days, each with the time of its task's completion (for a repeating task, the completion of its occurrence), with every hand-over of the schedule, in the visible app and in a background refresh. The iPhone shell SHALL remove each delivered reminder notification of those reminders that was shown at or before that completion, and SHALL stop an urgent reminder's alarm that rings for one. A notification shown after the completion and every other notification SHALL stay. Nothing SHALL be sent through the push relay, which stays content-free. Offline, the withdrawal follows the completion once the iPhone's web app has synced it; handing the same withdrawals again removes nothing more.

#### Scenario: Completed on the computer
- **WHEN** a reminder for "Call the dentist" shows on the iPhone and the user completes the task on a computer
- **THEN** the iPhone's notification is gone once the app has synced, in front or at its next background refresh, and its Done can no longer complete the task again

#### Scenario: A repeating task
- **WHEN** the user completes today's occurrence of a daily task on a computer and tomorrow's reminder later shows on the iPhone
- **THEN** today's notification is removed and tomorrow's stays

#### Scenario: Urgent alarm ringing
- **WHEN** an urgent reminder rings as an alarm on the iPhone and another member completes the shared task
- **THEN** the alarm stops once the app has synced the completion

#### Scenario: A shell without the capability
- **WHEN** the web app runs in a browser or in an app version that does not list the capability
- **THEN** it hands over no withdrawals
