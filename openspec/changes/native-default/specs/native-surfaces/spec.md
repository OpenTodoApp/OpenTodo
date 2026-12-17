## ADDED Requirements

### Requirement: Native screens are on unless the person turned them off
The Android and iOS apps SHALL turn Native screens on for an install where the person never set the switch, and SHALL never change a value the person set. The switch SHALL stay in Settings and take effect at once.

#### Scenario: A new install
- **WHEN** the person installs the app and signs in for the first time
- **THEN** the native frame, Today and the lists show without visiting Settings

#### Scenario: Turned off before
- **WHEN** the person had turned Native screens off and updates the app
- **THEN** it stays off
