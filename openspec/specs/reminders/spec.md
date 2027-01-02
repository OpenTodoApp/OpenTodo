# reminders Specification

## Purpose
Defines reminders attached to tasks: when they fire, how they follow a task's due date, how they are delivered in the app and through web push, how devices subscribe to push, and how snooze and dismiss behave offline and across devices.

## Requirements

### Requirement: Reminder entity
A reminder SHALL belong to exactly one task and SHALL carry a kind (relative, absolute or deadline), an offset in minutes for relative and deadline reminders, a firing time as a Unix millisecond instant, optional delivered and dismissed times, a creation time and an optional deletion time. A task MAY have several reminders. Every reminder write SHALL be a field-level operation applied locally first, so reminders work offline and converge by per-field last-writer-wins like tasks.

#### Scenario: Add a reminder offline
- **WHEN** the device is offline and the user adds a reminder to a task
- **THEN** the reminder appears in the task's detail panel at once, survives a reload, and is uploaded on the next successful sync

#### Scenario: Concurrent edits converge
- **WHEN** device A changes a reminder's offset while device B deletes the same reminder, both offline, and both sync
- **THEN** every device shows the reminder deleted, because the deletion time is a tombstone field

#### Scenario: Invalid reminder values
- **WHEN** a client submits a reminder with an unknown kind, a non-integer offset, a firing time that is not a positive number, or a task id that is not a string
- **THEN** the write is rejected as an invalid operation and nothing changes

### Requirement: Relative reminders follow the due time
A relative reminder SHALL fire at the task's due time plus its offset (negative offsets mean before). A task without a due date of its own SHALL count from the due date of the nearest task above it that has one (its parent, or higher up, whether that task is open or completed); a due date of its own SHALL always win. For a task with a due date but no time, the due time SHALL be taken as 09:00 in the local time zone of the device that computes it. The device or server that changes a task's due date or time SHALL recompute, in the same batch of operations, the firing time of every relative reminder of that task and of every subtask below it that counts from it, so the tasks and their reminders move together; moving a task under another parent SHALL recompute the reminders of that task, when it has no due date of its own, and of the subtasks below it that count from it. A reminder that had no date to count from SHALL show that it is not scheduled because neither the task nor a task above it has a due date, and the task panel SHALL name the task above whose date a reminder counts from. The date a reminder counts from SHALL be derived from synced rows, so a device computes it offline, and the firing times written with the date converge with it by last-writer-wins.

#### Scenario: Due date moved
- **WHEN** a task due tomorrow at 10:00 with a "30 minutes before" reminder is rescheduled to Friday at 15:00
- **THEN** the reminder fires on Friday at 14:30 on every device after sync

#### Scenario: Due date cleared
- **WHEN** the due date of a task with relative reminders is cleared
- **THEN** its relative reminders are kept but have no firing time and do not fire until the task gets a due date again

#### Scenario: Two devices reschedule offline
- **WHEN** two devices move the same task to different dates offline and both sync
- **THEN** the due date and the reminder firing time on every device both come from the device whose edit won, never a mix of the two

#### Scenario: Subtask without a date counts from its parent
- **WHEN** "Service the boiler" is due on 1 December at 10:00 and its undated subtask "Book the engineer" gets a "30 days before" reminder
- **THEN** the reminder fires on 1 November at 10:00, and the panel says it counts from the due date of "Service the boiler"

#### Scenario: Parent moved
- **WHEN** "Service the boiler" is moved to 5 January at 10:00, on a device or through the API
- **THEN** the subtask's reminder fires on 6 December at 10:00 on every device, written in the same batch as the parent's due date

#### Scenario: Subtask with its own date
- **WHEN** "Book the engineer" gets its own due date of 20 November
- **THEN** its reminder counts from 20 November, and moving the parent no longer moves it

#### Scenario: Repeating parent completed
- **WHEN** a monthly parent due on 10 April is completed and rolls forward to 10 May, and its undated subtask has a "1 day before" reminder
- **THEN** the subtask's reminder fires on 9 May

#### Scenario: Moved under another parent
- **WHEN** the undated subtask is moved under a task due on 1 March
- **THEN** its reminder counts from 1 March

#### Scenario: Nothing above has a date
- **WHEN** the parent's due date is cleared and no task above has one
- **THEN** the reminder is kept without a firing time, and the panel says it is not scheduled because neither the task nor a task above it has a due date

#### Scenario: Reminders saved before the change
- **WHEN** a device syncs holding a relative reminder on an undated subtask saved without a firing time, under a parent with a due date
- **THEN** the device writes the firing time it counts to; when that time has already passed the reminder is written dismissed, so nothing fires late

#### Scenario: Another member moves a shared parent
- **WHEN** another member moves the due date of a parent in a shared project and this device syncs
- **THEN** this device recomputes its own reminders on the parent's undated subtasks

### Requirement: Absolute reminders
An absolute reminder SHALL fire at a moment chosen by the user, independent of the task's due date, and SHALL be displayed in the viewer's local time zone. Changing the task's due date SHALL not move an absolute reminder.

#### Scenario: Absolute reminder across zones
- **WHEN** a user in one time zone sets a reminder for 09:00 their time and views the task from a device in a zone two hours ahead
- **THEN** the second device shows the reminder at 11:00 and both devices fire it at the same instant

#### Scenario: Reminder on an undated task
- **WHEN** the user adds an absolute reminder to a task that has no due date
- **THEN** the reminder is accepted and fires at the chosen moment

### Requirement: In-app delivery
While the app is open on a device, a reminder whose firing time has passed and that is neither dismissed nor on a completed or deleted task SHALL be shown as an in-app notification naming the task, with snooze and dismiss actions reachable from the keyboard. In-app delivery SHALL work without network access and SHALL not duplicate a system notification already shown on the same device for the same reminder.

#### Scenario: Reminder fires while working offline
- **WHEN** the device is offline, the app is open and a reminder's firing time arrives
- **THEN** an in-app notification for the task appears within one minute and offers Snooze and Dismiss

#### Scenario: Completed task
- **WHEN** a task is completed before one of its reminders fires
- **THEN** that reminder is not shown on any device

#### Scenario: App in the foreground with push enabled
- **WHEN** a push for a reminder arrives on a device where the app is focused
- **THEN** the reminder is shown in-app only, and no system notification is added

### Requirement: Push subscriptions per device
A device MAY register a web push subscription with `POST /api/v1/push/subscriptions` and remove it with `DELETE /api/v1/push/subscriptions/{id}`; `GET /api/v1/push/vapid-key` SHALL return the server's public push key. All three routes SHALL require authentication. Subscriptions SHALL be stored per user and device, one per device, and are device state outside the op log and the export.

#### Scenario: Subscribe
- **WHEN** an authenticated device posts a valid subscription with its device id
- **THEN** the response is 201 with the subscription id, and reminders due afterwards are pushed to that device

#### Scenario: Unauthenticated request
- **WHEN** a request to any `/api/v1/push/` route carries no valid session or token
- **THEN** the response is 401 with the error envelope and code `unauthenticated`

#### Scenario: Invalid subscription
- **WHEN** the posted body lacks an endpoint URL or the encryption keys the browser provides
- **THEN** the response is 400 with code `invalid_input` and nothing is stored

#### Scenario: Push service rejects the subscription
- **WHEN** the push service answers that a stored subscription is gone
- **THEN** the server removes that subscription and the device is offered to re-enable notifications on its next visit

### Requirement: Push delivery
The server SHALL check for due reminders at least once a minute and SHALL send one push per due reminder to every subscribed device of the task's owner, unless the reminder is dismissed or its task is completed or deleted. Delivery SHALL be recorded on the reminder as an operation authored by the server, so devices learn that it fired. A reminder SHALL be pushed at most once per firing time; a snooze sets a new firing time and SHALL be pushed again.

#### Scenario: Closed app receives a push
- **WHEN** a reminder is due and the user's phone has the app installed and closed with notifications enabled
- **THEN** the phone shows a system notification within one minute of the firing time

#### Scenario: Server restarts over a firing time
- **WHEN** the server is down when a reminder is due and starts again later
- **THEN** the reminder is pushed once after startup and is not pushed again

#### Scenario: Push disabled by the operator
- **WHEN** the operator has turned push off
- **THEN** the push routes answer 404 `not_found`, no push is sent, and in-app delivery still works

