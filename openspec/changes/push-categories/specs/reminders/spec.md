# Spec Delta

## ADDED Requirements

### Requirement: Push categories per device
Every device push SHALL belong to one category, named as the delivery channels name their events (`notification-channels` "Channel events"): `reminder`, `assigned`, `mentioned`, `unblocked`, `status`, `page` or `routine`. The payload's `type` SHALL be its category; a test push's `type` is `test`. A device with push enabled SHALL choose, per category, whether it receives that category's pushes. A new subscription SHALL receive `reminder` only. A subscription created before categories SHALL keep receiving reminders, and SHALL keep its assignment and status choices. Settings → Notifications SHALL list one switch per category while push is on for the device: **Reminders**, **Assigned to me**, **Mentions**, **Ready to start**, **Completed or reopened**, **Task page replies** and **Routine notices**, in that order. The choices SHALL be stored with the device's push subscription (`POST /api/v1/push/subscriptions` takes them in `notify`: `assigned` and `status` set as posted, and each other category left out keeps its stored value; a request without `notify` keeps them all). They SHALL be kept outside the op log and the export, SHALL never be synced, and SHALL be removed with the subscription. Offline, the device stores its choice and sends it with its next registration. Nothing needs to converge, since each device holds its own choice.

The server SHALL send, beside reminders and the pushes of "Assignment and status pushes", these pushes to the subscriptions that opted in to their category, after the change committed and never for the person's own change:

| Category | When |
|---|---|
| `mentioned` | someone mentioned the person in a comment or in a task's notes |
| `unblocked` | someone completed the last open blocker of a task assigned to the person |
| `page` | a guest replied on, completed or reopened one of the person's task pages |
| `routine` | one of the person's routines ran a Notify me step |

They SHALL follow the rules of the assignment push: not while the person's away period pauses reminders, best effort with no retry, no system notification while the app is in front on the device, the notification in the language stored on the device, and a click that opens the task (a routine notice without a task opens its run). A task page's pushes to its publisher SHALL pause for 5 minutes after one was sent. The payload SHALL carry ids, the name of who acted (never an email address) and, for a task page, whether the guest completed or reopened the task. Only with the device's "include task titles" option, and never for an end-to-end encrypted account or a value that is ciphertext, SHALL it carry the task's title, or for a routine notice the routine's name and the notice's text, each at most 200 characters. A comment's text, a guest's name or reply and a task's description SHALL never be pushed.

#### Scenario: A new device
- **WHEN** a device turns on push for the first time
- **THEN** Settings shows Reminders on and the other six categories off, and only reminders are pushed to it

#### Scenario: Updating the server keeps reminders
- **WHEN** a device subscribed before categories, with Assigned to me on, and the server is updated
- **THEN** the device still receives reminders and assignment pushes, and no other category

#### Scenario: An older app re-registers
- **WHEN** a device has Reminders and Mentions on and an older version of the app posts `notify: {"assigned": true, "status": false}`
- **THEN** the device has Reminders, Assigned to me and Mentions on

#### Scenario: Reminders off on the phone
- **WHEN** Ana turns Reminders off on her phone and keeps them on her laptop, and a reminder fires
- **THEN** the laptop gets the push, the phone gets none, and the reminder is recorded as delivered once

#### Scenario: Mentioned while the app is closed
- **WHEN** Ben mentions Ana in a comment on "Book the venue" and Ana's laptop has Mentions on and the app closed
- **THEN** the laptop shows "Mentions · Ben" with the task's title from its local store, and clicking it opens the task

#### Scenario: Not opted in
- **WHEN** Ana's phone has Mentions off and Ben mentions her
- **THEN** nothing is pushed to the phone, and the bell still shows the mention

#### Scenario: A routine notice
- **WHEN** Ana's routine "Friday review" notifies "Too much waiting", and her laptop has Routine notices and Include task titles on
- **THEN** the laptop shows "Routine notices" with "Friday review: Too much waiting", and clicking it opens the run

