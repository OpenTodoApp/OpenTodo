## MODIFIED Requirements

### Requirement: Notification bell marker
The notification bell in the sidebar footer SHALL be shown only once the device's notification cache holds at least one notification, read or unread; before that, and while the cache is being read, the footer SHALL have no bell, and once shown it SHALL stay. The bell SHALL show a dot in the accent colour for one unread notification, a small count in the accent colour above one, and nothing with none; its accessible name SHALL state the number ("Notifications, 2 unread"). The mark is read from the local notification cache, so it is correct offline and changes with every sync; nothing is written for it.

#### Scenario: One notification
- **WHEN** one unread notification arrives on sync
- **THEN** the bell shows a dot in the accent colour and no number, and its accessible name is "Notifications, 1 unread"

#### Scenario: Several notifications
- **WHEN** a third unread notification arrives
- **THEN** the bell shows "3" in a small accent count, never in red, and reading the first one from the list changes it to "2"

#### Scenario: Nothing has reached the device
- **WHEN** a person who works alone opens the app on an account that never received a notification
- **THEN** the sidebar footer has no bell, and when the first notification arrives on sync the bell appears with its dot and stays after it is read
