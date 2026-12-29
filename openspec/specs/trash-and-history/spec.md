# trash-and-history Specification

## Purpose
Defines the Trash and restore for tasks and projects, automatic archiving of projects whose work is done, revision history derived from the operation log with value restore, and permanent purge with the rules that keep purged data from reappearing.

## Requirements

### Requirement: Trash view
The client SHALL provide a Trash view, opened with `g x` and from the sidebar, listing deleted tasks and deleted projects from local data, newest deletion first, with the deletion time and, for tasks, the project name. The sidebar SHALL show the number of items in the Trash. Each item SHALL be a list row like a task's: its mark (the project's marker, a note's icon or a task's circle) where a task's checkbox stands, its title, and one muted line with its project, deletion time and the days left, with no card around it. Restore and Delete permanently SHALL be the items of the row's menu, whose button appears on hover or focus with a pointer and stays visible on touch, and SHALL keep their keys (`r` and Delete on the selected row). Empty Trash SHALL be an item of the page's More actions menu, never a button of its own. On a phone an item SHALL be the phone's list row: its mark in the check's place (a deleted task has no check), the title and its line, the menu's button at its end with a 44 px target, and a tap or a touch hold opening the same menu. No row SHALL show as the cursor until the keyboard or a click picks one. The view SHALL work offline and SHALL reflect deletions and restores from other devices after sync.

#### Scenario: Deleted task appears in the Trash
- **WHEN** the user deletes a task and opens the Trash
- **THEN** the task is listed first with its deletion time and project, and the Trash count in the sidebar increased by one

#### Scenario: Restore from the row menu on a phone
- **WHEN** the Trash lists a deleted task at 390 px and the user opens the row's menu
- **THEN** the menu offers Restore and Delete permanently, the row stays one title and one line without buttons beside it, and Empty Trash is in the page's menu

#### Scenario: No cursor on opening
- **WHEN** the user opens the Trash with three items
- **THEN** no row is marked as selected until `j` or a click picks one

#### Scenario: Offline
- **WHEN** the device is offline and the user opens the Trash
- **THEN** the locally known deleted items are listed and restore actions work

### Requirement: Restore a task
Restoring a task SHALL clear its deletion time as an operation applied locally first. If the task's project is itself deleted at restore time, the task SHALL be moved to the Inbox in the same operation batch. Restore SHALL converge under last-writer-wins: a restore newer than a concurrent delete wins and the reverse holds.

#### Scenario: Restore to its project
- **WHEN** the user restores a deleted task whose project "Home" exists
- **THEN** the task reappears in "Home" with all its fields and leaves the Trash

#### Scenario: Project still deleted
- **WHEN** the user restores a task whose project is in the Trash
- **THEN** the task reappears in the Inbox

#### Scenario: Concurrent delete and restore
- **WHEN** device A restores a task offline while device B deletes it again offline, and both sync
- **THEN** every device shows the outcome of the operation with the greater timestamp

### Requirement: Restore a project
Restoring a deleted project SHALL clear its deletion time, and the tasks that still reference it SHALL become visible again without any task operation, because deleting a project keeps its tasks' project reference. The restored project SHALL reappear in the sidebar at its previous place. Restore works offline and converges.

#### Scenario: Project returns with its tasks
- **WHEN** the user deletes "Garden" holding 3 open and 2 completed tasks, then restores it from the Trash
- **THEN** "Garden" is back in the sidebar with the 3 open tasks listed and the 2 completed tasks in Completed

#### Scenario: Task edited while its project was trashed
- **WHEN** a task of trashed project "Garden" is renamed through the API, then "Garden" is restored
- **THEN** the task is visible in "Garden" with the new title

### Requirement: Automatic archive of completed projects
When the last open task of a project with at least one task is completed, the client SHALL offer to archive the project with a one-key confirmation. A project that has tasks but no open task for 30 days SHALL be archived automatically with a dismissible notice naming it, unless the user disabled automatic archiving on that device. Automatic archiving SHALL be written as an ordinary archive operation so devices converge, and SHALL never apply to the Inbox. A project whose flow is Area (an ongoing list) SHALL never be offered nor archived automatically. The offer SHALL also have "Don’t ask again", after which this device SHALL neither offer the project nor archive it automatically, as for a project the user un-archived.

#### Scenario: Offer on last completion
- **WHEN** the user completes the only remaining open task in "Trip 2026"
- **THEN** a prompt offers "Archive Trip 2026? Enter" and Enter archives it, while any other key dismisses the prompt

#### Scenario: Automatic archive after inactivity
- **WHEN** "Trip 2026" has had no open task for 30 days and automatic archiving is enabled on this device
- **THEN** the project is archived, a notice with an undo action is shown, and other devices see it archived after sync

