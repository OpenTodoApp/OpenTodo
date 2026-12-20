## ADDED Requirements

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
- **WHEN** the web app runs in the Android app or a browser
- **THEN** it hands over no withdrawals
