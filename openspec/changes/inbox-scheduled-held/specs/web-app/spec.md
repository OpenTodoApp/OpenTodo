## ADDED Requirements

### Requirement: Scheduling from the Inbox keeps the task in sight
When the user schedules an Inbox task (OpenSpec `project-organization`, "Inbox is the default container") while the Inbox is on screen, from its detail pane, a row's keys or a bulk action, the client SHALL keep the task's row in the Inbox list, dimmed and marked with where it went, until the user leaves the Inbox, reloads, or the task changes from another device. The detail pane SHALL keep showing it, so the user can still give it a project, labels or a deadline. A held row SHALL not be an Inbox task: the Inbox counts, the header's "to sort" meta, Process the Inbox and its queue SHALL ignore it, and the Inbox zero state SHALL appear only once neither an Inbox task nor a held row is listed. Undo of the scheduling SHALL end the hold and make the row an ordinary Inbox row again. The toast for that scheduling SHALL name where the task went ("Moved to Friday", "Moved to Today", "Moved to Someday", for several tasks "3 tasks moved to Friday") with a control that opens that view and with Undo. The hold is interface state of the device and SHALL never be synced or written; the scheduling itself SHALL be the same operation as anywhere else, applied locally first, working offline and converging per field by last-writer-wins.

#### Scenario: Scheduled from the detail pane
- **WHEN** the Inbox shows "Renew passport" and the user sets its do-on date to Friday in the detail pane
- **THEN** the row stays in place, dimmed with the chip "Friday", the pane still shows the task, the header reads one fewer to sort, and a toast reads "Moved to Friday" with Open and Undo

#### Scenario: Process it further before leaving
- **WHEN** the user then picks the project Home for that held task
- **THEN** the task is in Home due Friday, its row leaves the Inbox, and a toast reads "Moved to Home"

#### Scenario: Leaving ends the hold
- **WHEN** the user opens Today and comes back to the Inbox
- **THEN** "Renew passport" is not listed in the Inbox; Upcoming lists it on Friday

#### Scenario: Undo
- **WHEN** the user activates Undo on "Moved to Friday"
- **THEN** the task has no do-on date, its row is an ordinary Inbox row again and the header counts it

#### Scenario: Last task scheduled
- **WHEN** the Inbox holds one task and the user schedules it for today
- **THEN** the row stays held, the sidebar count reads zero, and the Inbox zero state appears when the user leaves the Inbox and comes back

#### Scenario: Changed on another device
- **WHEN** a row is held and another device changes that task, and the change syncs
- **THEN** the hold ends and the Inbox lists the task only if its synced fields make it an Inbox task

#### Scenario: Offline
- **WHEN** the device is offline and the user schedules two Inbox tasks
- **THEN** both rows are held and the toasts name their destinations at once, and both changes upload on the next successful sync
