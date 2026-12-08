# Spec Delta

## MODIFIED Requirements

### Requirement: Formatting button setting
Settings › General › Features SHALL have a Formatting button switch, on by default, stored as the synced additive preference `user_prefs.formatting_toggle` (`off` hides; empty or any other value shows, and is not rewritten). While it is off, the Formatting toggle SHALL not be shown in notes or in the comment composer on a fine pointer and the formatting row SHALL not be shown there, whatever the device remembered; keyboard shortcuts, Markdown input rules and the slash menu SHALL keep working, and touch screens SHALL keep their row. The preference SHALL be written offline and converge by last-writer-wins like every preference.

#### Scenario: Turned off on one device, everywhere
- **WHEN** the user turns the Formatting button off on a laptop and later opens a note on a desktop computer after sync
- **THEN** the desktop shows no Formatting toggle beside the note or in the composer

#### Scenario: Remembered row comes back
- **WHEN** the user had the row shown in notes, turns the switch off, and later turns it on again
- **THEN** the toggle is back, pressed, and the row is shown again

#### Scenario: Offline change
- **WHEN** the device is offline and the user turns the switch off
- **THEN** the toggle disappears at once, and the preference reaches the other devices on the next sync
