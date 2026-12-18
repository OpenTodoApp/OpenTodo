## ADDED Requirements

### Requirement: Configurable Android reminder notification actions
The Android shell SHALL let the user configure which 1 to 3 action buttons appear on reminder notifications (`Done`, `10 min`, `30 min`, `1 hour`, `3 hours`, `Tomorrow 9:00`, `Snooze until…`, `Dismiss`).

#### Scenario: Choosing custom notification actions
- **WHEN** the user opens Notification actions from Settings → Notifications and selects up to 3 actions
- **THEN** subsequent reminder notifications display those exact actions in the selected order

#### Scenario: Tapping a custom snooze action
- **WHEN** the user taps a configured snooze action such as `1 hour` or `Tomorrow 9:00` on a reminder notification
- **THEN** the reminder is snoozed to that target time and synced through the web app's op log

### Requirement: Honor absolute snooze targets

A custom snooze SHALL preserve its absolute target across an offline delay and schedule replacement, when the web bundle advertises absolute snooze support. Older bundles SHALL offer only the actions they support.

#### Scenario: Deliver a delayed snooze

- **WHEN** a snooze action arrives after its target
- **THEN** the original instant is retained

#### Scenario: Replace one slot
- **WHEN** a person replaces the second button with a fixed delay and the third with Snooze until…
- **THEN** the first button stays in place and the two snooze actions are available side by side

#### Scenario: Choose a date and time
- **WHEN** the person confirms a valid future local date and time for a still active reminder
- **THEN** Android queues that exact instant offline and the engine syncs it through the same reminder operation as a fixed snooze

#### Scenario: No valid choice
- **WHEN** the picker is cancelled, the time is invalid or the notification has been replaced or withdrawn
- **THEN** no reminder is rescheduled and no newer notification is dismissed

#### Scenario: One date and time picker
- **WHEN** a person chooses Snooze until… on a notification
- **THEN** the signed-in app opens the same editable date and time picker as a reminder card, and only confirmation for the active firing queues a snooze through the same engine operation
