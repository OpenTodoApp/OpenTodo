## ADDED Requirements

### Requirement: Done on the in-app reminder card
The reminder card shown inside the app SHALL offer **Done** before its snooze choices and Dismiss, in the wide and the compact card. Done SHALL complete the reminder's task through the same completion as Done on a system notification (a repeating task records the occurrence and moves to its next one), written offline first, and SHALL close the card. A newly arrived card SHALL keep putting the keyboard focus on its first snooze control, never on Done.

#### Scenario: Done from the card
- **WHEN** the reminder of "Renew passport" shows in the corner and the user chooses Done
- **THEN** the task is completed on every device after sync and the card closes

#### Scenario: Focus stays harmless
- **WHEN** a reminder card arrives while nothing else holds the focus
- **THEN** the focus is on Snooze, not on Done
