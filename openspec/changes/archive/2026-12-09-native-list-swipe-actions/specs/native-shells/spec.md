## ADDED Requirements

### Requirement: Honor device swipe actions on native list routes

The Android frame SHALL show hosted task rows on its list routes while either swipe direction differs from the defaults. It SHALL retain the native navigation bar and quick-add sheet, and allow native lists again when both directions return to the defaults.

#### Scenario: Choosing multiple actions or disabling one side

- **WHEN** a person saves custom swipe actions, including an empty direction, and returns to a list with Native screens enabled
- **THEN** the hosted list handles the configured row gestures, including after relaunch

#### Scenario: Restoring the default gestures

- **WHEN** a person restores both directions to their defaults
- **THEN** the current list can draw natively again
