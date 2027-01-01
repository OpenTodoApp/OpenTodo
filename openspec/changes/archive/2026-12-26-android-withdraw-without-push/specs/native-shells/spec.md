## MODIFIED Requirements

### Requirement: Withdrawn reminders close on Android
When the Android shell receives a withdrawal through UnifiedPush (OpenSpec `reminders`, a completed task withdraws its reminder notifications), it SHALL close every reminder notification it shows for the task or series the withdrawal names, time and location reminders alike, including an urgent reminder's alarm and its alarm screen, and SHALL show nothing. Other notifications SHALL stay. When it closed one, the shell SHALL refresh in the background so its schedule and widgets follow the completion.

A phone without UnifiedPush SHALL follow too: the Android shell SHALL list `withdraw-reminders`, in the visible app and in a background run, and SHALL close each time reminder's notification the web app names as completed ("Withdrawn reminders close on the iPhone") whose reminder fired at or before the moment handed over for it, with its alarm. A repeating task's next occurrence SHALL stay. While a time reminder that fired in the last 12 hours shows and the phone is not registered with UnifiedPush, the Android shell SHALL sync in the background every 15 minutes, also while the phone sleeps as far as Android allows, and SHALL stop once none shows. Offline, a completion made on the phone closes its notification at once and one made elsewhere closes it once the phone has synced; handing the same completions again closes nothing more.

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
- **THEN** the notification closes at the phone's next background refresh, within about 15 minutes while Android lets the app run, or when the app is opened

#### Scenario: Completed before the reminder fires, without UnifiedPush
- **WHEN** a task is completed on a computer, its reminder then fires on a phone that has not synced since, and the phone syncs
- **THEN** the notification closes

#### Scenario: The next occurrence without UnifiedPush
- **WHEN** yesterday's occurrence of a daily task was completed and today's reminder shows
- **THEN** today's notification stays

### Requirement: Withdrawn reminders close on the iPhone
The web app SHALL hand a shell that lists `withdraw-reminders` the reminders of tasks completed in the last 7 days, newest completion first, with every hand-over of the schedule, in the visible app and in a background refresh. Each SHALL carry the latest moment whose firings are over: now for a completed task, also when its reminder fired after the completion on a phone that had not synced; for a repeating task the completion of its occurrence, or later up to the firing its reminder now stands on. The iPhone shell SHALL remove each delivered reminder notification of those reminders that was shown at or before that moment, and SHALL stop an urgent reminder's alarm that rings for one. A repeating task's next occurrence and every other notification SHALL stay. Nothing SHALL be sent through the push relay, which stays content-free. Offline, the withdrawal follows the completion once the iPhone's web app has synced it; handing the same withdrawals again removes nothing more.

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