#### Scenario: Opt out per device
- **WHEN** the user disables automatic archiving in Settings on this device
- **THEN** no project is archived automatically from this device while other devices keep their own setting

#### Scenario: An area is never offered
- **WHEN** the user completes the last open task of the area "Chores"
- **THEN** no archive offer appears, and the daily pass never archives "Chores"

#### Scenario: Don’t ask again
- **WHEN** the user chooses "Don’t ask again" on the offer for "Shopping"
- **THEN** completing the last task of "Shopping" again offers nothing on this device, and the daily pass leaves it alone

### Requirement: Revision history
The API SHALL expose `GET /api/v1/tasks/{id}/history` and `GET /api/v1/projects/{id}/history`, requiring authentication, returning the entity's operations ordered by timestamp with field, value, timestamp and device, including operations that lost under last-writer-wins, except the superseded note versions that compaction removed (OpenSpec `op-log-compaction`): for edits received more than 30 days ago the note keeps one revision per calendar day in UTC. The client SHALL show this as a list of versions in the task's Version history (`web-app` "Version history and Time entries from the task"), newest first, and above the first note revision older than 30 days it SHALL say in one muted line that older note versions are kept one per day (UTC); when offline it SHALL state that history needs a connection and show nothing stale.

#### Scenario: Timeline of changes
- **WHEN** a task was created on a laptop, retitled on a phone and rescheduled through the API, and the user opens its history online
- **THEN** three versions are listed in time order: the creation as one line naming who created the task, then the rename with the device label "phone" and the reschedule with "API", each with the old and new values

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials asks for a task's history
- **THEN** the response is 401 `unauthorized`

#### Scenario: Unknown or foreign entity
- **WHEN** an authenticated user asks for the history of an id that does not exist for their account
- **THEN** the response is 404 `not_found`

#### Scenario: Offline history tab
- **WHEN** the user opens Version history without a network
- **THEN** it states that history needs a connection to the server and lists no versions

#### Scenario: Thinned note history
- **WHEN** a task's note was edited 40 times on 2 September and 5 times yesterday, compaction ran, and the user opens the task's history
- **THEN** 2 September shows one note revision, the line saying older note versions are kept one per day (UTC) is shown once above the older revisions, and yesterday shows all 5

### Requirement: Restore a previous value
From the history timeline the user SHALL be able to restore an earlier value of a field, written as a new operation with the current time, so it applies locally at once, is recorded in the history and converges like any other edit. Restoring SHALL never remove operations from the log. The user SHALL also be able to restore a whole version: one such operation for each restorable field the version changed, after one confirmation listing those fields.

#### Scenario: Restore an old title
- **WHEN** the user picks the previous title in the history and confirms
- **THEN** the task shows the old title again and the history gains a new entry for this restore

#### Scenario: Restore a version
- **WHEN** the user restores a version that changed the title and the due date, and confirms the dialog naming both fields
- **THEN** the task shows that version's title and due date, and the history gains one new version containing both restores

#### Scenario: Version restore converges
- **WHEN** the user restores a version on one device while another device edits the title offline, and both sync
- **THEN** both devices end with the title written with the greater timestamp, and the restored due date is kept

### Requirement: Permanent purge
The user SHALL be able to permanently delete one trashed item or empty the Trash, after confirmation. The API SHALL expose `DELETE /api/v1/{tasks|projects}/{id}/purge` and `POST /api/v1/trash/purge`, requiring authentication, accepting only entities whose deletion time is set, removing their operations and current values, and recording a purge marker. Purging a project SHALL purge the tasks referencing it. Purging a task SHALL purge its attachments and delete their stored files, and SHALL purge its time entries with markers, so they leave every device, total and export.

#### Scenario: Purge one task
- **WHEN** the user permanently deletes a trashed task and confirms
- **THEN** the task disappears from the Trash and from the export, and its history endpoint returns 404

#### Scenario: Purge requires the item to be in the Trash
- **WHEN** an authenticated client requests the purge of a task that is not deleted
- **THEN** the response is 409 `not_deleted` and nothing is removed

#### Scenario: Unauthenticated purge
- **WHEN** a request without credentials asks to empty the Trash
- **THEN** the response is 401 `unauthorized`

#### Scenario: Attachments go with the task
- **WHEN** a trashed task with three attachments is purged
- **THEN** the three attachments are purged with markers, their files are deleted from the data directory, the account's usage drops accordingly, and devices drop the attachments on their next sync

#### Scenario: Time entries go with the task
- **WHEN** a trashed task with four time entries, one of them another member's, is purged
- **THEN** the four entries are purged with markers, the purge counts report `timeEntries: 4`, the entries are absent from the export and the CSV, and devices drop them on their next sync

