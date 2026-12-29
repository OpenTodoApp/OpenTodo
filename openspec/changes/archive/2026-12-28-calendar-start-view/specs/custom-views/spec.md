## ADDED Requirements

### Requirement: Calendar start view
The start view setting SHALL offer the calendar's pages, Day, Week, Month, Quarter and Plan, in a Calendar group after the built-in views, while the current workspace has the calendar (GitHub issue #3690). Chosen, the device SHALL open that page at today's date when the app opens at its root, as Last used opens a calendar page it remembered; in a workspace that switched the calendar off it SHALL open the Inbox without a notice, and the choice SHALL stay. A device whose start view is a calendar page SHALL still list the group while the calendar is off, so the setting shows what it holds. The choice is stored on the device, never synced, like every start view.

#### Scenario: The Week on launch
- **WHEN** this device's start view is Week and the app opens at its root
- **THEN** the calendar's Week opens

#### Scenario: Calendar switched off
- **WHEN** this device's start view is Week and the current workspace has switched the calendar off
- **THEN** the Inbox opens with no notice, and the start view is still Week
