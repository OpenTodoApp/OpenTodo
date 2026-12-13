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

#### Scenario: Prefill the picker from a suggested time
- **WHEN** a person opens Snooze until…
- **THEN** Android SHALL offer today at 18:00 while still ahead, tomorrow at 09:00, the coming Saturday and Monday at 09:00 in local time, omitting duplicate or invalid times
- **AND** choosing a suggestion SHALL fill the editable date and time without scheduling until confirmation

#### Scenario: Edit the suggested time in the native sheet
- **WHEN** a person chooses a suggestion
- **THEN** the app SHALL highlight it in a Native Kit sheet and show the selected date and time as separate controls, opening only the requested editor on demand
- **AND** dismissing an editor SHALL preserve the draft and dismissing the sheet SHALL leave the notification active