### Requirement: Push key material needs no configuration
On the first start that needs them, the server SHALL generate a push signing key pair and store it under the data directory with the same permissions as the database. The key pair SHALL be reused on later starts and SHALL be included in a backup of the data directory. No environment variable SHALL be required.

#### Scenario: Fresh data directory
- **WHEN** the server starts with an empty data directory and a device enables notifications
- **THEN** a public key is served and the subscription succeeds without any operator action

#### Scenario: Restore from backup
- **WHEN** the data directory is restored on a new host
- **THEN** existing subscriptions keep receiving pushes without devices re-subscribing

### Requirement: Push payload privacy
A push payload SHALL contain only the reminder id, the task id and the firing time, unless the subscribing device opted in to include task content; it SHALL never contain the task description. The device SHALL build the notification text from its local copy of the task when available and SHALL fall back to a generic text otherwise. Its texts SHALL be in the interface language stored on that device (OpenSpec `localization`), else English.

#### Scenario: Default payload
- **WHEN** a device subscribed without opting in and a push for "Call the dentist" is delivered
- **THEN** the payload carries no task title, and the notification shows the title read from the device's local store

#### Scenario: Opt-in payload
- **WHEN** a device subscribed with "include task titles" enabled
- **THEN** the payload carries the task title so the notification is complete even before the device has synced that task

#### Scenario: Notification in the user's language
- **WHEN** the language stored on the device is German, the date format is `day-month` and a push arrives for a task due 2026-11-03 at 15:00
- **THEN** the notification body reads `Fällig 3. Nov., 15:00` and its actions read `10 Min. später` and `Verwerfen`

#### Scenario: No language stored
- **WHEN** the device's local store has no preferences row, as on a database written by an older release
- **THEN** the notification texts are English

### Requirement: Snooze and dismiss
Snoozing a reminder SHALL set a new firing time (10 minutes, 1 hour, tomorrow at 09:00 local, or, from the in-app notification, a date and time the user picks with **Until…**) and clear its delivered time; dismissing SHALL set the dismissed time. Both SHALL be available from the in-app notification, from the system notification's actions and from the task's detail panel, and SHALL be recorded as ordinary operations, queued when offline and converging by last-writer-wins. **Until…** SHALL open the date and time fields of an "At a time" reminder on the card, starting at the next full hour; Escape in them SHALL close them only.

#### Scenario: Snooze from a system notification while offline
- **WHEN** the user taps "Snooze 10 min" on a system notification with no network
- **THEN** the reminder is rescheduled locally, fires again in 10 minutes on that device, and the change is uploaded on reconnect

#### Scenario: Dismissed on one device, snoozed on another
- **WHEN** the same fired reminder is dismissed on device A and later snoozed on device B before either syncs
- **THEN** after sync every device shows the reminder snoozed, because the later edit wins per field, and it fires once more at the snoozed time

#### Scenario: Snooze until a chosen time
- **WHEN** the user presses **Until…** on an in-app notification at 16:27, keeps the proposed 17:00 or picks Friday 14:30, and presses Snooze
- **THEN** the reminder fires again at that moment on every device, and the task's due date and deadline are unchanged

#### Scenario: A moment already past
- **WHEN** the picked date and time is before now
- **THEN** nothing is written and the fields say "Pick a time after now."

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

### Requirement: Reminders in the Trash and archived projects
A reminder SHALL not be delivered, in the app, by push, through a notification channel or by a native shell's device-scheduled notifications, while its task, or a task above it, is deleted or while the task's project or any ancestor project is deleted or archived. Suppression SHALL not record delivery or dismissal, so after a restore or unarchiving a reminder fires at its time, and one whose time passed meanwhile is delivered once on the next check. Devices SHALL apply the rule from local data offline; it converges because it derives from synced deletion times and archived flags. The web app and the server SHALL apply the same rule, pinned by shared vectors.

#### Scenario: Task in a trashed project
- **WHEN** a reminder falls due on a task whose project is in the Trash
- **THEN** no push is sent, no in-app notification appears, and the reminder is not marked delivered

#### Scenario: Sub-project under a trashed ancestor
- **WHEN** concurrent offline edits leave a live sub-project under a deleted parent and a reminder on one of its tasks falls due
- **THEN** the reminder is not delivered

#### Scenario: Restored after the firing time
- **WHEN** the project is restored after a reminder's firing time passed while it was in the Trash
- **THEN** the reminder is delivered once on the next check and not again

#### Scenario: Deleted task
- **WHEN** a reminder falls due on a deleted task
- **THEN** it is not delivered until the task is restored

#### Scenario: Offline device
- **WHEN** a device without network holds a fired reminder on a task whose project it trashed locally
- **THEN** the in-app notification is not shown, and it appears again after the user restores the project

#### Scenario: Unfinished task in an archived project
- **WHEN** a reminder falls due on an open task whose project, or a project above it, is archived
- **THEN** no push is sent, no notification channel is sent a message, no in-app notification appears, a native shell is not handed the reminder, and the reminder is not marked delivered or dismissed

#### Scenario: Unarchived after the firing time
- **WHEN** the project is unarchived after a reminder's firing time passed while it was archived
- **THEN** the reminder is delivered once on the next check and not again, and a reminder whose time is still ahead fires on time

#### Scenario: Subtask under a task in the Trash
- **WHEN** a reminder falls due on an open subtask whose parent was moved to the Trash on its own
- **THEN** it is not delivered and not marked delivered, and it is delivered once after the parent is restored

#### Scenario: Subtask under a completed parent
- **WHEN** a reminder that counts from its parent's due date falls due while the parent is completed
- **THEN** it is not delivered until the parent is reopened (`subtasks` kept subtasks)

### Requirement: Test notifications confirm arrival
A test push SHALL be shown as a system notification even while the app is in front, SHALL not replace an earlier test notification, SHALL carry no task content, and SHALL be reported back to any open window of the app on that device. Settings SHALL say "received" only after that report and, if none arrives within a short wait, SHALL say the push was accepted but not seen on this device, with likely causes.

#### Scenario: Received while the settings page is open
- **WHEN** a test push arrives on the device whose Settings started it
- **THEN** a system notification is shown even though the app is focused, and Settings reports that the notification was received on this device

#### Scenario: Accepted but not seen
- **WHEN** the push service accepted the test but no receipt reaches the page within the wait
- **THEN** Settings says the push was accepted but not seen, and suggests checking the operating system's notification settings for the browser or app, focus and do-not-disturb modes, and the installed app on iOS

#### Scenario: Repeated tests
- **WHEN** the user runs the test twice in a row
- **THEN** both runs show a notification; the second does not silently replace the first

#### Scenario: Test after the device reconnects
- **WHEN** the push service delivers a test to a device that was offline when it was sent
- **THEN** the notification is shown on arrival and no reminder, op or delivery mark is created by it, so nothing has to converge across devices

### Requirement: Push delivery checklist
Settings → Notifications SHALL show, per device, whether each condition for push holds: the browser supports push, permission is granted, the offline service worker is active, this device has a subscription on the server, the server's last send to it succeeded, and the last test was received. Every failing condition SHALL name an action that fixes it or explain why it cannot be fixed on this device.

#### Scenario: No service worker
- **WHEN** the app runs without an active offline service worker, as in a development build
- **THEN** the checklist marks the service worker step as failing, explains that push needs the installed or production app and that in-app reminders still work, and does not offer an enable action that would fail

#### Scenario: Permission blocked
- **WHEN** the browser permission for the site is denied
- **THEN** the permission step fails with instructions to allow notifications in the browser's site settings, and later steps are shown as not checked

#### Scenario: Push service failing
- **WHEN** the server's recent sends to this device's subscription failed
- **THEN** the server step fails with the last error and the failure count, and offers to re-enable notifications

#### Scenario: Offline device
- **WHEN** the device is offline while the checklist is shown
- **THEN** local steps are still checked, the server steps say they cannot be checked offline, and the test action is unavailable with an explanation

### Requirement: Push test route
`POST /api/v1/push/test` with `{deviceId}` SHALL send one test push to the caller's subscription for that device and answer 200 with an outcome: `sent`, `no_subscription`, `gone` (subscription removed) or `failed` with the push service status. It SHALL require a session or a full-access token, SHALL be limited per account, and SHALL record the send in the subscription's delivery status like a reminder push.

