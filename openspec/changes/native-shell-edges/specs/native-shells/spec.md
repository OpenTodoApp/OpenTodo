## ADDED Requirements

### Requirement: The page meets the iOS status bar
In the iOS shell the page SHALL reach the top edge of the screen under the status bar without the opaque strip the installed web app keeps there against Safari's blur: what the page draws at its top, such as the light behind a list's title, SHALL continue under the clock and the status icons without a seam. Once the content scrolls, the phone header's bar SHALL cover the status bar area as it covers the header, so no row's text shows under the clock. A browser, the installed web app and a shell that does not run the page under its status bar SHALL keep the strip. This is presentation only and needs no connection.

#### Scenario: A list at rest in the iPhone app
- **WHEN** the Inbox or a project is open in the iPhone app in light mode, scrolled to the top
- **THEN** the light behind the title runs up under the clock and the status icons with no flat band and no seam, and the icons stay readable

#### Scenario: A scrolled list in the iPhone app
- **WHEN** the user scrolls a long project down in the iPhone app
- **THEN** the phone header's bar covers the status bar area and no row's text shows behind the clock

#### Scenario: The installed web app keeps its strip
- **WHEN** the same project is open in the installed web app in Safari on an iPhone
- **THEN** the opaque strip covers the status bar area as before, and the safe-area check passes unchanged
