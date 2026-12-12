## ADDED Requirements

### Requirement: Native Today on iPhone
With Native screens on, Today in the iPhone app on iOS 17 or later SHALL be a native surface inside the native frame that shows and does what the native Today on Android shows and does: the tiles, the cards, the Earlier group with its Reschedule action, the day's groups, today's events, Done today when it is shown, and the empty state, in the same order and with the same words; complete with the circle or a swipe to the right, schedule with a swipe to the left, the row's actions on a hold, reorder by a hold and a move where Today allows it, and the task's page on a tap. Every action SHALL be reachable with VoiceOver without a gesture. Every change SHALL be an intent the web app applies through its own operations with Undo. Sheets, Select and Display options SHALL show the web Today under them, as on Android. On iPad and on iOS 16 Today SHALL stay the web Today.

#### Scenario: Complete by swipe on iPhone
- **WHEN** the person swipes "Water the plants" to the right in the native Today on iPhone
- **THEN** the row leaves with the success haptic, a message offers Undo, and the laptop shows the task completed after the next sync

#### Scenario: VoiceOver
- **WHEN** a VoiceOver user focuses a row and chooses the Schedule action from the rotor
- **THEN** the date sheet opens for that task, as a swipe to the left does

#### Scenario: Cold start on iPhone
- **WHEN** the person opens the app with Native screens on, and the last screen was Today
- **THEN** the last Today shows at once with the tab bar, and the live Today replaces it as soon as the web app has computed it
