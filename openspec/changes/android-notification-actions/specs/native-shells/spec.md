## ADDED Requirements

### Requirement: Configurable Android reminder notification actions
The Android shell SHALL let the user configure which 1 to 3 action buttons appear on reminder notifications (`Done`, `10 min`, `30 min`, `1 hour`, `3 hours`, `Tomorrow 9:00`, `Dismiss`).

#### Scenario: Choosing custom notification actions
- **WHEN** the user opens Notification actions from Settings → Notifications and selects up to 3 actions
- **THEN** subsequent reminder notifications display those exact actions in the selected order

#### Scenario: Tapping a custom snooze action
- **WHEN** the user taps a configured snooze action such as `1 hour` or `Tomorrow 9:00` on a reminder notification
- **THEN** the reminder is snoozed to that target time and synced through the web app's op log
