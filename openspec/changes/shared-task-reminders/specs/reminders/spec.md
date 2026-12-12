# Spec Delta

## ADDED Requirements

### Requirement: Shared reminders on tasks of a shared project
A reminder on a task of a shared project MAY be shared: the reminder field `shared` (default `false`) set when the reminder is created. A shared reminder SHALL belong to its task's project, SHALL sync to every member and SHALL be shown in the task's Reminders list on every member's device; every other reminder SHALL stay personal, in its author's personal scope, as before. The owner, admins and editors SHALL create, change and delete a shared reminder; a viewer's operation on one SHALL be refused with reason `forbidden` and the server value handed back. `shared` SHALL NOT change after creation: an operation that changes it SHALL be refused with reason `scope_change`, and the app SHALL change a reminder between personal and shared by deleting it and creating a new one in one batch. A shared reminder on a task outside a shared project, of kind `arrive` or `leave`, or with `urgent` true SHALL be refused as an invalid operation. A task SHALL hold at most 10 live shared reminders, counted apart from each member's personal reminders. The device or server path that changes the task's due date or deadline SHALL recompute the firing time of its shared relative and deadline reminders in the same batch. A device that pulls a due date or deadline change and may edit the task SHALL recompute a shared reminder whose firing time doesn't follow it. `delivered_at` and `dismissed_at` SHALL never be written on a shared reminder, and a sync client that does not declare the feature `shared_reminders` SHALL have its writes to a shared reminder refused with reason `forbidden` and the server value handed back. On a task of a shared project, and for a member who can edit it, the menu that adds a reminder SHALL offer **Just me** (the default) or **Everyone**, reachable from the keyboard; a shared reminder's row SHALL name whom it reaches: **Everyone**, the assignee's name, or **You**. Shared reminders are written as operations, work offline and converge by per-field last-writer-wins like any reminder; they are not content and are never encrypted, like the shared project.

#### Scenario: Everyone on a shared task
- **WHEN** Ana adds "1 hour before" with Everyone to "Pay the rent", due Friday at 18:00 in the shared project "Home", and Ben's phone syncs
- **THEN** Ben's phone shows the reminder in the task's Reminders list as "1 hour before · Everyone"

#### Scenario: Just me stays private
- **WHEN** Ana adds "30 minutes before" with Just me to the same task
- **THEN** Ben's devices never receive it, as before

#### Scenario: Added offline
- **WHEN** Ana adds a shared reminder while offline
- **THEN** it shows on her device at once and reaches the other members after her next sync

#### Scenario: Due date moved by another member
- **WHEN** Ben moves "Pay the rent" to Saturday at 12:00 while offline and then syncs
- **THEN** the shared reminder fires at 11:00 on Saturday for its recipients on every device, written by Ben's device in the same batch as the due date

#### Scenario: Viewer adds a shared reminder
- **WHEN** a viewer's device submits a reminder with `shared: true`
- **THEN** it is refused with reason `forbidden`, nobody else ever sees it, and the viewer's device drops it

#### Scenario: Flipping shared
- **WHEN** a device submits an operation setting `shared` to `false` on a shared reminder
- **THEN** it is refused with reason `scope_change` and the reminder stays shared on every device

#### Scenario: Older client snoozes a shared reminder
- **WHEN** a device running an app that does not declare `shared_reminders` snoozes a shared reminder
- **THEN** the write is refused with reason `forbidden`, the device restores the server value, and the reminder's firing time is unchanged for every other member

#### Scenario: Location or urgent
- **WHEN** a device submits a shared reminder of kind `arrive`, or one with `urgent` true
- **THEN** it is rejected as an invalid operation and nothing changes

### Requirement: Who a shared reminder reaches
A firing of a shared reminder SHALL reach the task's assignee when the task has one, and otherwise every member of the project whose role is owner, admin or editor, the reminder's author included. The recipients SHALL be derived from the synced assignee and membership when the reminder fires, on the server and on each device, so reassigning, a rotation passing the turn, unassigning on departure and role changes take effect without any write to the reminder. A device SHALL show or schedule a shared reminder only while its account is a recipient. Each recipient SHALL receive it as they receive their personal reminders: in the app, offline included; by push to their devices that receive the `reminder` category; through their delivery channels with `reminder`; and through the device-scheduled reminders of a native shell. Each recipient's own away period, "include task titles" option and encryption rule SHALL apply: an end-to-end encrypted recipient's push SHALL never carry the title. A shared reminder SHALL not be delivered while its task is completed or deleted or its project is in the Trash or archived, under the same rules as personal reminders.

#### Scenario: Assigned task
- **WHEN** "Pay the rent" with an Everyone reminder is assigned to Ben and the reminder's time comes
- **THEN** Ben's devices are reminded and Ana's are not

