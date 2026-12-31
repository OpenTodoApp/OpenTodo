## MODIFIED Requirements

### Requirement: Done from a reminder notification
A reminder notification SHALL offer Done in both shells, next to Snooze 10 min and Dismiss. Done SHALL complete the reminder's task through the web app's own task operation, so it applies on the device at once, works offline, and reaches every device when the phone next syncs; a repeating task SHALL move to its next occurrence as it does in the app, and a Done on an occurrence another device already completed SHALL complete nothing. On both shells Done, Snooze 10 min and Dismiss SHALL act without bringing the app to the front: the shell SHALL hand the action to the web app in a run in the background. On iPhone the actions SHALL require the phone to be unlocked, so on the Lock Screen the system asks for Face ID, Touch ID or the passcode first; while the app is in front, the action SHALL go to the app on screen. The shell SHALL keep an action on the device until the web app says it stored it; an action not stored SHALL be tried again in later background runs and when the app is opened, and after five runs that did not store it the next opening of the app SHALL apply it in the app on screen. An action SHALL never be dropped without one of these. On an encrypted account that is locked, an action SHALL complete nothing.

#### Scenario: Done on iPhone
- **WHEN** a reminder notification shows on an iPhone and the user taps Done
- **THEN** the task is completed, the notification is gone, the app does not come to the front, and the completion appears on the user's other devices after the next sync

#### Scenario: Done from the Lock Screen
- **WHEN** the iPhone is locked and the user holds the reminder on the Lock Screen and taps Done
- **THEN** the phone asks for Face ID or the passcode, then completes the task without opening the app

#### Scenario: Snooze from the iPhone notification
- **WHEN** the user taps Snooze 10 min on an iPhone reminder notification with the app closed
- **THEN** the reminder moves by ten minutes, the app stays closed, and the notification shows again ten minutes later

#### Scenario: Done offline
- **WHEN** the phone is offline and the user taps Done
- **THEN** the task is completed on the phone and the operation is sent when the phone is online again, converging with edits made elsewhere

#### Scenario: An action the background run could not store
- **WHEN** the user taps Done on iPhone and the background run ends before the web app stored it
- **THEN** the phone keeps the action, applies it at the next background run or when the app is opened, and never drops it silently

#### Scenario: Locked account
- **WHEN** the encrypted account is locked and the user taps Done
- **THEN** nothing is completed while the account is locked, and the phone keeps the action as described above