#### Scenario: Test delivered to the push service
- **WHEN** an authenticated user posts their device id and that device has a subscription the push service accepts
- **THEN** the response is 200 with outcome `sent` and a test id, and the subscription's last delivery time is updated

#### Scenario: Device without a subscription
- **WHEN** the posted device id has no subscription for the caller
- **THEN** the response is 200 with outcome `no_subscription` and no push is sent

#### Scenario: Subscription gone
- **WHEN** the push service answers that the subscription no longer exists
- **THEN** the response is 200 with outcome `gone`, the server removes the subscription, and the device is offered to re-enable notifications

#### Scenario: Push service rejects the message
- **WHEN** the push service answers with any other error or cannot be reached
- **THEN** the response is 200 with outcome `failed` and the status or error, and the failure is counted on the subscription

#### Scenario: Unauthenticated request
- **WHEN** the request carries no valid session or token
- **THEN** the response is 401 with the error envelope and code `unauthorized`

#### Scenario: Read-only or agent token
- **WHEN** the request is authenticated with a read or agent API token
- **THEN** the response is 403 with code `insufficient_scope` and no push is sent

#### Scenario: Missing device id
- **WHEN** the body has no device id
- **THEN** the response is 400 with code `bad_request` and no push is sent

#### Scenario: Too many tests
- **WHEN** an account sends more test pushes than the limit allows within the window
- **THEN** the response is 429 with code `rate_limited` and no push is sent

#### Scenario: Push turned off or demo instance
- **WHEN** the operator has turned push off, or the instance runs in demo mode
- **THEN** the route answers 404 `not_found` when push is off and 403 `demo_restricted` in demo mode, and no outbound request is made

### Requirement: Reminder times in the user's format
The reminder field SHALL show and accept reminder dates and times in the user's date and time formats (OpenSpec `date-time-preferences`), and SHALL use the same date and time controls as the due field. Reminder toasts SHALL use the same formats. When a device builds a push notification's text from its local copy of the task, it SHALL format the due date and time with the user's preferences as stored on that device, and SHALL fall back to the browser locale when it has none.

#### Scenario: Reminder in day-month and 24-hour format
- **WHEN** the date format is `day-month`, the time format is `24h`, and the user adds an absolute reminder for 3 November at 9:00
- **THEN** the reminder list shows a date like `Tue 3 Nov, 09:00` and the stored firing time is the matching instant

#### Scenario: Push text uses the preference
- **WHEN** the time format is `12h`, the date format is `month-day`, and a push arrives for a task due 2026-11-03 at 15:00 that the device has stored locally
- **THEN** the system notification reads `Due Nov 3, 3:00 PM` instead of `Due 2026-11-03 15:00`

#### Scenario: Offline preference change applies to the next notification
- **WHEN** the user switches the time format to `24h` while offline and a reminder fires in the app
- **THEN** the reminder toast shows the time on a 24-hour clock

### Requirement: Deadline reminders
A reminder of kind `deadline` SHALL fire at 09:00, in the local time zone of the device that computes it, on the task's deadline plus its offset in minutes (negative means before). A task without a deadline of its own SHALL count from the deadline of the nearest task above it that has one, as relative reminders do with the due date. It SHALL have no firing time while the task has no deadline and SHALL NOT move when the due date changes. The device or server that changes the deadline SHALL recompute the firing time of every live deadline reminder of that task, and of the subtasks below it that count from it, in the same batch, so all converge from one edit.

#### Scenario: Add a deadline reminder
- **WHEN** a task has the deadline 2026-11-06 and the user adds a reminder "1 day before the deadline"
- **THEN** a reminder of kind `deadline` with offset −1440 minutes is created and fires on 2026-11-05 at 09:00 local time

#### Scenario: Deadline moved offline
- **WHEN** the device is offline and the user moves that task's deadline to 2026-11-13
- **THEN** the reminder's firing time becomes 2026-11-12 at 09:00 at once, and the deadline and the firing time reach other devices in one batch

#### Scenario: Due date change leaves it alone
- **WHEN** the due date of a task with a deadline reminder is rescheduled
- **THEN** the deadline reminder's firing time is unchanged and only the task's relative reminders move

#### Scenario: Deadline cleared
- **WHEN** the deadline of a task with a deadline reminder is cleared
- **THEN** the reminder is kept, has no firing time and does not fire until the task gets a deadline again

#### Scenario: Older client leaves it alone
- **WHEN** a device running a client that predates this kind receives a deadline reminder and reschedules the task's due date
- **THEN** it stores and forwards the reminder untouched and recomputes only the relative reminders it knows, so the deadline reminder keeps its firing time

#### Scenario: Subtask counts from the parent's deadline
- **WHEN** a task has the deadline 2027-06-30 and its subtask without a deadline gets a reminder "1 day before the deadline"
- **THEN** the reminder fires on 2027-06-29 at 09:00, and on 2027-07-30 once the parent's deadline moves to 2027-07-31

### Requirement: Reminders created with their task
A reminder MAY be written in the same operation set as the task it belongs to, for example from a quick-add line or `ot add`. A relative reminder in that set SHALL carry the firing time computed from the task's due date in the same set (09:00 for a date-only due), and an absolute reminder SHALL carry the moment chosen. The set SHALL be applied locally as one transaction, queued as one upload, and SHALL converge like any reminder written later.

#### Scenario: Offline task with a reminder
- **WHEN** the device is offline and a task due tomorrow at 15:00 is captured with a "30 minutes before" reminder
- **THEN** the task and the reminder appear together, the reminder's firing time is tomorrow 14:30 local, and both upload in the next successful sync

#### Scenario: Reminder on a task that does not exist yet on another device
- **WHEN** device B receives the reminder op before it has applied the task op from the same set
- **THEN** after both are applied the reminder is shown on the task with its firing time, and nothing fires in between because the task is unknown

#### Scenario: Created through the REST API
- **WHEN** a client creates a task with `POST /api/v1/tasks` and then its reminder with `POST /api/v1/reminders` naming the new task id
- **THEN** the reminder is accepted with the firing time computed by the server for a relative reminder, exactly as for a reminder added later

### Requirement: Reminders of completed tasks are dismissed by the server
When the server's scheduler finds a due reminder whose task is completed, it SHALL record the reminder as dismissed for that firing time with an operation authored by the server, and SHALL not examine it again until its firing time changes. Reminders on deleted tasks SHALL follow the Trash rule instead (nothing recorded). The scheduler SHALL read its candidates in bounded pages, so many stale reminders never hold back a due one.

#### Scenario: Many reminders on completed tasks
- **WHEN** a user has a thousand overdue reminders on completed tasks and one due reminder on an open task
- **THEN** the due reminder is pushed on the next check, the others are recorded as dismissed, and later checks no longer examine them

#### Scenario: New firing time after completion
- **WHEN** a dismissed reminder's task is reopened and the reminder gets a new firing time
- **THEN** it is pushed again at the new time

### Requirement: Bounded push delivery
The scheduler SHALL send reminders for several accounts at a time (eight), so one account's slow or unreachable push endpoints never hold back other accounts' reminders, and one account's sends in one pass SHALL take at most 20 seconds, the rest being sent on the next pass while the reminder is less than an hour overdue. Delivery is still recorded as a server op (`delivered_at`) that converges on every device like any other; a device that was offline shows the reminder from its own copy.

#### Scenario: Slow endpoints of one account
- **WHEN** one account's push endpoints hang and another account has a reminder due in the same pass
- **THEN** the other account's reminder is pushed without waiting for the hanging endpoints

#### Scenario: Budget spent
- **WHEN** an account's sends in one pass take longer than its budget
- **THEN** its remaining sends wait for the next pass and the reminder is not yet recorded as delivered

### Requirement: Bounded push subscriptions
An account SHALL hold at most 20 push subscriptions; registering a device beyond that SHALL replace the subscription registered least recently. A subscription whose last 20 sends failed and that delivered nothing for a day SHALL no longer be sent to until the device registers it again. Subscriptions are server state, not ops; nothing changes for offline devices.

#### Scenario: Too many devices
- **WHEN** an account with 20 subscriptions registers another device
- **THEN** the new subscription is stored and the least recently registered one is removed

