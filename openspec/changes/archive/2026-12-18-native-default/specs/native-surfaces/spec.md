## MODIFIED Requirements

### Requirement: The Native screens setting
The Android and iOS apps SHALL always draw native screens where they support the native frame, with no setting to turn them off, whatever an earlier version stored. Settings → Appearance SHALL offer **Native screens** only to an older app that reports them off, so its person can turn them on; the row SHALL go once they are on. Turning them on SHALL apply at once without a reload of the data, keeping the current route, and SHALL be stored on the device only and never synced.

#### Scenario: An app with native screens
- **WHEN** the person opens Settings → Appearance in the Android or iOS app
- **THEN** native screens are drawn and Settings shows no Native screens row

#### Scenario: Turned off before the update
- **WHEN** the person had turned Native screens off and updates the app
- **THEN** native screens are drawn

#### Scenario: Turn it on
- **WHEN** an app from before this change reports Native screens off and the person turns them on in Settings
- **THEN** the native tab bar appears, Settings stays open as a page in the frame, and the Native screens row is gone

#### Scenario: Not offered
- **WHEN** the app runs against a server whose web app does not support the frame
- **THEN** Settings → Appearance shows no Native screens setting