#### Scenario: Routine notice without titles
- **WHEN** the same notice reaches a device with Include task titles off
- **THEN** the payload carries neither the routine's name nor the text

#### Scenario: Encrypted account
- **WHEN** Ana's account has end-to-end encryption and a device with Include task titles on opted in to Mentions
- **THEN** a mention's payload carries no title

#### Scenario: A guest replies again and again
- **WHEN** a guest posts three replies within a minute on Ana's task page and her device has Task page replies on
- **THEN** the device gets one push, without the guest's name or reply

#### Scenario: The category in the payload
- **WHEN** any push other than a test reaches a device
- **THEN** its `type` is one of the seven categories

#### Scenario: Unauthenticated subscription
- **WHEN** a request posting the choices carries no valid session or token
- **THEN** the response is 401 with code `unauthenticated` and nothing is stored

#### Scenario: Invalid choices
- **WHEN** the posted `notify` holds a category that is not a boolean
- **THEN** the response is 400 with code `bad_request` and the stored subscription is unchanged

## MODIFIED Requirements

### Requirement: Push delivery
The server SHALL check for due reminders at least once a minute and SHALL send one push per due reminder to every subscribed device of the task's owner that receives reminders (`Push categories per device`), unless the reminder is dismissed or its task is completed or deleted. Delivery SHALL be recorded on the reminder as an operation authored by the server, so devices learn that it fired, also when no device receives reminders. A reminder SHALL be pushed at most once per firing time; a snooze sets a new firing time and SHALL be pushed again.

#### Scenario: Closed app receives a push
- **WHEN** a reminder is due and the user's phone has the app installed and closed with notifications enabled
- **THEN** the phone shows a system notification within one minute of the firing time

#### Scenario: Server restarts over a firing time
- **WHEN** the server is down when a reminder is due and starts again later
- **THEN** the reminder is pushed once after startup and is not pushed again

#### Scenario: Push disabled by the operator
- **WHEN** the operator has turned push off
- **THEN** the push routes answer 404 `not_found`, no push is sent, and in-app delivery still works

#### Scenario: No device receives reminders
- **WHEN** a reminder fires and the user's only device has Reminders off
- **THEN** nothing is pushed, the reminder is recorded as delivered, and it is not pushed on a later pass

### Requirement: Assignment and status pushes
A device with push enabled MAY opt in, per device, to two further pushes, both off until the user turns them on: **Assigned to me**, when someone else assigns a task to the user, and **Completed or reopened**, when someone else completes or reopens a task assigned to the user. A skipped occurrence, a task created already completed and a rotating task's turn passing are none of these. The server SHALL send such a push after the change has committed, only to the user's subscriptions that opted in to that event, never for a change the user made, and not while the user's away period pauses reminders. The payload SHALL carry the task id, the name of who made the change and, for a status push, whether the task was completed or reopened; it SHALL carry the task title only when the device opted in to "include task titles", and never an encrypted title, a title of an end-to-end encrypted account, or the description. The notification SHALL name who made the change, show the task's title when the payload or the device's local store has it, be in the language stored on the device, and open the task when clicked. While the app is in front on the device, no system notification SHALL be shown for these pushes. They are best effort: one that cannot be sent is not retried. A task's status pushes to one person SHALL pause for 5 minutes after one was sent. The name in a payload SHALL never be an email address; a device shows "Someone" when there is no name. The choices are two of the device's push categories (`Push categories per device`), stored with the device's push subscription (`POST /api/v1/push/subscriptions` takes `notify: {assigned, status}` with the other categories; a request without it keeps them), outside the op log and the export, and are removed with it.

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
- **THEN** the response's `notify` has `assigned` and `reminder` true and every other category false, and the device receives assignment pushes

#### Scenario: Unauthenticated subscription
- **WHEN** the subscription request carries no valid session or token
- **THEN** the response is 401 with code `unauthenticated` and nothing is stored

#### Scenario: Invalid choices
- **WHEN** the posted `notify` is not an object of booleans
- **THEN** the response is 400 with code `bad_request` and the stored subscription is unchanged
