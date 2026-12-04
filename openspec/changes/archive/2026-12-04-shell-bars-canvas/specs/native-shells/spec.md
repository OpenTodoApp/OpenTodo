## MODIFIED Requirements

### Requirement: System bars follow the app's theme
A shell MAY offer the bridge capability `system-bars`, which lets the web app hand it the bar colour as `#rrggbb` and whether the icons on it must be light. A shell that offers it SHALL colour the phone's status bar (and on Android the navigation bar) with it and SHALL show light icons when the payload asks for them and dark icons otherwise, whatever the phone's own appearance is (on iOS, where the status bar is drawn over the page, the colour SHALL fill the web view's background and under-page area). Choosing the icons SHALL NOT change the appearance the page sees from the system. A shell SHALL remember the last colour and icon choice and apply them at its next launch before the page is drawn, and SHALL ignore a malformed payload. The colour the web app hands over SHALL be the canvas the page draws under the status bar, in light mode as in dark mode (the browser's own bar may keep the accent), so the icons stay readable over it. The web app SHALL hand the colour over whenever the bar colour changes, and SHALL NOT call the method on a shell that does not list the capability. The payload SHALL be part of the shared bridge fixtures.

#### Scenario: Theme change on Android
- **WHEN** the user switches the dark side's theme while the Android app is in dark mode
- **THEN** the status and navigation bars take the new theme's bar colour in the same moment the page changes

#### Scenario: Dark theme under a light system on iPhone
- **WHEN** the iPhone is in light appearance and the user chooses a dark theme in the app
- **THEN** the status bar icons turn light, and a page that follows the system still sees a light system

#### Scenario: Malformed payload
- **WHEN** the shell receives a colour `red` or a payload without `dark`
- **THEN** it keeps its current bars and logs nothing that contains the payload beyond its length

#### Scenario: Fixture changes
- **WHEN** a change renames the `dark` field of the payload
- **THEN** the web fixture test fails until the fixture is regenerated, and then the Android and iOS unit tests fail until the shells read the new field

#### Scenario: Light mode on iPhone
- **WHEN** the iOS app shows Today in light mode with the default theme and any accent
- **THEN** the shell is handed the light canvas colour with dark icons, so the time and status icons are readable
