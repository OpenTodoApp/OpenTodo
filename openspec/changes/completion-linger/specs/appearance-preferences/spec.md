## ADDED Requirements

### Requirement: Keep ticked tasks a moment

Settings → Appearance SHALL offer a keyboard-accessible **Keep ticked tasks a moment** switch beside **Haptic feedback** and **Task completion sound**. It SHALL be off for new and existing accounts unless explicitly turned on, and SHALL be independent of motion, haptics and sound. An explicit on/off preference SHALL take effect locally at once, also offline, and sync to the person's other devices with last-writer-wins. Missing or unknown values SHALL read as off without a corrective write.

#### Scenario: First use
- **WHEN** the person opens Appearance with no saved value
- **THEN** the switch is off, and turning it on changes neither Haptic feedback nor Task completion sound

#### Scenario: Turned on offline
- **WHEN** the person turns the switch on while offline and the devices later sync
- **THEN** the device in hand pauses ticked rows at once, and the latest explicit choice wins on the person's other devices

#### Scenario: An unknown value
- **WHEN** another client stored `sometimes` in the preference
- **THEN** it reads as off and nothing is written to correct it
