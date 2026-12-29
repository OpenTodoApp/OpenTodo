# Spec Delta

## ADDED Requirements

### Requirement: Task titles in notifications on an encrypted account
On an account with end-to-end encryption the web app SHALL hand a shell a task's title and due text for a notification only while "Show decrypted task titles" is on for that device, a switch only such an account has (OpenSpec `reminders` "Notification settings"). It SHALL be off until the person turns it on, and the device's "include task titles" option, which belongs to an account without encryption, SHALL NOT count, whatever it is or was. The switch SHALL cover everything a shell shows as a notification with a task's title: scheduled reminders, urgent alarms, location reminders and the running Focus session. While it is on, these SHALL read exactly as on an account without encryption; while it is off, the shell SHALL be handed no title and no due text and SHALL show its generic text.

The titles SHALL come from the device's own decrypted copy, and neither they nor the choice SHALL be sent to the server, so the switch works offline. It is stored on the device and never synced, so there is nothing to converge, and signing out SHALL forget it. While the account is locked the shell SHALL be handed nothing, whatever the switch says, from the first hand-over after a start on, and SHALL delete what it holds. When the account is locked on the device, the shell SHALL also remove the reminder notifications and the Focus session's end it is showing, since they may name their tasks. Text the device has not decrypted yet SHALL count as none, so a notification never shows ciphertext. On a lock screen set to hide private content, Android's reminder notifications SHALL read the generic text.

#### Scenario: Never turned on
- **WHEN** an encrypted account is unlocked in the app, "Show decrypted task titles" was never turned on, and a reminder fires
- **THEN** the shell was handed no title and no due text, the notification reads the generic text, and the task opens decrypted on tap

#### Scenario: Turned on
- **WHEN** the person turns "Show decrypted task titles" on and the reminder of "Call the plumber", due today at 14:00, fires with the app closed
- **THEN** the notification is titled "Call the plumber" with the due text an account without encryption shows, and no request to the server carried the title

#### Scenario: An earlier choice does not count
- **WHEN** "include task titles" was on for the device's account and the person turns end-to-end encryption on
- **THEN** the next hand-over carries no titles, and reminders read the generic text until the person turns "Show decrypted task titles" on

#### Scenario: Turned off again
- **WHEN** the person turns the switch off while titled reminders are scheduled on the phone
- **THEN** the schedule is handed over again without titles, and those reminders read the generic text when they fire

#### Scenario: Location reminder and Focus session
- **WHEN** the switch is on and the person arrives at a location reminder's place, or runs a Focus session on a task
- **THEN** that notification names the task

#### Scenario: Locked with titles on
- **WHEN** the switch is on and the person locks the encrypted account on the device
- **THEN** the shell deletes its schedule with the titles, removes the reminder notifications already shown, and shows no reminder until the device is unlocked, after which the titles are handed over again

#### Scenario: Not decrypted yet
- **WHEN** the switch is on and a reminder is handed over for a task whose title is still ciphertext on the device
- **THEN** it carries no title, the notification reads the generic text, and the title is handed over once it is decrypted

#### Scenario: Started while locked
- **WHEN** the switch is on, the account is locked on the device, and the app is opened or refreshes in the background
- **THEN** every hand-over is empty from the first one on: no reminder, no location reminder, no Focus session and no title

## MODIFIED Requirements

