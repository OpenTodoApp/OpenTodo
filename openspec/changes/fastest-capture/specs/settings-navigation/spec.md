# settings-navigation

## ADDED Requirements

### Requirement: Fastest ways to add a task on this device

Settings → Capture SHALL start with the ways to add a task from outside the app that work on the device in use, the fastest first, each with the one control that sets it up. In the Android app these SHALL be the Quick add notification, the quick settings tile and the home screen widget; in the iPhone and iPad app Siri, Control Center and the Lock Screen; in a browser on a computer the browser extension and Buddy, with their keys. A way that does not work on the device or for the account SHALL NOT be shown, and without any the group SHALL be absent. A setting shown here SHALL NOT appear a second time on the page. The group SHALL work offline, write nothing that syncs and make no request to another host until the person opens a link. Every control SHALL be reachable from the keyboard.

#### Scenario: Android phone
- **WHEN** a person opens Settings → Capture in the Android app
- **THEN** the Quick add notification, the quick settings tile and the home screen widget are at the top, and neither Siri nor the browser extension is among them

#### Scenario: iPhone
- **WHEN** a person opens Settings → Capture in the iPhone app and asks to be shown the Control Center button
- **THEN** the steps to add it are shown

#### Scenario: Computer
- **WHEN** a person opens Settings → Capture in a desktop browser
- **THEN** the browser extension with its keys and Buddy with its keys are at the top, and no request went to either before a link is opened

#### Scenario: Offline
- **WHEN** the device is offline
- **THEN** the group shows the same ways, and the Quick add notification can still be turned on
