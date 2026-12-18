## MODIFIED Requirements

### Requirement: The Native screens setting
The Android app, and the iOS app once it has the frame, SHALL offer **Native screens (beta)** in Settings → Appearance when the app and the web app both support the native frame. It SHALL be on unless the person turned it off, on a new install and on an update alike, and SHALL never change a value the person set. It SHALL apply at once without a reload of the data, keeping the current route. It SHALL be stored on the device only and never synced. With it off, the app SHALL behave exactly as before this capability.

#### Scenario: Turn it on
- **WHEN** the person turns Native screens on in Settings
- **THEN** the native tab bar appears, Settings stays open as a page in the frame, and Back returns to the screen before Settings

#### Scenario: A new install
- **WHEN** the person installs the app and signs in for the first time
- **THEN** the native frame, Today and the lists show without visiting Settings

#### Scenario: Turned off before
- **WHEN** the person had turned Native screens off and updates the app
- **THEN** it stays off

#### Scenario: Not offered
- **WHEN** the app runs against a server whose web app does not support the frame
- **THEN** Settings → Appearance shows no Native screens setting
