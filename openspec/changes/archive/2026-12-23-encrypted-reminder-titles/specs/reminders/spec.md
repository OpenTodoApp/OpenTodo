# Spec Delta

## MODIFIED Requirements

### Requirement: Notification settings
Settings SHALL offer, per device, enabling and disabling push notifications, the "include task titles" option, and a test notification. Enabling SHALL request the browser permission and register the subscription; disabling SHALL remove the subscription on the server. Signing out SHALL remove the device's subscription. On a device running in a native shell with the `reminders` capability (OpenSpec `native-shells`), the same switch SHALL enable and disable the shell's device-scheduled reminders instead of a push subscription, the test action SHALL show a notification through the shell and report that outcome, and "include task titles" SHALL govern the titles handed to the shell; no push subscription SHALL be created on such a device. In such a shell both settings SHALL be on until the user turns them off: a device where the switch was never touched is handed the coming reminders with their titles, and a device where the user turned either off SHALL stay off across updates. On an account with end-to-end encryption such a shell's settings SHALL offer a switch of its own, "Show decrypted task titles", in the place of "include task titles", off until the user turns it on there (OpenSpec `native-shells` "Task titles in notifications on an encrypted account"). It SHALL say that reminders then name the task and that the lock screen can show it, and neither setting SHALL change the other. An account without encryption, and a browser, SHALL NOT have the switch, on the page or in the settings search. The settings are per device, stored on the device, and never synced. The words Settings uses for the phone's own settings SHALL name the platform the app runs on.

#### Scenario: Enable on this device
- **WHEN** the user enables notifications and grants the browser permission
- **THEN** the device is subscribed, the test action shows a notification, and the setting reads as enabled after a reload

#### Scenario: Permission denied
- **WHEN** the browser permission is denied
- **THEN** the setting stays off with an explanation and reminders are still delivered in-app

#### Scenario: Test reports the server's outcome
- **WHEN** the user runs the test on a subscribed device
- **THEN** a real push is sent to this device through the push service and Settings shows the outcome reported by the server, never a success message the device cannot back up

#### Scenario: Test without a subscription
- **WHEN** the user runs the test on a device that has no subscription on the server
- **THEN** Settings says this device is not subscribed, offers to enable notifications, and does not claim a notification was sent

#### Scenario: Enable in the Android app
- **WHEN** the user enables notifications in the Android app and grants Android's notification permission
- **THEN** no push subscription is created, the shell is handed the coming reminders, the test action shows a notification through the shell within a few seconds, and the setting reads as enabled after a reload

#### Scenario: Android permission refused
- **WHEN** the user refuses Android's notification permission
- **THEN** the setting stays off, Settings explains where to allow notifications for the app, and reminders are still delivered in-app

#### Scenario: Fresh install of an app
- **WHEN** the user opens Settings → Notifications in a newly installed Android or iOS app
- **THEN** notifications through the app and task titles both read On, without the user having turned them on

#### Scenario: Turned off before the update
- **WHEN** a user who turned notifications through the app off updates the app and the server
- **THEN** the setting still reads Off and no reminder is handed to the phone

#### Scenario: Wording on iPhone
- **WHEN** iOS refuses notifications for the app
- **THEN** the explanation names the iPhone's Settings, not Android's

#### Scenario: Encrypted account
- **WHEN** the user of an end-to-end encrypted account opens Settings → Notifications in the Android or iOS app and never chose about task titles there
- **THEN** notifications through the app reads On, "Show decrypted task titles" is there and reads Off, and "include task titles" is not there, also when that was on before the account was encrypted

#### Scenario: Titles turned on for an encrypted account
- **WHEN** that user turns "Show decrypted task titles" on, with or without a connection
- **THEN** the setting reads On after a reload, the coming reminders are handed to the phone again with their titles, nothing is sent to the server, and the user's other devices are unchanged

#### Scenario: Only where it applies
- **WHEN** the account is not encrypted, or the user opens Settings in a browser
- **THEN** "Show decrypted task titles" is neither on the page nor found by the settings search
