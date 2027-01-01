# Spec Delta

## ADDED Requirements

### Requirement: Own colours on one device
Settings → Appearance SHALL offer a switch **Own colours**, first in the Colours group, marked as this device only and off by default. While it is on, the mode, the accent theme with its custom colour, and the light and dark theme SHALL be read from this device instead of the account and of the current workspace's own themes, and a choice of any of them SHALL be kept on this device without writing an op. Turning the switch on SHALL start from the account's current values; turning it off SHALL show the account's values again at once. The state and the choices SHALL never be synced or exported, SHALL be kept at sign-out, and SHALL apply in the first frame drawn. They SHALL work offline, and as no op is written there is nothing to converge. A stored state that cannot be read SHALL read as off.

#### Scenario: Graphite on the e-ink tablet
- **WHEN** a person turns Own colours on on a tablet and picks Graphite there
- **THEN** the tablet shows the Graphite accent at once, no op is written, and their laptop and phone keep the account's accent

#### Scenario: A change on another device
- **WHEN** the laptop picks another theme and mode while the tablet has its own colours
- **THEN** the tablet looks the same after syncing

#### Scenario: Turned on
- **WHEN** the person turns Own colours on and chooses nothing else
- **THEN** the mode, themes and accent are the ones Appearance showed before

#### Scenario: Turned off
- **WHEN** the person turns Own colours off
- **THEN** the device shows the account's mode, themes and accent at once, without a reload

#### Scenario: A workspace with its own themes
- **WHEN** a device with its own colours opens a workspace that has its own themes
- **THEN** it keeps its own colours

#### Scenario: Reopening offline
- **WHEN** a device with its own colours reopens the app offline
- **THEN** the first frame drawn is already in its own colours

## MODIFIED Requirements

### Requirement: Appearance is personal, synced and offline
The appearance preferences SHALL be written as operations on the user's personal data, so that they apply on every device of that user and never on another user's. They SHALL be editable offline and take effect at once on the editing device. Concurrent edits SHALL converge per preference by last-writer-wins. A device MAY keep its own mode, accent and themes (see "Own colours on one device"); no other appearance preference SHALL have a per-device override unless its requirement says so.

#### Scenario: Change on one device
- **WHEN** the user picks the `blue` theme on a laptop and a phone later syncs
- **THEN** both devices show the blue accent, the phone without a reload

#### Scenario: Change offline
- **WHEN** the device is offline and the user sets the mode to `dark`
- **THEN** the device turns dark immediately, and the change reaches the other devices on the next sync

#### Scenario: Concurrent edits
- **WHEN** device A sets the theme to `teal` and device B sets it to `rose`, both offline, and both sync
- **THEN** every device ends with the value written with the greater timestamp, and a mode change made on either device in the meantime is kept

#### Scenario: Not shared with project members
- **WHEN** a user who shares a project with someone picks the `orange` theme
- **THEN** the other member's devices keep their own appearance

#### Scenario: Included in the export
- **WHEN** a user with the `indigo` theme downloads their JSON export and imports it into a new account
- **THEN** the export contains the mode and theme, and the new account shows the indigo theme