### Requirement: Reminders scheduled on the device
A shell SHALL deliver reminders without a push service: the web app, while it runs in the shell, SHALL hand the shell the reminders due in the next 7 days (reminder id, task id, firing time, and the title only when the device's "include task titles" option is on, or, on an encrypted account, its switch for that: "Task titles in notifications on an encrypted account") whenever they change, and the shell SHALL schedule each as an exact alarm and show a system notification at its time, titled from the handed-over title or a generic text in the device's language. The shell SHALL refresh the schedule at least hourly by running the web app briefly in the background, so a reminder created on another device fires on this one. A notification SHALL offer Snooze 10 min and Dismiss, which SHALL act through the web app's own reminder operations (opened in the background), and a tap SHALL open the task. The schedule and the handed-over titles SHALL be stored only in the app's private storage and SHALL be deleted on sign-out, on lock of an encrypted account and when the server is changed.

#### Scenario: Reminder fires with the app closed
- **WHEN** a reminder is due at 15:00, the app was last open at 14:00 and is closed
- **THEN** the phone shows a notification at 15:00 with the task's title (or the generic text), without any push service being involved

#### Scenario: Reminder set on another device
- **WHEN** a reminder for 18:00 is created on the user's laptop at 16:00 and the phone's app stays closed
- **THEN** the phone has scheduled it by 17:00 at the latest and shows the notification at 18:00

#### Scenario: Snooze from the notification
- **WHEN** the user taps Snooze 10 min on the notification
- **THEN** the reminder's firing time moves by ten minutes as one reminder operation that reaches every device, and the notification shows again ten minutes later

#### Scenario: Encrypted account
- **WHEN** the account uses end-to-end encryption, the device is unlocked and task titles were not turned on for it
- **THEN** the handed-over schedule carries no titles, the notification reads the generic text, and the task opens decrypted on tap

#### Scenario: Locked device
- **WHEN** the user locks the encrypted account on the device
- **THEN** the shell deletes its schedule and shows no reminder until the device is unlocked again

### Requirement: Reminders by push through UnifiedPush
The Android shell MAY offer the bridge capability `push`: it registers with the UnifiedPush distributor the user chose, and hands the web app a Web Push subscription (the endpoint the distributor gave, and a public key and secret the shell made on the phone). The web app SHALL subscribe the device with it on the user's server, exactly as a browser is subscribed, and SHALL do so only when the user turned push delivery on, the server offers push, and the shell lists the capability. The shell SHALL keep the private key on the phone, never hand it to the page, and SHALL use no push service of its own and no service the user did not choose.

When the distributor delivers a message, the shell SHALL decrypt it on the phone (RFC 8291), and for a reminder SHALL show the same notification, with the same actions, as a reminder scheduled on the device, without the web app running. A reminder message without a title SHALL be shown with the title of the same reminder of the same task in the device's schedule when the schedule has one, else with the generic text. A reminder SHALL alert once: when both the device's schedule and a push carry it, the second SHALL replace the first without another sound. A message that cannot be decrypted or is not a reminder SHALL show nothing. After a message the shell SHALL refresh in the background, so its schedule and widgets follow.

When the distributor gives a new endpoint, the shell SHALL keep it and the web app SHALL subscribe it at its next run; when the distributor unregisters the app, or the user turns push delivery off, signs out or changes servers, the shell SHALL forget the registration and its keys and the web app SHALL remove the device's subscription from the server. Reminders scheduled on the device SHALL keep working with or without push. Nothing here writes task data: a notification's actions are the web app's own operations, which apply on the device, work offline and converge like any other.

The subscription the shell hands over and a message the server encrypts for it SHALL be part of the shared bridge fixtures, written by the server's own encryption.

#### Scenario: A reminder set on another device a minute ago
- **WHEN** push delivery is on, the Android app is closed, and a reminder due in two minutes is added on a computer
- **THEN** the phone shows the reminder at its time, with Done, Snooze 10 min and Dismiss, although the phone never refreshed in between

#### Scenario: Scheduled on the phone and pushed
- **WHEN** a reminder is both in the phone's schedule and pushed by the server at the same time
- **THEN** the phone alerts once and shows one notification

#### Scenario: No distributor
- **WHEN** no UnifiedPush app is installed
- **THEN** the shell reports that push is unavailable, the setting says a UnifiedPush app is needed, and reminders scheduled on the phone work as before

#### Scenario: The distributor rotates the endpoint
- **WHEN** the distributor gives the app a new endpoint while the app is closed
- **THEN** the next background run subscribes the new endpoint on the server and removes the old one, and reminders in between still fire from the phone's schedule

#### Scenario: Sign-out
- **WHEN** the user signs out
- **THEN** the device's subscription is removed from the server, the shell unregisters from the distributor and deletes its keys, and a later message for that registration shows nothing

#### Scenario: A message the app cannot read
- **WHEN** the distributor delivers bytes that do not decrypt with the app's keys
- **THEN** nothing is shown and nothing of the message is logged beyond its length

#### Scenario: Encrypted account
- **WHEN** the account is end-to-end encrypted and task titles were not turned on for it on the phone
- **THEN** the pushed reminder carries no task name, the notification reads the generic text, and the task opens decrypted on tap

#### Scenario: Encrypted account with task titles on
- **WHEN** task titles were turned on for the encrypted account on the phone and a push arrives for a reminder in the phone's schedule
- **THEN** the message carries no task name, and the notification shows the title and the due text from the schedule

#### Scenario: Encrypted account, a reminder the phone does not know yet
- **WHEN** task titles were turned on for the encrypted account and a push arrives for a reminder set on a computer a minute ago, which the phone has not scheduled
- **THEN** the notification reads the generic text, and the task opens decrypted on tap

#### Scenario: Fixture
- **WHEN** the server's encryption changes how it writes a message
- **THEN** the server test that writes the fixture fails until it is regenerated, and then the Android unit test fails until the shell decrypts the new form
