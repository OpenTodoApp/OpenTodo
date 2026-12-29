# native-shells

## ADDED Requirements

### Requirement: The Android app offers to place its tile and widget

When the person asks for it in Settings → Capture, the Android app SHALL ask the system to add the Add task tile to the quick settings (Android 13 and later) or the Quick add widget to the home screen, and SHALL tell the page whether it was added. It SHALL never ask by itself. Where the system can't be asked, the page SHALL show the steps to add it by hand instead of the button.

#### Scenario: Tile added
- **WHEN** a person on Android 13 or later presses Add beside the tile and accepts the system's question
- **THEN** the tile is in the quick settings and the page says it was added

#### Scenario: Question refused
- **WHEN** the person refuses the system's question
- **THEN** nothing is added and the button stays

#### Scenario: Older Android
- **WHEN** the phone runs Android 12 or earlier
- **THEN** the steps to add the tile by hand are shown and no button is
