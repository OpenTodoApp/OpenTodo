# Spec Delta

## MODIFIED Requirements

### Requirement: Assignment and status pushes
A device with push enabled MAY opt in, per device, to two further pushes, both off until the user turns them on: **Assigned to me**, when someone else assigns a task to the user, and **Completed or reopened**, when someone else completes or reopens a task assigned to the user. A skipped occurrence, a task created already completed and a rotating task's turn passing are none of these. The server SHALL send such a push after the change has committed, only to the user's subscriptions that opted in to that event, never for a change the user made, and not while the user's away period pauses reminders. The payload SHALL carry the task id, the name of who made the change and, for a status push, whether the task was completed or reopened; it SHALL carry the task title only when the device opted in to "include task titles", and never an encrypted title or the description. The notification SHALL name who made the change, show the task's title when the payload or the device's local store has it, be in the language stored on the device, and open the task when clicked. While the app is in front on the device, no system notification SHALL be shown for these pushes. They are best effort: one that cannot be sent is not retried. A task's status pushes to one person SHALL pause for 5 minutes after one was sent. The name in a payload SHALL never be an email address; a device shows "Someone" when there is no name. The choices are two of the device's push categories (see "Push categories"): they are stored with the device's push subscription (`POST /api/v1/push/subscriptions` takes `notify: {assigned, status}`; a request without `notify` keeps them), outside the op log and the export, and are removed with it.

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
- **THEN** the response carries `notify` with `"assigned": true`, `"status": false` and `"reminder": true`, and the device receives assignment pushes

#### Scenario: Unauthenticated subscription
- **WHEN** the subscription request carries no valid session or token
- **THEN** the response is 401 with code `unauthenticated` and nothing is stored

#### Scenario: Invalid choices
- **WHEN** the posted `notify` is not an object of booleans
- **THEN** the response is 400 with code `bad_request` and the stored subscription is unchanged

## ADDED Requirements

### Requirement: Push categories
Device push SHALL come in the categories of the delivery channels' events (`notification-channels`): Reminders (`reminder`), Assigned to me (`assigned`), Mentions (`mentioned`), Ready to start (`unblocked`), Completed or reopened (`status`), Task page replies (`page`) and Routine notices (`routine`). Every push but the test SHALL carry its category as `category`. Each device SHALL choose its categories for itself; Reminders SHALL be on and every other category off until the user changes them, for a new device and for one subscribed before categories existed. The server SHALL send a push of a category only to the user's subscriptions that have it on: a due reminder skips a device with Reminders off (the firing is still recorded as delivered), and an event of another category reaches only the devices that turned it on.

Besides assignments and status changes, the server SHALL push, after the change has committed: a mention of the user in a comment or a task's notes (Mentions); a task assigned to the user that someone else's completion made ready to start (Ready to start); a guest's reply on, or completion or reopening of, one of the user's task pages (Task page replies); and a routine's Notify me step (Routine notices). These follow the rules of assignment pushes: never for the user's own change, not while the user's away period pauses reminders, best effort without retry, an actor name that is never an email address. A payload SHALL carry the task's title, a routine's name and a routine notice's text only when the device opted in to "include task titles" and the value is not encrypted; it SHALL never carry a comment's or mention's text, the description, or a task page guest's name for an encrypted task. Delivery channels, the bell and in-app reminders are unaffected by these choices.

`POST /api/v1/push/subscriptions` SHALL take the choices in `notify`: `assigned` and `status` as before, and `reminder`, `mentioned`, `unblocked`, `page` and `routine` as optional booleans, one left out keeping its stored value, so an older client never turns Reminders off. The response and `GET /api/v1/push/vapid-key` SHALL report all seven. Settings → Notifications SHALL offer one switch per category, in the delivery channels' order and named as there, while push is on for the device, and none while it is off. A web notification SHALL say what happened in the stored language ("Ben mentioned you", "A task is ready to start", "Kim replied on a task page", or the routine's name, else "Routine notice"), open the task (the app, for a routine notice) when clicked, and be tagged by category and task (or routine), so a later push of the same category about the same task replaces the earlier one and another category does not.

#### Scenario: Nothing changes without a choice
- **WHEN** a device subscribed before push categories existed and its user never opens the page
- **THEN** it gets reminders as before, assignment and status pushes as it chose, and no push of the new categories

#### Scenario: Reminders off on the laptop
- **WHEN** Ana turns Reminders off on her laptop and keeps them on her phone, and a reminder fires
- **THEN** the phone gets the push and the laptop does not, and the reminder still shows in the app while it is open

#### Scenario: Mentioned while the app is closed
- **WHEN** Ana's laptop has Mentions on and Ben mentions her in a comment on "Book the venue"
- **THEN** the laptop shows "Ben mentioned you", with the title when it has the task or titles are on, and never the comment's text

#### Scenario: A routine notice
- **WHEN** Ana's device has Routine notices and "include task titles" on, and her routine "Morning" runs a Notify me step "Three tasks today"
- **THEN** the device shows "Morning" with "Three tasks today"; with titles off it shows "Routine notice" and no text

#### Scenario: Encrypted account
- **WHEN** the account is end-to-end encrypted and a device with titles on takes Routine notices and Task page replies
- **THEN** the payloads carry no routine name, no notice text, no task title and no guest name

#### Scenario: An older client re-registers
- **WHEN** a device turned Reminders off and an older version of the app re-registers it with `notify: {"assigned": true, "status": false}`
- **THEN** Reminders stay off and every other new category keeps its value

#### Scenario: Choosing a category
- **WHEN** an authenticated device posts its subscription with `notify: {"assigned": false, "status": false, "mentioned": true}`
- **THEN** the response carries `"mentioned": true` and `"reminder": true`, and the device receives mentions

#### Scenario: Unauthenticated
- **WHEN** the subscription request carries no valid session or token
- **THEN** the response is 401 with code `unauthenticated` and nothing is stored

#### Scenario: Invalid choice
- **WHEN** the posted `notify` has `"mentioned": "yes"`
- **THEN** the response is 400 with code `bad_request` and the stored subscription is unchanged

#### Scenario: Switches need push on this device
- **WHEN** push is off on this device
- **THEN** Settings offers none of the category switches

#### Scenario: Two kinds about one task
- **WHEN** a browser device gets an assignment push and then a mention push about the same task
- **THEN** both notifications show; a second mention about that task replaces the first mention