#### Scenario: Dead subscription
- **WHEN** a subscription's last 20 sends failed and it has delivered nothing for a day
- **THEN** reminders are no longer sent to it, and registering it again from the device sends to it once more

### Requirement: Reminders written by calendar clients
A reminder MAY be created, changed or deleted by a CalDAV client through the alarm mapping of the `caldav-sync` capability. Such writes SHALL be ordinary reminder operations with the device id `caldav:<app-password-id>`, applied in the same batch as the task fields of the same PUT, and SHALL obey every rule of this capability afterwards: a relative reminder carries the firing time computed from the due date in that batch, a deadline reminder the one computed from the deadline, the device that later moves the due date or the deadline recomputes it, the server dismisses it when the task is completed, and the Trash rule applies. A calendar client SHALL never set or clear a reminder's delivered or dismissed times. Devices SHALL show such a reminder like any other, attributed to the calendar app in the task's history. Offline devices receive the reminder on their next sync and concurrent edits converge by per-field last-writer-wins, the deletion time being a tombstone.

#### Scenario: Reminder from a calendar app shown in the panel
- **WHEN** a calendar client adds an alarm "15 minutes before" to a task due tomorrow at 10:00
- **THEN** the task's detail panel on every device shows a reminder at 09:45 after sync, the history names the calendar app as its author, and push delivers it at 09:45

#### Scenario: Due date moved on a device afterwards
- **WHEN** a device later reschedules that task to Friday at 15:00
- **THEN** the reminder fires on Friday at 14:45 on every device and the calendar client's next fetch serves the same `-PT15M` trigger

#### Scenario: Completed task dismisses the calendar reminder
- **WHEN** the task is completed on a device before the reminder fires
- **THEN** the server records the reminder as dismissed like any other reminder, and nothing is written back to the calendar client

#### Scenario: Reminder limit respected
- **WHEN** a calendar client sends an alarm whose trigger is further from the due time than the reminder offset limit allows
- **THEN** no reminder is created and the alarm is kept as the client's own data

### Requirement: Default reminder preferences
The account SHALL have two synced default reminder preferences, "Tasks with a time" and "Tasks with no time", on the Reminders page of Settings → Notifications (its first page, apart from push notifications, since a default reminder reaches the person by every channel), each either none (the default) or an offset in minutes relative to the due time within the reminder offset limit. "Tasks with a time" SHALL offer None, At the due time, 10 minutes before, 30 minutes before, 1 hour before, 1 day before and Custom; "Tasks with no time" SHALL offer None, On the day at 09:00, 1 day before, 2 days before, 3 days before, 1 week before and Custom, all counted from 09:00 local on the due date. A stored value that is empty, malformed or outside the limit SHALL read as none and SHALL be kept. The preferences SHALL be written as operations, work offline, reach the user's other devices and converge by last-writer-wins; they are settings, not content, and are never encrypted. Changing a preference SHALL NOT change reminders that already exist.

#### Scenario: Set a default on the laptop
- **WHEN** the user sets "Tasks with a time" to "30 minutes before" on the laptop and the phone syncs
- **THEN** the phone's Settings shows "30 minutes before" and the phone applies it to the next task it schedules

#### Scenario: Default is none
- **WHEN** an account that never opened the card schedules a task at 15:00
- **THEN** no reminder is added

#### Scenario: Changing the preference leaves reminders alone
- **WHEN** a task already has a default reminder "30 minutes before" and the user changes the default to "1 hour before"
- **THEN** the task's reminder still fires 30 minutes before

#### Scenario: Where the defaults live
- **WHEN** the user opens Settings → Notifications
- **THEN** the first page is Reminders with Default reminders, and Push notifications no longer shows them

### Requirement: Default reminder when a task gets a due date
When a write by a person gives a task that had no due date a due date, including creating a task with a due date, or changes a due between a date only and a date with a time while the person has no default for the old kind and the task has no default reminder (so the task gets its first due of a kind with a default, for example the date and then the time set in two steps), and that person's default for that kind of due is set, the writing device or server SHALL add one relative reminder with the default offset to the same batch, with its firing time computed from the new due like any relative reminder, unless the task is completed, deleted or a habit, the task already has a live relative reminder, the same write adds one (for example a quick-add reminder phrase), or the task's default reminder already exists, live or deleted by the person. The default reminder's id SHALL be derived from the person's id and the task's id, so it is created at most once per person and task. Moving a due date from one day to another SHALL NOT add a reminder. Undo, redo, restoring a version or restoring from the Trash SHALL NOT add one; Undo of the write that added it SHALL remove it, and a later due date MAY add it again. The reminder SHALL be an ordinary reminder of the writing person: shown and removable in the task's Reminders, delivered in the app, by push and by the native shells, served to calendar clients as an alarm, applied locally first so it works offline, uploaded with the due change in one batch, and converging like any reminder. Two devices that give the same task a due date offline SHALL end with one default reminder.

#### Scenario: Schedule an undated task
- **WHEN** "Tasks with a time" is "30 minutes before" and the user sets an undated task to tomorrow at 15:00
- **THEN** the task gets a reminder "30 minutes before" that fires tomorrow at 14:30, shown in its Reminders and pushed at 14:30

#### Scenario: Date-only task
- **WHEN** "Tasks with no time" is "1 day before" and the user captures "Pay rent friday" in quick add
- **THEN** the task is due Friday and has a reminder that fires on Thursday at 09:00

#### Scenario: Quick-add reminder wins
- **WHEN** a default is set and the user captures "Call Anna tomorrow 10am remind me 5 min before"
- **THEN** the task has only the 5-minutes-before reminder

#### Scenario: Rescheduling adds nothing
- **WHEN** a task due Monday with its default reminder is moved to Wednesday
- **THEN** the same reminder now fires relative to Wednesday and no second reminder is added

#### Scenario: Deleted default stays deleted
- **WHEN** the user deletes a task's default reminder, clears the due date and later sets a new one
- **THEN** no reminder is added

#### Scenario: Offline on two devices
- **WHEN** the phone and the laptop each schedule the same undated task offline and both sync
- **THEN** the task has exactly one default reminder on every device, with the firing time of the due date that won

#### Scenario: Shared project
- **WHEN** a member with a default set schedules an undated task of a shared project
- **THEN** that member gets a default reminder on it, and the other members get none from that write

#### Scenario: Undo removes it
- **WHEN** the user sets a date on an undated task, which adds a default reminder, and chooses Undo
- **THEN** the task has no due date and the default reminder is removed in the same step, and setting a date again adds it again

#### Scenario: Habits get none
- **WHEN** a default is set and the user schedules a habit
- **THEN** no reminder is added

#### Scenario: The date, then the time
- **WHEN** only "Tasks with a time" is "30 minutes before" and the user sets a day on an undated task in the editor and then a time of 15:00
- **THEN** the task gets one reminder "30 minutes before" that fires at 14:30

### Requirement: Default reminder follows the kind of due
When a write changes a task's due between a date only and a date with a time, and the task's default reminder is live, relative, and still has the offset of the person's default for the old kind, its offset SHALL become the person's default for the new kind and its firing time SHALL be recomputed in the same batch; if the new kind has no default, or the person changed the reminder, it SHALL be left as it is. Clearing the due date SHALL keep the reminder without a firing time, as for any relative reminder. The change converges like any reminder edit.

#### Scenario: A time is added
- **WHEN** "Tasks with no time" is "1 day before", "Tasks with a time" is "30 minutes before", and a task due Friday with its untouched default reminder gets the time 15:00
- **THEN** the reminder becomes "30 minutes before" and fires on Friday at 14:30

#### Scenario: Edited reminder is left alone
- **WHEN** the user changed that default reminder to "2 hours before" and then removes the task's time
- **THEN** the reminder keeps its offset of 2 hours before

