## ADDED Requirements

### Requirement: Double tap starts dictation on the watch
On a watch that supports the double-tap gesture, the watch app's new-task screen SHALL make the double tap its primary action, opening the system text input ready for dictation, exactly as tapping the button does. Opening the app from the Add task complication and then double tapping SHALL therefore start dictation without a second touch. The line SHALL be sent to the phone as the watch's + sends it, marked as spoken when it was dictated; a watch without the gesture SHALL behave as before.

#### Scenario: Complication and double tap
- **WHEN** the user taps the Add task complication, double taps and says "water the plants tonight"
- **THEN** the phone adds the task "water the plants" due today in the evening, as quick add reads it

#### Scenario: Without the gesture
- **WHEN** the watch does not support double tap
- **THEN** the new-task screen works with a tap as before
