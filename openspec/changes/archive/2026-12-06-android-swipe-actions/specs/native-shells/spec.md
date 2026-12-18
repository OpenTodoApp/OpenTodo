## ADDED Requirements

### Requirement: Configurable task swipe actions
The web app SHALL store swipe settings on this device and let users configure 0 to 3 left-swipe actions and 0 to 3 right-swipe actions on task rows (`Complete`, `Schedule`, `Today`, `Tomorrow`, `Next week`, `Edit title`, `Priority`, `Move to project`, `Labels`, `Duplicate`, `Delete`).

#### Scenario: Configuring single or multiple actions per swipe side
- **WHEN** the user opens Swipe actions from in-app Settings and picks actions for Swipe right and Swipe left
- **THEN** swiping a task row in the configured direction displays the chosen action(s) immediately without restarting the app
- **AND** when multiple actions are configured on a side, a short swipe reveals a tappable action tray while a full swipe executes the primary action

#### Scenario: Disabling one swipe side
- **WHEN** the user clears all actions for a swipe direction
- **THEN** swiping a task row in that direction performs no action