### Requirement: Purged entities never return
A sync response SHALL include the ids of entities purged since the client's cursor, and clients SHALL delete those entities locally. Operations received for a purged entity SHALL be discarded by the server and reported as duplicates, so a device that edited the entity offline cannot resurrect it. Purge markers SHALL be kept so this holds for any later arrival. The client SHALL request a purge only when online and SHALL show it as pending otherwise.

#### Scenario: Other devices drop the entity
- **WHEN** a task is purged from device A and device B syncs
- **THEN** device B removes the task from its local store and Trash

#### Scenario: Stale offline edit after purge
- **WHEN** device B edited the task offline before learning of the purge and then syncs
- **THEN** the server discards those operations, the task stays purged everywhere and device B's copy is removed

### Requirement: Automatic purge after retention
The server SHALL permanently purge trashed tasks and projects, and removed attachments, whose deletion time is older than the retention period, by default 30 days, configurable with the optional `OPENTODO_TRASH_RETENTION_DAYS` variable where `0` disables automatic purge. The job SHALL run at startup and, while the server runs, within a minute of the oldest trashed item passing the retention; it SHALL use the same purge path and markers, SHALL delete the files of purged attachments, and the Trash view SHALL show each item's remaining days.

#### Scenario: Default retention
- **WHEN** a task has been in the Trash for 31 days with default configuration
- **THEN** it is purged within a minute of passing the retention and devices drop it on their next sync

#### Scenario: Disabled retention
- **WHEN** `OPENTODO_TRASH_RETENTION_DAYS=0` is set
- **THEN** no item is purged automatically and the Trash view shows no countdown

#### Scenario: Invalid value
- **WHEN** `OPENTODO_TRASH_RETENTION_DAYS=soon` is set
- **THEN** the process exits non-zero with a message naming the variable

#### Scenario: Removed attachment after retention
- **WHEN** an attachment was removed 31 days ago with default configuration
- **THEN** it is purged within a minute of passing the retention: its metadata with a marker and its file, and a device that restores it offline afterwards has its operations discarded like any purged entity

### Requirement: Assistant writes are labelled in history
History entries whose device starts with `agent:` SHALL carry a `device_label`: "AI assistant (<token name>)" when the viewer owns the token and it still exists, otherwise "AI assistant". The timeline SHALL show that label. Labels are computed when history is read; no op changes, and history stays online-only as before.

#### Scenario: Own assistant named
- **WHEN** Alice's token "Desk assistant" rescheduled a task and Alice opens its history online
- **THEN** the change group is labelled "AI assistant (Desk assistant)" with the old and new due dates

#### Scenario: Other member sees a generic label
- **WHEN** Bob opens the history of the same task in a project Alice shares with him
- **THEN** the change group is labelled "AI assistant" without the token name

#### Scenario: Restore a value changed by an assistant
- **WHEN** Alice restores the previous due date from that history entry
- **THEN** a new op with Alice's device restores it and converges like any edit

#### Scenario: Unauthenticated history request
- **WHEN** a request without credentials asks for the history of a task changed by an assistant
- **THEN** the response is 401 `unauthorized`

### Requirement: In-app assistant writes are labelled in history
History entries whose device starts with `assistant:` SHALL carry the `device_label` "Assistant" for every viewer, with the applying user as author, and the timeline SHALL show it. Labels are computed when history is read; no op changes, and history stays online-only. Restoring an earlier value from such an entry SHALL be an ordinary op that converges like any edit.

#### Scenario: In-app assistant change
- **WHEN** Alice applied a change set from the in-app assistant and opens the task's history online
- **THEN** the change group is labelled "Assistant" with Alice as the author and the old and new values

#### Scenario: Restore a value changed by the assistant
- **WHEN** Alice restores the previous due date from that history entry
- **THEN** a new op with Alice's own device restores it and every device converges on it after sync

#### Scenario: Unauthenticated history request
- **WHEN** a request without credentials asks for the history of a task changed by the in-app assistant
- **THEN** the response is 401 `unauthorized`

### Requirement: Readable versions
Each version SHALL group the change sets of one author and device made within five minutes of each other, and SHALL show the author's avatar initials or the device label, a relative time with the absolute time in the user's format on hover and focus, and a one-line human summary of what changed. The version that created the task SHALL be one line, "Created by" and the author ("Created by you" for the viewer) with the relative time, which does not expand and lists none of the values the task was created with. Bookkeeping fields (the list position, the creation time, who completed the task) SHALL never be shown, and a version that changed only those SHALL NOT be listed.

#### Scenario: Summary line
- **WHEN** a version renamed a task and moved its due date
- **THEN** the collapsed version reads "Renamed and rescheduled" with the author and time

#### Scenario: Bursts are grouped
- **WHEN** the same user on the same phone changed the title and, two minutes later, the priority
- **THEN** Version history shows one version containing both changes

