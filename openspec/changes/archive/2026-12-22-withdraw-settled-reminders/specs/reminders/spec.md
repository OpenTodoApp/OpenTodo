## MODIFIED Requirements

### Requirement: Completed tasks withdraw their reminder notifications
When a task is completed, on any device and by any member who can complete it, the server SHALL push a withdrawal carrying only the task id (and, for a completed occurrence of a repeating task, its series id) to the subscriptions that take reminders of every user who has a reminder on that task that is not deleted, not a location reminder, and was pushed in the last seven days; for a completed occurrence, of every user with such a reminder on its series, delivered or not. The web app's service worker SHALL close the reminder notifications it shows for that task or series and SHALL show nothing. Other notifications about the task SHALL stay. A subscription of a push service whose browser revokes subscriptions after pushes that show nothing (Safari's) SHALL NOT be sent a withdrawal. A skipped occurrence, a task created already completed, a reopening and a deletion SHALL send none. A reminder that was pushed and is then dismissed, or snoozed (its delivery cleared as a snooze re-arms it), on any device or through the API, SHALL send the same withdrawal, carrying only its task id, to its owner's subscriptions that take reminders, with the same exceptions for location reminders and Safari's push service (GitHub issue #3427); the change converges like any reminder op, and a device offline when the withdrawal is pushed gets it from its push service when it is back.

#### Scenario: Completed on the phone
- **WHEN** a reminder for "Call the dentist" was pushed to a user's phone and laptop, and the user completes the task on the phone
- **THEN** the laptop's browser closes the reminder's notification without showing another one

#### Scenario: Completed by another member
- **WHEN** Ana's reminder on a shared task was pushed to her devices and Ben completes the task
- **THEN** Ana's reminder notification closes on her web devices

#### Scenario: Reminder not yet pushed
- **WHEN** a task whose reminder fires tomorrow is completed today
- **THEN** no withdrawal is pushed

#### Scenario: Repeating task
- **WHEN** a daily task's reminder was pushed and the user completes today's occurrence on another device
- **THEN** the notification of that reminder closes, although the reminder already waits for tomorrow

#### Scenario: Safari
- **WHEN** the user's Mac receives pushes through Safari and the task is completed elsewhere
- **THEN** no withdrawal is sent to it and its notification stays until dismissed

#### Scenario: Snoozed on the phone
- **WHEN** a reminder for "Call the dentist" was pushed to a user's phone and laptop, and the user snoozes it on the phone
- **THEN** the laptop's notification for "Call the dentist" closes, and the reminder fires again after the snooze