### Requirement: Default reminders through the API, the CLI and agents
`POST /api/v1/tasks` and `PATCH /api/v1/tasks/{id}` SHALL accept the optional query parameter `default_reminder` (`true` or `false`, default `false`); with `true` the server SHALL apply the person's defaults to that write with the same rule as the app, adding the reminder in the same batch with a firing time computed in the person's time zone. The routes keep their policies: they need a signed-in session or a token, and `read` tokens are refused. `ot add` and `ot edit` SHALL send `default_reminder=true` unless `--no-default-reminder` or `--remind` is given, and the browser extension SHALL send it. The MCP and agent write tools that create or schedule tasks SHALL apply the rule for the calling person, and so SHALL these routes when called with an `agent` token, since such writes run through the agent write tools. The importer SHALL apply it to tasks it creates from another app's file (data-import "Default reminders on imported tasks"). CalDAV writes, calendar sync, issue import, the Markdown vault, automation rules and email capture SHALL NOT apply it. The same rule SHALL be implemented in the server and the web app and pinned by shared test vectors.

#### Scenario: CLI add with a due date
- **WHEN** "Tasks with a time" is "10 minutes before" and the user runs `ot add "Dentist" --due tomorrow --time 09:00`
- **THEN** the task has one reminder that fires tomorrow at 08:50

#### Scenario: Script without the flag
- **WHEN** an integration creates a dated task with `POST /api/v1/tasks` and no query parameter
- **THEN** no default reminder is added

#### Scenario: Agent schedules a task
- **WHEN** an AI agent with an `agent` token uses `schedule_tasks` to give an undated task a time
- **THEN** the task gets the person's default reminder in the same change, attributed to the agent in the task's history

#### Scenario: Unauthenticated request
- **WHEN** a request without a session or token calls `POST /api/v1/tasks?default_reminder=true`
- **THEN** it is refused with 401 and nothing is written

#### Scenario: Invalid flag
- **WHEN** a client calls `PATCH /api/v1/tasks/{id}?default_reminder=maybe`
- **THEN** the request is refused with 400 and the error envelope, and nothing is written

#### Scenario: Calendar client creates a dated task
- **WHEN** a CalDAV client PUTs a new task with a due date and no alarm while a default is set
- **THEN** the task is created without a reminder

#### Scenario: Imported dated task
- **WHEN** "Tasks with a date" is "On the day" and a dated task is imported from a Todoist export
- **THEN** the task gets the default reminder

### Requirement: Reminders of a single occurrence
When an occurrence of a recurring task is written as an open record (moved, edited or detached alone, OpenSpec `recurring-tasks`), the same batch SHALL copy each relative reminder of the series onto the record, with an id derived from the record id and the series reminder's id, and a firing time computed from the record's own due. Absolute and deadline reminders SHALL NOT be copied. The series' reminders SHALL keep following the series. Because the ids are derived, devices that materialise the same occurrence offline SHALL converge on one copy of each reminder.

#### Scenario: Moved session keeps its reminder
- **WHEN** "Study" at 18:00 has a "15 minutes before" reminder and the user moves Wednesday's occurrence to 19:00
- **THEN** Wednesday's occurrence reminds at 18:45, and the series still reminds 15 minutes before its own due

#### Scenario: Two devices offline
- **WHEN** two devices move the same occurrence offline and sync
- **THEN** the occurrence has one copy of each relative reminder, firing from the due written with the greater timestamp

#### Scenario: Absolute reminder stays on the series
- **WHEN** the series has an absolute reminder on 20 October at 09:00 and Wednesday's occurrence is moved
- **THEN** the occurrence gets no copy of it

### Requirement: Done from a reminder notification
A system notification of a reminder SHALL offer **Done** first, then **Snooze 10 min** and **Dismiss**, in the Android app and in web push; where the browser shows fewer buttons, the first ones SHALL stay. **Done** SHALL complete the reminder's task through the app's own completion, except as below: a repeating task SHALL record the occurrence and move to its next one rather than end, and completing SHALL disarm the task's reminders. The service worker SHALL never write the completion itself: with a window of the app open it SHALL hand the action to exactly one window, and with none it SHALL open the app at the address the Android app uses for Done, which completes the task. The Android app SHALL apply it in the background without opening. The completion SHALL be ordinary operations, queued while offline and uploaded on the next sync, encrypted at upload on an encrypted account, and converging like any completion. **Done** SHALL apply once the first sync of the app it opened has ended, at most 30 seconds later and 10 seconds when sync never starts; offline, or when sync cannot run, at once. On a repeating task whose relative or deadline reminder fires more than an hour from now, both as computed on the device and as stored, **Done** SHALL write nothing: that occurrence was completed elsewhere. The button SHALL read the same in every shipped language as the Android app's Done.

#### Scenario: Done on a repeating task
- **WHEN** a daily task's reminder fires and the user taps **Done** on the notification
- **THEN** today's occurrence is recorded as completed, the task moves to tomorrow with its rule, and every device shows that after sync

#### Scenario: Done in the browser with the app open
- **WHEN** a push notification's **Done** is tapped while a tab of the app is open in the background
- **THEN** that tab completes the task, nothing new opens, and the worker writes nothing itself

#### Scenario: Done in the browser with the app closed
- **WHEN** a push notification's **Done** is tapped and no window of the app is open
- **THEN** the app opens, completes the task and removes the action from its address

#### Scenario: Done while offline
- **WHEN** the user taps **Done** on the Android notification with no network
- **THEN** the task is completed on the phone and the change is uploaded on reconnect

#### Scenario: Done on an encrypted account
- **WHEN** an encrypted account's repeating task is completed from a notification
- **THEN** the occurrence record's title leaves the device as ciphertext and the series advances

#### Scenario: Two buttons only
- **WHEN** the browser shows at most two notification buttons
- **THEN** the notification shows **Done** and **Snooze 10 min**

#### Scenario: Done on a notification for an occurrence already completed elsewhere writes nothing
- **WHEN** today's occurrence of a daily task was completed on another device and the user taps **Done** on today's notification on the phone
- **THEN** the phone writes nothing after it syncs, and the task stays on tomorrow

#### Scenario: Done from a notification waits for the first sync, up to 30 s; offline it applies at once
- **WHEN** the user taps **Done** on a notification and the app it opens is behind the server
- **THEN** Done applies once the first sync has ended, at most 30 seconds later (10 when sync never starts), to the occurrence the server is on; with no network it applies at once