#### Scenario: Creation is one line
- **WHEN** Ana created a task with a title, an estimate and a project, and the user opens its history
- **THEN** the oldest version reads "Created by Ana · 2 h ago", cannot be expanded, and no Position, Created at or Restore this value is shown for it

#### Scenario: A reorder
- **WHEN** the only change to a task since it was created moved it in its list
- **THEN** the history lists the creation line alone

### Requirement: Readable field changes
Expanding a version SHALL show each field change with the old value struck through and the new value emphasised, formatted the way the panel shows them for due dates, priorities, labels, projects, sections, parents and assignees, each restorable change with "Restore this value". Changes that lost under last-writer-wins SHALL be marked "not applied" and remain restorable. The version that created the task SHALL offer no restore (see "Readable versions").

#### Scenario: Readable values
- **WHEN** the user expands a version that changed priority from 4 to 1 and the project from Inbox to "Work"
- **THEN** the changes read "Priority None → P1" and "Project Inbox → Work", not raw numbers or ids

#### Scenario: Lost change
- **WHEN** a version contains a change that lost under last-writer-wins
- **THEN** that change is shown muted with the label "not applied" and still offers "Restore this value", so the lost value can be recovered

### Requirement: Public link ticks are labelled in history
History entries whose device starts with `public:` SHALL carry a `device_label`: "Public link (<name>)" when the viewer is the project's owner or an admin and the link still exists and has a name, otherwise "Public link". The timeline SHALL show that label. Labels are computed when history is read; no op changes, and history stays online-only as before.

#### Scenario: Owner sees the link's name
- **WHEN** a guest ticks a task through the link "Grandma" and the owner opens the task's history online
- **THEN** the change group is labelled "Public link (Grandma)" with the old and new completion state

#### Scenario: Editor sees a generic label
- **WHEN** an editor of the same shared project opens the history of that task
- **THEN** the change group is labelled "Public link" without the name

#### Scenario: Revoked link
- **WHEN** the link was revoked before the history is read
- **THEN** the change group is labelled "Public link"

#### Scenario: Restore a value changed by a guest
- **WHEN** the owner restores the previous value from that history entry
- **THEN** a new op with the owner's device restores it and converges like any edit

#### Scenario: Unauthenticated history request
- **WHEN** a request without credentials asks for the history of a task ticked through a public link
- **THEN** the response is 401 `unauthorized`

### Requirement: Rule writes are labelled in history
History entries whose device starts with `rule:` SHALL carry a `device_label`: "Rule (<name>)" when the viewer owns the rule and it still exists (the name decrypted on the device for an encrypted account), otherwise "Rule". The timeline SHALL show that label with the viewer as the author. Labels are computed when history is read; no op changes, and history stays online-only as before. Restoring an earlier value from such an entry SHALL be an ordinary operation by the restoring device that converges like any edit.

#### Scenario: Own rule named
- **WHEN** the rule "Sunday sweep" rescheduled a task and its owner opens the task's history online
- **THEN** the version is labelled "Rule (Sunday sweep)" with the old and new due dates

#### Scenario: Deleted rule
- **WHEN** the rule has been deleted since
- **THEN** the version is labelled "Rule"

#### Scenario: Unauthenticated history request
- **WHEN** a request without credentials asks for the history of a task changed by a rule
- **THEN** the response is 401 `unauthorized`

### Requirement: Standalone notes in the Trash and history
A deleted standalone note SHALL be listed in the Trash with tasks and projects, restorable, and purged permanently by the user, by Empty Trash and by the retention job like a task, and purged with its project. The API SHALL expose `GET /api/v1/notes/{id}/history` and `DELETE /api/v1/notes/{id}/purge`, requiring authentication, with the rules of task history and purge: history lists the note's operations except its document, showing the projection's revisions; purge accepts only a deleted note and leaves a purge marker so devices drop it and late operations are discarded. Deleting and restoring SHALL work offline as operations and converge by last-writer-wins; purging SHALL need a connection.

#### Scenario: Delete and restore
- **WHEN** the user deletes the note "Trip" and later restores it from the Trash
- **THEN** the note is back on the Notes page with its text, on every device after sync

#### Scenario: Retention
- **WHEN** a note has been in the Trash for 31 days with the default retention
- **THEN** it is purged and devices drop it on their next sync

#### Scenario: Purge a project with notes
- **WHEN** a trashed project with two notes is purged
- **THEN** the two notes are purged with it

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials asks for `GET /api/v1/notes/{id}/history` or `DELETE /api/v1/notes/{id}/purge`
- **THEN** the response is 401 `unauthorized`

#### Scenario: Purge a note that is not deleted
- **WHEN** an authenticated client asks to purge a note that is not in the Trash
- **THEN** the response is 409 `not_deleted` and nothing is removed

#### Scenario: Unknown note history
- **WHEN** an authenticated user asks for the history of a note id that does not exist for their account
- **THEN** the response is 404 `not_found`