#### Scenario: Unassigned task
- **WHEN** the task has no assignee in a project of Ana (owner), Ben (editor) and Carla (viewer)
- **THEN** Ana and Ben are reminded and Carla is not

#### Scenario: Rotating chore
- **WHEN** "Bins", every Monday, rotates Ana → Ben and has "1 hour before" with Everyone, and Ana completes this week's occurrence
- **THEN** next Monday only Ben is reminded

#### Scenario: Reassigned while offline
- **WHEN** Ana's laptop is offline while the task is reassigned from Ana to Ben, and the reminder's time comes
- **THEN** the server pushes to Ben's devices only; Ana's laptop shows the in-app reminder from its stale copy and stops showing it after it syncs

#### Scenario: Reminders off on a device
- **WHEN** Ben, the assignee, has the `reminder` category off on his phone and on his laptop
- **THEN** the phone gets no push, the laptop gets the push, and the firing is recorded as delivered for Ben once

#### Scenario: Away
- **WHEN** Ben's away period pauses reminders when a shared reminder for him fires
- **THEN** Ben gets no push and no channel message for it

#### Scenario: Encrypted member
- **WHEN** Ben's account is end-to-end encrypted and his device opted in to task titles
- **THEN** the push for the shared reminder carries no title

### Requirement: Each member's own snooze and dismiss of a shared reminder
Snoozing, dismissing and delivering a firing of a shared reminder SHALL apply to one member only, on all of that member's devices. They SHALL be recorded in a personal entity `reminder_state` of that member, one per shared reminder and firing time, whose id every device of the member derives from the reminder's id and the firing time, with the fields `reminder_id`, `snoozed_until`, `delivered_at` and `dismissed_at`. The member's firing time SHALL be `snoozed_until` when set and otherwise the shared reminder's firing time. Snooze SHALL set `snoozed_until` and clear `delivered_at` and `dismissed_at`; Dismiss SHALL set `dismissed_at`; the server SHALL record `delivered_at` as an operation authored by the server when it delivers to the member. A new firing time of the shared reminder SHALL start with no state. Other members SHALL never receive a member's `reminder_state`. **Done** on a shared reminder SHALL complete the task, which ends the reminder for every recipient. The state is written as operations, works offline and converges per field by last-writer-wins on the member's devices.

#### Scenario: Ben snoozes, Ana doesn't notice
- **WHEN** an Everyone reminder of an unassigned task fires for Ana and Ben, and Ben snoozes it for 1 hour
- **THEN** Ben is reminded again in an hour on all his devices, and Ana's reminder is unaffected

#### Scenario: Dismissed on one device, snoozed on another
- **WHEN** Ben dismisses the firing on his laptop and later snoozes it on his phone before either syncs
- **THEN** after sync both of Ben's devices show it snoozed, and it fires once more for Ben at the snoozed time

#### Scenario: Due date moved after a dismissal
- **WHEN** Ben dismissed a shared reminder and Ana then moves the task's due date
- **THEN** the reminder fires for Ben again at its new time

#### Scenario: Done from the notification
- **WHEN** Ben taps Done on the shared reminder's notification
- **THEN** the task is completed through the app's own completion, and no recipient is reminded of it again

## MODIFIED Requirements

### Requirement: Push delivery
The server SHALL check for due reminders at least once a minute and SHALL send one push per due reminder to every subscribed device of the reminder's owner, or for a shared reminder of each of its recipients ("Who a shared reminder reaches"), unless the reminder is dismissed (for a shared reminder: dismissed by that recipient) or its task is completed or deleted. Delivery SHALL be recorded as an operation authored by the server, so devices learn that it fired: on the reminder, or for a shared reminder in that recipient's `reminder_state`. A reminder SHALL be pushed at most once per firing time and recipient; a snooze sets a new firing time and SHALL be pushed again.

#### Scenario: Closed app receives a push
- **WHEN** a reminder is due and the user's phone has the app installed and closed with notifications enabled
- **THEN** the phone shows a system notification within one minute of the firing time

#### Scenario: Server restarts over a firing time
- **WHEN** the server is down when a reminder is due and starts again later
- **THEN** the reminder is pushed once after startup and is not pushed again

#### Scenario: Push disabled by the operator
- **WHEN** the operator has turned push off
- **THEN** the push routes answer 404 `not_found`, no push is sent, and in-app delivery still works

#### Scenario: Shared reminder for two members
- **WHEN** an Everyone reminder of an unassigned task falls due for Ana and Ben, both with closed apps and push on
- **THEN** each gets one system notification, and each one's delivery is recorded in their own `reminder_state`