### Requirement: Compact in-app reminder on touch
On a device whose pointer is coarse, and in a window narrower than 640 px, the in-app notification of "In-app delivery" SHALL be one compact card: the task's name on one line, which opens the task; the reminder's time on one line; and one row with two actions, "Snooze" and "Dismiss", each at least 44 px high and wide on touch. "Snooze" SHALL open the snooze choices of "Snooze and dismiss" (10 minutes, 1 hour, tomorrow at 09:00, Until…) as a menu, a bottom sheet below 640 px, reachable by tap and by keyboard (Enter opens it, the arrow keys move, Enter chooses); Escape in the menu SHALL close the menu only, and Escape on the card SHALL dismiss the reminder. When several reminders are due, the card SHALL show the one that fired first and the number of the others, and the next SHALL take its place when the first is answered. The card SHALL be announced as before (an alert named "Reminder" and the task's name) and SHALL sit in the toast stack of `app-shell` "Notices are toasts", clear of the tab bar and the floating add button like every toast. After an answer, focus that was in the card SHALL move to the next card, or, when none is left, back to the element that had it before the reminder took it. With a fine pointer on a window of 640 px or more the card SHALL keep its snooze buttons (the three presets and Until…) and Dismiss, one card per due reminder up to four. This is presentation only: the answers are the reminder operations of "Snooze and dismiss", written locally, queued offline and converging by last-writer-wins.

#### Scenario: A due reminder on a phone
- **WHEN** a reminder for "Renew passport" is due and the app is open on a 360 px touch screen
- **THEN** one card shows "Renew passport", the reminder's time, and "Snooze" and "Dismiss" on one row, each 44 px high

#### Scenario: Snooze from the sheet
- **WHEN** the user taps Snooze on the card on a phone and then "1 hour"
- **THEN** the sheet closes, the reminder's firing time is one hour from now as one reminder operation, and the card leaves

#### Scenario: Snooze by keyboard on a tablet
- **WHEN** focus is on the card's Snooze button at 768 px and the user presses Enter, Arrow Down, Enter
- **THEN** the menu opens with focus on "Snooze 10 min", and the reminder is snoozed by one hour

#### Scenario: Escape in the menu
- **WHEN** the snooze menu is open and the user presses Escape
- **THEN** the menu closes, focus is on Snooze, and the reminder is neither snoozed nor dismissed

#### Scenario: Several due reminders
- **WHEN** four reminders are due on a phone
- **THEN** one card shows the one that fired first with "+3 more reminders", and after it is dismissed the next one shows with "+2 more reminders" and focus on its Snooze button

#### Scenario: Offline
- **WHEN** the device is offline and the user snoozes a reminder from the compact card
- **THEN** the reminder fires again on this device at the new time, and the change uploads on reconnect

#### Scenario: A mouse on a wide window
- **WHEN** two reminders are due at 1280 px with a mouse
- **THEN** two cards show, each with "Snooze 10 min", "1 hour", "Tomorrow 09:00" and "Dismiss"

### Requirement: Push delivery setting in the Android app
In the Android app, when the shell lists the `push` capability (OpenSpec `native-shells`) and the server offers push, Settings → Notifications SHALL offer delivery through UnifiedPush, next to the device's notification switch and off until the user turns it on. Turning it on SHALL let the user choose the UnifiedPush app and SHALL subscribe the device on the server with task titles included or not as the device's "include task titles" option says; turning it off SHALL remove the subscription and the registration. The row SHALL say plainly when no UnifiedPush app is installed and SHALL then offer no switch. With notifications through the app turned off on the device, push delivery SHALL be off too. The setting is per device, stored on the device, and never synced; a failed subscription SHALL leave it off with the reason, and reminders scheduled on the phone SHALL be unaffected either way.

#### Scenario: Turn it on
- **WHEN** the user turns on delivery through UnifiedPush and chooses a UnifiedPush app
- **THEN** the device is subscribed on the server, the setting reads On after a reload, and the next due reminder arrives with the app closed

#### Scenario: No UnifiedPush app
- **WHEN** the Android app can use UnifiedPush but none is installed
- **THEN** the row says a UnifiedPush app is needed and offers no switch that would fail

#### Scenario: The server does not offer push
- **WHEN** push is turned off on the server
- **THEN** the row is not shown, and reminders scheduled on the phone work as before

#### Scenario: Offline
- **WHEN** the user turns it on without a connection to the server
- **THEN** the setting stays off and says the server could not be reached, and nothing is registered

#### Scenario: Titles
- **WHEN** "include task titles" is off on the device
- **THEN** the device is subscribed without content and a pushed reminder shows the generic text

#### Scenario: iPhone and browsers
- **WHEN** the app runs on an iPhone, or in a browser
- **THEN** the row is not shown: the iPhone app has no push, and a browser keeps its own push switch

### Requirement: Assignment and status pushes
A device with push enabled MAY opt in, per device, to two further pushes, both off until the user turns them on: **Assigned to me**, when someone else assigns a task to the user, and **Completed or reopened**, when someone else completes or reopens a task assigned to the user. A skipped occurrence, a task created already completed and a rotating task's turn passing are none of these. The server SHALL send such a push after the change has committed, only to the user's subscriptions that opted in to that event, never for a change the user made, and not while the user's away period pauses reminders. The payload SHALL carry the task id, the name of who made the change and, for a status push, whether the task was completed or reopened; it SHALL carry the task title only when the device opted in to "include task titles", and never an encrypted title or the description. The notification SHALL name who made the change, show the task's title when the payload or the device's local store has it, be in the language stored on the device, and open the task when clicked. While the app is in front on the device, no system notification SHALL be shown for these pushes. They are best effort: one that cannot be sent is not retried. A task's status pushes to one person SHALL pause for 5 minutes after one was sent. The name in a payload SHALL never be an email address; a device shows "Someone" when there is no name. The choices are stored with the device's push subscription (`POST /api/v1/push/subscriptions` takes `notify: {assigned, status}`; a request without it keeps them), outside the op log and the export, and are removed with it.

#### Scenario: Assigned while the app is closed
- **WHEN** Ben assigns "Book the venue" to Ana and Ana's laptop has push enabled with "Assigned to me" on
- **THEN** the laptop shows "Ben assigned you a task" with "Book the venue", and clicking it opens that task

#### Scenario: Not opted in
- **WHEN** Ana's phone has push enabled but "Assigned to me" off and Ben assigns her a task
- **THEN** no push is sent to the phone, and the bell still shows the assignment

#### Scenario: Completed by a teammate
- **WHEN** Ben completes a task assigned to Ana and her device opted in to "Completed or reopened"
- **THEN** the device shows "Ben completed a task", and reopening it later shows "Ben reopened a task"

#### Scenario: Own change
- **WHEN** Ana completes a task assigned to herself
- **THEN** no status push is sent to any of her devices

#### Scenario: Titles not opted in
- **WHEN** the device opted in to "Assigned to me" without "include task titles"
- **THEN** the payload carries no title, and the notification shows the title read from the device's local store when it has the task

#### Scenario: Encrypted account
- **WHEN** the task's title is end-to-end encrypted and the device opted in to titles
- **THEN** the payload carries no title

#### Scenario: A skipped occurrence
- **WHEN** Ben skips an occurrence of a repeating task assigned to Ana
- **THEN** no status push is sent

#### Scenario: Re-registering without the choices
- **WHEN** Ana's device opted in to "Assigned to me" and an older version of the app re-registers its subscription without `notify`
- **THEN** the device still receives assignment pushes

#### Scenario: Toggled again and again
- **WHEN** Ben completes and reopens a task assigned to Ana five times within a minute
- **THEN** Ana's device gets one status push for that task

#### Scenario: No name on the account
- **WHEN** Ben's account has no name, only an email address, and he assigns Ana a task
- **THEN** the payload carries no address and the notification reads "Someone assigned you a task"

#### Scenario: Away
- **WHEN** Ana's away period pauses reminders today and Ben assigns her a task
- **THEN** no assignment push is sent to her devices

#### Scenario: Choices need push on this device
- **WHEN** push is off on this device
- **THEN** Settings does not offer "Assigned to me" or "Completed or reopened"

#### Scenario: Subscribing with the choices
- **WHEN** an authenticated device posts its subscription with `notify: {"assigned": true}`
- **THEN** the response carries `notify: {"assigned": true, "status": false}` and the device receives assignment pushes

#### Scenario: Unauthenticated subscription
- **WHEN** the subscription request carries no valid session or token
- **THEN** the response is 401 with code `unauthenticated` and nothing is stored

#### Scenario: Invalid choices
- **WHEN** the posted `notify` is not an object of booleans
- **THEN** the response is 400 with code `bad_request` and the stored subscription is unchanged

### Requirement: Urgent reminders
A time reminder (relative, absolute or deadline) MAY be marked urgent. The flag SHALL be a field of the reminder, `false` unless set, written as a field-level operation applied locally first, so it can be set offline and converges by per-field last-writer-wins like every reminder field. The reminder's menu in the task panel SHALL offer **Urgent** as a checkable item, and an urgent reminder SHALL show an alarm clock instead of a bell. Marking a reminder urgent or not SHALL NOT move its firing time or clear its delivered or dismissed state. In the browser, also when it arrives by push, an urgent reminder SHALL fire as an ordinary reminder; the iPhone and Android apps ring it as an alarm where they can (`native-shells` "Urgent reminders ring as alarms on iPhone" and "Urgent reminders ring as alarms on Android"). Location reminders SHALL NOT offer the flag.

#### Scenario: Mark a reminder urgent offline
- **WHEN** the device is offline and the user picks **Urgent** in a reminder's menu
- **THEN** the reminder shows an alarm clock at once, keeps its firing time, and the flag is uploaded on the next successful sync

#### Scenario: Two devices disagree
- **WHEN** device A marks a reminder urgent while device B, both offline, snoozes the same reminder, and both sync
- **THEN** every device shows the reminder urgent with B's new firing time

#### Scenario: Elsewhere it is an ordinary reminder
- **WHEN** an urgent reminder fires in the browser
- **THEN** it shows the same notification as any other reminder

#### Scenario: Invalid value
- **WHEN** a client submits a reminder whose `urgent` is not a boolean
- **THEN** the write is rejected as an invalid operation and nothing changes

### Requirement: Done on the in-app reminder card
The reminder card shown inside the app SHALL offer **Done** before its snooze choices and Dismiss, in the wide and the compact card. Done SHALL complete the reminder's task through the same completion as Done on a system notification (a repeating task records the occurrence and moves to its next one), written offline first, and SHALL close the card. A newly arrived card SHALL keep putting the keyboard focus on its first snooze control, never on Done.

#### Scenario: Done from the card
- **WHEN** the reminder of "Renew passport" shows in the corner and the user chooses Done
- **THEN** the task is completed on every device after sync and the card closes

#### Scenario: Focus stays harmless
- **WHEN** a reminder card arrives while nothing else holds the focus
- **THEN** the focus is on Snooze, not on Done

### Requirement: Reminders on missed occurrence days
A relative reminder of an open repeating task with a calendar rule (a habit included) SHALL fire again on each later occurrence day the series passes while open, at that day's due time plus its offset, until the task is completed or skipped. The firing time SHALL be derived on each device and on the server from the rule, the due and the offset, and SHALL never be written. A delivery or a dismissal at or after it SHALL answer it, so it fires once per occurrence day. Absolute and deadline reminders, rules repeating after completion and occurrence records SHALL NOT repeat. Away periods, archived or trashed projects and graduated habits SHALL hold it as they hold any reminder.

#### Scenario: Habit left unchecked
- **WHEN** a daily habit with a reminder at 09:00 is not checked in on Monday
- **THEN** its reminder fires again on Tuesday at 09:00, and on each later day until it is checked in or skipped

#### Scenario: Weekly task
- **WHEN** a weekly task due on Monday with a reminder at its due time is still open on Wednesday
- **THEN** no reminder fires on Wednesday, and one fires the next Monday

#### Scenario: Dismissed today
- **WHEN** the person dismisses Tuesday's repeat of an open daily task
- **THEN** it does not fire again on Tuesday, and fires on Wednesday

#### Scenario: Completed
- **WHEN** the task is completed on Tuesday evening
- **THEN** no repeat fires on Wednesday; the next occurrence's reminder follows the new due date as before

### Requirement: Completed tasks withdraw their reminder notifications
When a task is completed, on any device and by any member who can complete it, the server SHALL push a withdrawal carrying only the task id (and, for a completed occurrence of a repeating task, its series id) to the subscriptions that take reminders of every user who has a reminder on that task that is not deleted, not a location reminder, and was pushed in the last seven days; for a completed occurrence, of every user with such a reminder on its series, delivered or not. The web app's service worker SHALL close the reminder notifications it shows for that task or series and SHALL show nothing. Other notifications about the task SHALL stay. A subscription of a push service whose browser revokes subscriptions after pushes that show nothing (Safari's) SHALL NOT be sent a withdrawal. A skipped occurrence, a task created already completed, a reopening and a deletion SHALL send none. A reminder that was pushed and is then dismissed, or snoozed (its delivery cleared as a snooze re-arms it), on any device or through the API, SHALL send the same withdrawal, carrying only its task id, to its owner's subscriptions that take reminders, with the same exceptions for location reminders and Safari's push service (GitHub issue #3427); the change converges like any reminder op, and a device offline when the withdrawal is pushed gets it from its push service when it is back.

#### Scenario: Completed on the phone
- **WHEN** a reminder for "Call the dentist" was pushed to a user's phone and laptop, and the user completes the task on the phone
- **THEN** the laptop's browser closes the reminder's notification without showing another one

#### Scenario: Completed by another member
- **WHEN** Ana's reminder on a shared task was pushed to her devices and Ben completes the task
- **THEN** Ana's reminder notification closes on her web devices

#### Scenario: Reminder not yet pushed
- **WHEN** a task whose reminder fires tomorrow is completed today
- **THEN** no withdrawal is pushed

#### Scenario: Repeating task
- **WHEN** a daily task's reminder was pushed and the user completes today's occurrence on another device
- **THEN** the notification of that reminder closes, although the reminder already waits for tomorrow

#### Scenario: Safari
- **WHEN** the user's Mac receives pushes through Safari and the task is completed elsewhere
- **THEN** no withdrawal is sent to it and its notification stays until dismissed

#### Scenario: Snoozed on the phone
- **WHEN** a reminder for "Call the dentist" was pushed to a user's phone and laptop, and the user snoozes it on the phone
- **THEN** the laptop's notification for "Call the dentist" closes, and the reminder fires again after the snooze

### Requirement: Repeating reminders
A time reminder (relative, absolute or deadline) MAY repeat every 15 to 1,440 minutes. The interval SHALL be a field of the reminder, none unless set, written as a field-level operation applied locally first, so it can be set offline and converges by per-field last-writer-wins like every reminder field. Once the reminder's firing time has passed it SHALL fire again at that time plus each whole interval, until its task is completed or deleted, the reminder is deleted, or its interval is removed. The repeat firings SHALL be derived on each device and on the server from the firing time and the interval and SHALL never be written; a delivery or a dismissal at or after a repeat firing SHALL answer that firing only. A snooze SHALL make the interval count from the snoozed time. Setting or changing the interval SHALL NOT move the firing time or clear its delivered or dismissed state. An absolute reminder of a repeating task and location reminders SHALL NOT repeat. When a reminder also repeats on missed occurrence days, the later of the two firings SHALL apply. Away periods, archived or trashed projects and graduated habits SHALL hold a repeat firing as they hold any firing. The reminder editor in the task panel SHALL offer the interval as one Repeat choice, and a repeating reminder SHALL show a repeat mark naming its interval.

#### Scenario: Every hour until done
- **WHEN** "Call the bank" has a reminder at 09:00 that repeats every hour, and the task is still open at 11:30
- **THEN** the reminder has fired at 09:00, 10:00 and 11:00, and fires again at 12:00

#### Scenario: Completed
- **WHEN** the task is completed at 12:10 on any device
- **THEN** no further firing is pushed, shown in the app or scheduled on a phone once the completion has synced

#### Scenario: Dismissed once
- **WHEN** the person dismisses the 11:00 firing
- **THEN** the reminder does not fire again before 12:00, and fires at 12:00

#### Scenario: Set offline
- **WHEN** the device is offline and the person sets a reminder to repeat every 30 minutes
- **THEN** it repeats on that device at once, keeps its firing time, and the interval reaches the server and every device on the next sync

#### Scenario: Two devices disagree
- **WHEN** device A sets the interval to every hour and device B, both offline, later sets it to every 2 hours, and both sync
- **THEN** every device repeats the reminder every 2 hours

#### Scenario: Invalid interval
- **WHEN** a client submits a reminder whose interval is not a whole number from 15 to 1,440
- **THEN** the write is rejected as an invalid operation and nothing changes

#### Scenario: Absolute reminder on a repeating task
- **WHEN** a daily task has an absolute reminder with an interval
- **THEN** it fires once at its time and does not repeat

### Requirement: Reminder sound
Settings → Notifications → Reminders SHALL offer **Reminder sound**, an account-level switch that is on unless the user turned it off. It SHALL be a synced user preference (`user_prefs.reminder_sound`, `"off"` when off; an empty or unknown value reads as on and is kept), written as a field-level operation applied locally first, so it can be changed offline and converges by per-field last-writer-wins like every preference. While it is off, reminder notifications SHALL make no sound: the browser and the installed web app SHALL show them silent, the Android app SHALL post them on a notification channel without a sound, and the iPhone app SHALL schedule them without a sound. An urgent reminder SHALL keep its sound. The web app SHALL mark each reminder it hands to a native app as silent, so the native app reads the flag and decides nothing itself. Pushes the iPhone push relay sends, and location reminders, are not covered.

#### Scenario: Turned off on one device
- **WHEN** the user turns Reminder sound off on the computer while the phone is offline, and the phone syncs later
- **THEN** the phone's Settings shows it off, and the phone's next reminders are shown without a sound

#### Scenario: A silent reminder in the browser
- **WHEN** Reminder sound is off and a reminder push arrives with the app closed
- **THEN** the notification is shown silent

#### Scenario: Android's quiet channel
- **WHEN** Reminder sound is off and a reminder fires in the Android app
- **THEN** it is posted on the Quiet reminders channel, which has no sound, and with the switch on again the next one is posted on Reminders

#### Scenario: An urgent reminder
- **WHEN** Reminder sound is off and an urgent reminder fires
- **THEN** it rings as it would with the switch on

#### Scenario: Two devices disagree
- **WHEN** device A turns Reminder sound off and device B, both offline, turns it on later, and both sync
- **THEN** every device shows it on

### Requirement: Reminders in the app per device
Settings → Notifications → Reminders SHALL offer a switch, Reminders in the app, on by default and stored on the device only. While it is off, the device SHALL show no in-app reminder card. Push notifications and the system notification a hidden tab shows on a device without push SHALL NOT be affected, and reminders SHALL keep firing on the account's other devices as before.

#### Scenario: Off on the desktop, push on the phone
- **WHEN** the user turns Reminders in the app off on the desktop and a reminder fires while the app is open there
- **THEN** no card appears on the desktop, and the phone still gets the push notification

#### Scenario: On again
- **WHEN** the user turns the switch back on while a reminder is due and not dismissed
- **THEN** its card appears

### Requirement: A VAPID contact push services take
The VAPID `sub` claim of web push SHALL be the server's origin only when it is an `https:` address on a public name, or a `mailto:` address. For an origin on a private name (no dot, an IP address, or a name under `.internal`, `.local`, `.localhost`, `.lan`, `.home`, `.home.arpa`, `.corp`, `.intranet`, `.private`, `.test`, `.invalid` or `.example`) or without a base URL, it SHALL be the project's address, so Apple's push service accepts it. Nothing is configured and no new request is made.

#### Scenario: A private name
- **WHEN** a server runs with `OPENTODO_BASE_URL=https://todo.internal` and sends a reminder to Safari
- **THEN** the push carries the project's address as its contact and Apple delivers it

### Requirement: Shared list change pushes
A change that notifies a member (OpenSpec `activity-feed` "Notify me of changes to a shared list") SHALL also be pushed to the member's devices with push enabled, with no further per-device choice: the per-list switch is the opt-in. The server SHALL gather a list's changes for one member for 2 minutes from the first one and then send one push with all of them; a later change starts a new 2 minutes. Not while the member's away period pauses reminders. The payload SHALL carry the type `changes`, the list's id, the name of the person who changed it (never an email address), how many others changed it, how many tasks changed and up to 5 of their ids; it SHALL carry the list's name and the tasks' titles only when the device opted in to "include task titles", the account is not end-to-end encrypted and the values are readable. The notification SHALL be titled with the list's name, from the payload or the device's local store, else "A shared project changed" in the device's language, SHALL read like "Anna: Milk, Bread +1" with the titles from the payload or the local store, SHALL replace an earlier notification of the same list, and SHALL open the list when clicked. While the app is in front on the device, no system notification SHALL be shown. Pushes are best effort: one that cannot be sent, or that was waiting when the server restarted, is not retried, and the bell keeps the change.

#### Scenario: Several changes, one push
- **WHEN** Ben adds Milk, Bread and Eggs to Groceries within a minute and Ana has the switch on and push enabled on her laptop with titles
- **THEN** 2 minutes after the first change the laptop shows one notification titled "Groceries" reading "Ben: Milk, Bread, Eggs"

#### Scenario: Titles not opted in
- **WHEN** Ana's device has push enabled without "include task titles"
- **THEN** the payload carries no list name and no titles, and the notification shows those it finds in the device's local store

#### Scenario: Encrypted account
- **WHEN** Ana's account is end-to-end encrypted and her device opted in to titles
- **THEN** the payload carries no list name and no titles

#### Scenario: Switch off
- **WHEN** Ana's device has push enabled and the switch for Groceries is off
- **THEN** no push is sent for Ben's changes to Groceries

#### Scenario: Away
- **WHEN** Ana's away period pauses reminders and Ben changes Groceries
- **THEN** no push is sent, and the bell shows the change

### Requirement: Activity pushes in the Android app
While delivery through UnifiedPush is on in the Android app, Settings → Notifications SHALL offer the same per-device kinds as a browser, each off until the user turns it on: Assigned to me, Mentions, Ready to start, Completed or reopened, Task page replies and Routine notices; reminders stay on. The device's subscription SHALL carry these choices, and changing one SHALL update it on the server; offline the change is not saved and the switch returns to what the server holds. The choices are per device, stored on the device and never synced.

The app SHALL show every push of these kinds it receives, and the changes of a shared project the user follows (`activity-feed` "Notify me of changes to a shared list"), as a notification on a channel of its own, apart from reminders, worded like a browser's: who acted, with the task's title, or the project's name and the changed tasks' titles, only when the push carries them. A newer push about the same task or project SHALL replace the older notification. A tap SHALL open the task, the project, or the routine's run. Any other kind of push SHALL still show nothing.

#### Scenario: Assigned with the app closed
- **WHEN** Ben assigns "Book the venue" to Ana and her Android phone delivers through UnifiedPush with "Assigned to me" on and titles included
- **THEN** the phone shows "Ben assigned you a task" with "Book the venue", and a tap opens that task

#### Scenario: Kind off
- **WHEN** Ana's phone has "Mentions" off and Ben mentions her
- **THEN** no push reaches the phone, and the bell shows the mention

#### Scenario: A shared project's changes
- **WHEN** Ana follows Groceries with "Notify me of changes" and Ben adds Milk and Bread
- **THEN** her phone shows one notification titled "Groceries" reading "Ben: Milk, Bread", and a tap opens Groceries

#### Scenario: Without titles
- **WHEN** "include task titles" is off on the phone and Ben completes a task assigned to Ana
- **THEN** the phone shows "Ben completed a task" with no title

#### Scenario: Push delivery off
- **WHEN** delivery through UnifiedPush is off on the phone
- **THEN** Settings shows no kinds, and the phone gets reminders from its own schedule as before

#### Scenario: Silenced on its own
- **WHEN** Ana turns off the "Activity from others" channel in Android's settings
- **THEN** reminders still ring, and activity pushes show nothing

### Requirement: A reminder typed as a time of day keeps that time
A relative reminder made in quick add from a time of day on a task with a due date ("remind me at 14:00") SHALL keep that time of day: when the task's due date or time changes, the device or server that writes the due SHALL write the reminder's offset and firing time again so that it fires at that time, on the same day counted from the due as before. A reminder written as a distance from the due SHALL keep following the due. A reminder set again by hand, or one an app without this rule has moved, SHALL follow the due as before. Reminders saved before this rule SHALL not change.

#### Scenario: The due gets a time
- **WHEN** "Tax office on 2 January, remind me at 14:00" is saved and the task later gets a due time of 10:00
- **THEN** the reminder still fires on 2 January at 14:00

#### Scenario: The date moves
- **WHEN** that task is moved to 5 January at 16:30
- **THEN** the reminder fires on 5 January at 14:00

#### Scenario: A distance follows the due
- **WHEN** the same task also has "1 hour before" and its due time becomes 10:00
- **THEN** that reminder fires at 09:00

#### Scenario: Set by hand
- **WHEN** the 14:00 reminder is changed by hand to "30 minutes before"
- **THEN** it follows the due from then on

#### Scenario: Another device moves it later
- **WHEN** an older app moves the task's date after the time was kept
- **THEN** the reminder fires at 14:00 on the new day

### Requirement: The server works out dates in the person's named zone

A device SHALL send its named time zone (IANA, such as `Europe/Rome`) with its zone offset when it syncs. The server SHALL keep the name only when it knows the zone and the zone's offset at that moment equals the offset sent with it, and SHALL then work out the person's dates in that zone, each date with its own season's offset: firing times it computes for reminders, logical today, digests and routines. A sync that sends only an offset SHALL keep the stored name while its offset agrees and SHALL drop it otherwise; without a kept name the server SHALL use the last reported offset, as before (GitHub issue #3706).

#### Scenario: A summer date written in winter

- **GIVEN** the person's app synced in January from `Europe/Rome` with offset +60
- **WHEN** an assistant gives a task a due of 1 July at 09:00 with a reminder at due time
- **THEN** the server sets the reminder to 07:00 UTC, 09:00 Rome summer time

#### Scenario: A name that disagrees with its offset

- **WHEN** a sync sends `tz` `America/New_York` with offset +60
- **THEN** the server keeps no name and uses the offset +60

#### Scenario: An older app after a trip

- **GIVEN** the server keeps `Europe/Rome`
- **WHEN** a sync sends only offset −300
- **THEN** the server drops the name and uses −300
