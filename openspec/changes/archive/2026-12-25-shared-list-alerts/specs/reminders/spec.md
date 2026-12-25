## ADDED Requirements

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
