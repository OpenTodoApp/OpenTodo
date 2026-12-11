# Spec Delta

## ADDED Requirements

### Requirement: Settings in the palette
The command palette SHALL list each settings row from the settings index as an entry titled with its path, for example "Settings › Account › Security › Passkeys", and SHALL show an entry only to the roles and in the modes in which the Settings page shows that row. Picking the entry SHALL open that row the same way Settings search does. Settings entries SHALL match the palette's query by the rule of the settings search.

#### Scenario: Passkey from the palette
- **WHEN** the user types "passkey" in the command palette
- **THEN** "Settings › Account › Security › Passkeys" is listed, and picking it opens Account → Security with the passkeys row focused

#### Scenario: Role-filtered entries
- **WHEN** a member types "smtp" in the command palette
- **THEN** no "Settings › Server › Outgoing email" entry is listed

#### Scenario: Offline
- **WHEN** the device is offline and the user types "briefing" in the command palette
- **THEN** "Settings › General › Start view and briefing › Show the briefing" is listed and opens the row
