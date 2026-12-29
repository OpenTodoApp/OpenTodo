## ADDED Requirements

### Requirement: Floating reminders follow the device's time zone
A relative reminder whose task (or the task above it that it counts from) has a floating due, with or without a time, and every deadline reminder, SHALL fire at its wall time in the time zone of the device the person is using. Each device SHALL remember the time zone it last computed reminders in; when it runs in another zone, after a completed pull and as soon as the app sees the zone change, it SHALL rewrite the firing time of every such reminder that is live, not yet delivered or dismissed, due in the future and whose task is open, to the same wall time in the new zone, but only when the reminder still holds the firing time computed in the remembered zone, so a snoozed reminder or one moved by another device keeps its time. Reminders of a zoned due and absolute reminders SHALL NOT move. A device's first run SHALL only record its zone. The rewrites SHALL be ordinary reminder operations, written offline and converging by last-writer-wins, so the server's push and the other devices' schedules follow. The web app SHALL hand the native schedule and widgets over again when the zone changes, and the Android app SHALL start a background refresh of the web app when the system time zone changes.

#### Scenario: Flying west
- **WHEN** a task is due tomorrow at 09:00 (floating) with an "At due time" reminder set in Asia/Shanghai, and the phone moves to America/New_York and the app runs there
- **THEN** the reminder fires at 09:00 New York time, not at 20:00 the evening before

#### Scenario: A fixed moment stays
- **WHEN** the task's time is fixed to the Asia/Shanghai zone, or the reminder is absolute
- **THEN** the reminder keeps its moment after the move

#### Scenario: A snoozed reminder stays
- **WHEN** a floating reminder was snoozed to 10:00 before the zone changed
- **THEN** it keeps the snoozed moment

#### Scenario: The computer at home
- **WHEN** the phone moved the reminders to New York and a computer still in Asia/Shanghai syncs
- **THEN** the computer, whose zone did not change, leaves them where the phone put them

#### Scenario: Offline
- **WHEN** the phone changes zone without a network
- **THEN** it moves the reminders locally and its own notifications follow at once, and the moves sync once it is online
