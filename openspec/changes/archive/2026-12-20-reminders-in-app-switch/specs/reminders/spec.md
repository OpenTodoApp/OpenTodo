## ADDED Requirements

### Requirement: Reminders in the app per device
Settings → Notifications → Reminders SHALL offer a switch, Reminders in the app, on by default and stored on the device only. While it is off, the device SHALL show no in-app reminder card. Push notifications and the system notification a hidden tab shows on a device without push SHALL NOT be affected, and reminders SHALL keep firing on the account's other devices as before.

#### Scenario: Off on the desktop, push on the phone
- **WHEN** the user turns Reminders in the app off on the desktop and a reminder fires while the app is open there
- **THEN** no card appears on the desktop, and the phone still gets the push notification

#### Scenario: On again
- **WHEN** the user turns the switch back on while a reminder is due and not dismissed
- **THEN** its card appears
