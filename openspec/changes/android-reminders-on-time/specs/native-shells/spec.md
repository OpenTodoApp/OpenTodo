## ADDED Requirements

### Requirement: Battery optimisation is explained on Android
The Android shell SHALL offer the bridge capability `battery-settings` from the visible app. Its method `batteryRestricted` SHALL answer whether Android restricts the app in the background (it is not exempt from battery optimisation), and `openBatterySettings` SHALL open the app's own page in the system settings, where the user lets it run unrestricted; the shell SHALL NOT ask with the system's direct exemption dialog and SHALL NOT change the setting itself. While the app is restricted, notifications are on for the device and delivery through UnifiedPush is off, Settings → Notifications SHALL show a notice that reminders set on other devices can arrive late, with **Allow** opening that page. The web app SHALL read the state again when it becomes visible, so the notice goes once the user returns with the app unrestricted. Nothing here changes task data or needs the network.

#### Scenario: A restricted app
- **WHEN** an Android user with notifications on and no UnifiedPush opens Settings → Notifications while the app is optimised by Android
- **THEN** a notice says reminders set on other devices can arrive late, with **Allow**

#### Scenario: Allow
- **WHEN** the user taps **Allow**, sets OpenTodo's battery use to Unrestricted and comes back
- **THEN** the notice is gone

#### Scenario: UnifiedPush on
- **WHEN** delivery through UnifiedPush is on
- **THEN** no battery notice shows

#### Scenario: An older shell
- **WHEN** the web app runs in a shell that does not list `battery-settings`
- **THEN** no battery notice shows and nothing is called

### Requirement: The Android schedule refreshes around reminders
Whenever the Android shell arms the handed-over schedule, it SHALL also arm one inexact wake-up, allowed while the phone is idle, ten minutes before the earliest reminder that fires more than eleven minutes later, replacing the one armed before; with no such reminder it SHALL arm none. The wake-up, and every reminder the shell shows from its own schedule, SHALL start one background refresh of the web app when there is a network (several at once share one), the same refresh a pushed reminder starts: the web app syncs and hands over the schedule and the widget data again. The wake-up SHALL be cancelled with the schedule on sign-out, on lock of an encrypted account and when the server changes. A refresh changes nothing but through the web app's own operations; offline, the alarms armed stay as they are and the refresh runs once the phone is online.

#### Scenario: Moved on the computer
- **WHEN** a reminder for 15:00 is armed on the phone and the user moves it to 17:00 on a computer at 13:00 while the phone's hourly refresh is held back
- **THEN** the phone refreshes at about 14:50 and the reminder rings at 17:00, not at 15:00

#### Scenario: Completed on the computer
- **WHEN** the task of a reminder armed on the phone is completed on a computer an hour before it is due
- **THEN** the refresh before the reminder drops it and it does not ring

#### Scenario: After a reminder rings
- **WHEN** a reminder rings on the phone
- **THEN** the app syncs in the background and the reminders and widgets reflect changes made elsewhere

#### Scenario: Nothing ahead
- **WHEN** the next reminder is five minutes away, or there is none
- **THEN** no wake-up is armed for it
