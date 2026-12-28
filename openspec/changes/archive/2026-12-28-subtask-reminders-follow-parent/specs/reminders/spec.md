## MODIFIED Requirements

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
