## ADDED Requirements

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
