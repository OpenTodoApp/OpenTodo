## ADDED Requirements

### Requirement: The theme and the typeface for native code
Over bridge version 2 the web app SHALL send the shell the resolved colour roles of the account's current theme for both the light and the dark side, its corner scale, density and typeface, when the channel opens and whenever any of these change. The Android and iOS apps SHALL bundle the web app's typeface so native and web screens use the same letters. A shell SHALL ignore a role it does not know and SHALL fall back to the nearest known role for one it misses. Nothing is sent outside the app, and no data is added.

#### Scenario: Theme changed in Settings
- **WHEN** the person chooses Nord in Settings on the phone
- **THEN** the shell receives the new roles in the same second, and the native surfaces redraw in Nord without a restart

#### Scenario: An older shell
- **WHEN** the web app adds a colour role that the shell's contract version does not know
- **THEN** the role is not sent to that shell, and the shell draws with the roles it knows
