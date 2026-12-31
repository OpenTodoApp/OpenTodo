## ADDED Requirements

### Requirement: Notices other than reminders reach a closed iPhone app

With push through the relay on (`ios-push-relay`), the iPhone app SHALL offer under Deliver on time, per device, the kinds a browser offers besides reminders (Assigned to me, Mentions, Ready to start, Completed or reopened, Task page replies, Routine notices), off until turned on, through `PUT /api/v1/push/apple/{id}/notify`, which needs the session that registered the device's user and contacts no relay. When an event of a chosen kind happens for the person, or a shared project whose changes they follow changes, and they are not away, the server SHALL keep it for that iPhone, at most 20 and at most a day, and wake the iPhone through the relay with a `notice` wake, one for the events of one moment. The notification extension SHALL fetch the notices from the person's own server with the device's due token (`GET /api/v1/push/apple/notices`, which answers the newest five and how many more, and forgets what it answered) and show the newest as a browser does, with the task's title only when the device includes task titles and the account is not end-to-end encrypted, "and N more" for the rest, and open its task when tapped. A notice about a task the person can no longer read, or a project they left, SHALL not be shown. The relay SHALL never receive what happened, to whom, or about which task. Nothing is synced or written as an op: a notice is delivery state of the server, and a device offline when the wake comes gets it while it is still kept.

#### Scenario: Assigned while the app is closed
- **WHEN** Kim assigns a task to Ada in a shared project, and Ada's iPhone has Deliver on time and Assigned to me on with the app force-quit
- **THEN** Ada's iPhone shows "Kim assigned you a task" with the task's title, and tapping it opens the task

#### Scenario: End-to-end encrypted account
- **WHEN** the same happens on an end-to-end encrypted account
- **THEN** the notification names no title

#### Scenario: Many at once
- **WHEN** 30 tasks are assigned to Ada within a few seconds
- **THEN** one wake goes to her iPhone and the notification shows the newest and how many more

#### Scenario: Kind not chosen
- **WHEN** Ada's iPhone has Assigned to me off
- **THEN** nothing is kept for it and no wake goes to it for an assignment

#### Scenario: Notices route without a valid token
- **WHEN** a request reaches `GET /api/v1/push/apple/notices` with an unknown due token
- **THEN** it is answered 401, and an address that keeps trying is answered 429

#### Scenario: Another user's registration
- **WHEN** a signed-in user calls `PUT /api/v1/push/apple/{id}/notify` with another user's registration id
- **THEN** it is answered 404 and nothing changes
