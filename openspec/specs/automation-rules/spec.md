# automation-rules Specification

## Purpose
Lets a user keep rules that act on their tasks without a device open: when something happens to a task, or at a time of day, the server applies a set of field changes, a comment, a notification or a webhook delivery, as ordinary operations attributed to the rule, within limits that keep a mistake small and visible.

## Requirements

### Requirement: Rule entity
A rule SHALL be an entity of the user's personal scope with a `name`, an `enabled` flag, one `trigger`, an optional `condition`, a non-empty `actions` set or, for a routine of more than one step, a `steps` list (`routines` "Routine steps"), a `position`, a creation time and an optional deletion time (a tombstone). It SHALL be created, edited, reordered and deleted as field-level operations applied locally first, so the editor works offline, and SHALL converge by per-field last-writer-wins; `trigger`, `condition`, `actions` and `steps` are each one whole value that converges as a whole. The interface SHALL call a rule a routine. A user SHALL have at most 50 live rules, routines of any number of steps included. A rule a device does not fully understand (a trigger kind, predicate, action key or step kind from a newer version, or a `steps` value on a device without routines) SHALL be kept in its data, shown as "Made with a newer version" and left unchanged by that device's edits of other fields.

#### Scenario: Saved offline, runs after sync
- **WHEN** the device is offline and the user saves the rule "Label waiting → move to Waiting" and then, still offline, adds the label waiting to a task
- **THEN** the rule is listed at once on this device with no run yet, and after the device syncs the server runs the rule once for that task and every device shows the task in the Waiting section and a run in the rule's history

#### Scenario: Concurrent edits to different fields
- **WHEN** device A renames a rule offline while device B turns it off offline, and both sync
- **THEN** every device shows the new name and the rule off

#### Scenario: Concurrent edits to the actions
- **WHEN** device A sets a rule's actions to "priority 1" and device B sets them to "add label errand", both offline, and both sync
- **THEN** every device shows the actions written with the greater timestamp, whole, and the other set is absent everywhere

#### Scenario: Too many rules
- **WHEN** a user with 50 live rules creates another through the editor or `POST /api/v1/rules`
- **THEN** the editor refuses with "You have 50 rules; delete one first" and the route answers 400 `invalid_input` naming the limit, and nothing is written

#### Scenario: Newer rule on an older device
- **WHEN** a device without this version's action keys syncs a rule carrying one
- **THEN** it lists the rule as "Made with a newer version", offers only its switch and deletion, and a rename from that device does not remove the unknown action

#### Scenario: A routine on an older device
- **WHEN** a device without routines syncs a rule carrying `steps`
- **THEN** it lists the rule as "Made with a newer version", offers only its switch and deletion, and a rename from that device leaves `steps` unchanged

### Requirement: Rule validation
The sync and API write paths SHALL accept a `trigger` only when it is an object with a `kind` from the closed set `task.created`, `task.completed`, `task.reopened`, `label.added`, `label.removed`, `assigned.to_me`, `task.moved`, `task.changed`, `due.reached`, `overdue`, `schedule`, `manual`, `webhook`, `note.created`, `note.edited`, `note.label.added`, with exactly the members that kind takes: `label.added`, `label.removed` and `note.label.added` a `label_id`; `manual` an optional `on` of `"task"` (the default when absent) or `"note"`; `task.moved` a `project_id` and an optional `section_id`; `task.changed` a `fields` list of 1 to 7 distinct names from `due`, `deadline`, `start`, `project`, `section`, `priority` and `assignee`; `schedule` an `at` (`HH:MM`, whole minutes) and exactly one of `weekdays` (a non-empty list of 1 to 7, Monday first) or `month_days` (a non-empty list of distinct days from 1 to 31 and `"last"`); every other kind no further member. A `condition` SHALL be `null` or an object of at most one predicate per key from the closed set in "Conditions", each with values of the stated shape; for a note trigger (`note.created`, `note.edited`, `note.label.added`, or `manual` with `on: "note"`) only the `project` and `labels` predicates SHALL be accepted, read from the note's project and labels. A note trigger SHALL be accepted only with `steps`, never with `actions`, which act on tasks. `actions` SHALL be an object with at least one key from the closed set in "Actions" and no other key, with enumerations and bounds as stated there, or `null` when `steps` is a list. `steps` SHALL be `null` or a list valid by `routines` "Routine steps" and "Step types": known kinds, unique ids, references only to visible outputs, accepted types, at most 20 steps and 32 KB. The sync path checks shape only; the API additionally resolves every id (labels and projects exist and are not deleted, a section belongs to its project, a webhook belongs to the user, the project of a project action is not shared), the same for every id inside `steps`, and reports unavailable steps as warnings (`routines` "Step availability"). Anything else SHALL be refused as invalid and change nothing.

#### Scenario: Webhook trigger
- **WHEN** a client submits `trigger: {kind: "webhook"}`
- **THEN** the rule is saved; and `trigger: {kind: "webhook", on: "note"}` is rejected as invalid

#### Scenario: Unknown trigger kind
- **WHEN** a client submits `trigger: {kind: "task.starred"}`
- **THEN** the write is rejected as invalid and the rule is unchanged

#### Scenario: Schedule with no weekday
- **WHEN** a client submits `trigger: {kind: "schedule", at: "18:00", weekdays: []}` or `at: "6pm"`
- **THEN** the write is rejected as invalid

#### Scenario: Empty actions
- **WHEN** a client submits `actions: {}` or `actions: {colour: "red"}`
- **THEN** the write is rejected as invalid

#### Scenario: Days of the month
- **WHEN** a client submits `trigger: {kind: "schedule", at: "09:00", month_days: [1, 15]}` or `month_days: ["last"]`
- **THEN** the rule is saved; and `month_days: [0]`, `month_days: []`, `month_days: [1, 1]` or both `weekdays` and `month_days` are rejected as invalid

#### Scenario: Unknown label through the API
- **WHEN** a script PATCHes `actions: {add_labels: ["<deleted label id>"]}` on `/api/v1/rules/{id}`
- **THEN** the response is 400 `invalid_input` naming the id and nothing is written

#### Scenario: Project action on a shared project
- **WHEN** a script POSTs a rule whose actions move tasks into a project shared with other accounts
- **THEN** the response is 400 `invalid_input` saying rules act only on personal projects, and nothing is written

#### Scenario: Manual trigger
- **WHEN** a client submits `trigger: {kind: "manual"}`
- **THEN** the rule is saved and fires only when run by hand

#### Scenario: Neither actions nor steps
- **WHEN** a client submits a rule with `actions: null` and `steps: null`
- **THEN** the write is rejected as invalid

#### Scenario: Note trigger with a task condition
- **WHEN** a client submits `trigger: {kind: "note.created"}` with `condition: {priority: {in: [1]}}`
- **THEN** the write is rejected as invalid naming `condition.priority`

#### Scenario: Note trigger with actions
- **WHEN** a client submits `trigger: {kind: "note.label.added", label_id: "<todo>"}` with `actions: {priority: 1}` and `steps: null`
- **THEN** the write is rejected as invalid, saying a note trigger needs steps

#### Scenario: Manual on a note
- **WHEN** a client submits `trigger: {kind: "manual", on: "note"}` with valid steps, and an older client reads the routine
- **THEN** the routine is saved, and the older client lists it as "Made with a newer version" and leaves its trigger unchanged

#### Scenario: Task changed without fields
- **WHEN** a client submits `trigger: {kind: "task.changed"}`, `fields: []` or `fields: ["title"]`
- **THEN** the write is rejected as invalid and the rule is unchanged

### Requirement: Conditions
A condition SHALL be a set of predicates, all of which must hold: `project` (`{in: [ids], descendants?: bool}`, `{not_in: [ids], descendants?: bool}` or `"none"`), `section` (`{in: [ids]}`, `{not_in: [ids]}` or `"none"`), `labels` (`{any?: [ids], all?: [ids], none?: [ids]}`), `priority` (`{in: [1..4]}` or `{not_in: [1..4]}`), `due` (`"none"`, `"set"`, `"today"`, `"overdue"`, `{within_days: 0..365}`), `deadline` (`"none"`, `"set"`, `{within_days: 0..365}`), `start` (`"someday"`, `"deferred"`, `"none"`), `evening` (bool), `blocked` (bool: has at least one open blocker), `assignee` (`"me"`, `"none"`, `"anyone"`), `origin` (`{kind: ...}` from the origin kinds or `"none"`), `habit` (bool), `estimate` (`"none"`, `{min_minutes}`, `{max_minutes}`), `tracked` (`"none"`, `{min_minutes}`), `unchanged` (`{days: 1..365}`: none of the task's own fields changed in the last N days, read from the time of its newest winning field value; comments, time entries and attachments do not count). A `not_in` predicate SHALL hold when the task's value is none of the listed ones; a task without a project or section is in none of them, and `descendants` leaves out the listed projects' sub-projects as well. A predicate SHALL carry exactly one of `in` and `not_in`, with at least one entry. Lists SHALL hold at most 32 ids. Predicates SHALL read only fields and field times the server stores in plaintext for every account, so a condition evaluates the same for an encrypted account. "Today", "overdue", "within N days" and "deferred" SHALL use the user's time zone and day start. The device and the server SHALL evaluate a condition identically, pinned by shared test vectors, and the editor SHALL show how many open tasks match now, computed on the device. A condition is part of the rule's `condition` value: it is edited offline, applied on the device at once and converges as one whole value by last-writer-wins.

#### Scenario: Project with sub-projects
- **WHEN** a condition is `project: {in: ["<Work>"], descendants: true}` and a task sits in "Client A" under "Work"
- **THEN** the task matches on the device and on the server

#### Scenario: Project is not
- **WHEN** a condition is `project: {not_in: ["<Work>"], descendants: true}`
- **THEN** a task in "Home" and a task without a project match, and a task in "Client A" under "Work" does not, on the device and on the server

#### Scenario: No project
- **WHEN** a routine "When a task is created, if it has no project, move it to Triage" has the condition `project: "none"`
- **THEN** a task created without a project moves to Triage, and a task created in "Home" stays there

#### Scenario: Priority is not
- **WHEN** a condition is `priority: {not_in: [1, 2]}`
- **THEN** tasks of priority 3 and 4 match and tasks of priority 1 and 2 do not

#### Scenario: In and not_in together
- **WHEN** a client saves a condition `project: {in: ["a"], not_in: ["b"]}` through `PATCH /api/v1/rules/{id}`, or a `not_in` with no ids
- **THEN** the route answers 400 `invalid_input` naming `condition.project`, and nothing is written

#### Scenario: Within days respects the day start
- **WHEN** the user's day starts at 03:00, it is 01:30 on Tuesday, a task is due Monday, and a rule's condition is `due: "overdue"`
- **THEN** the task does not match yet, and matches from 03:00

#### Scenario: Vectors agree
- **WHEN** the shared vectors file is run by the Go matcher and the TypeScript matcher
- **THEN** every vector gives the same result on both sides, the `not_in` forms included

#### Scenario: Live count in the editor
- **WHEN** the user builds the condition "label errand, due within 3 days" in the editor on a device with eleven such open tasks
- **THEN** the editor reads "11 open tasks match now", from local data, offline as well

#### Scenario: Not changed for 30 days
- **WHEN** today is 2026-11-01, task A's newest field change was on 2026-09-20 and it got a comment on 2026-10-31, task B's newest field change was on 2026-10-25, and a condition is `unchanged: {days: 30}`
- **THEN** A matches and B does not, on the device and on the server, for an encrypted account as well

#### Scenario: A change resets it
- **WHEN** the user renames task A offline on 2026-11-01 and the device syncs
- **THEN** A no longer matches `unchanged: {days: 30}` on any device or on the server

### Requirement: Actions
`actions` SHALL carry at most one choice per key: `add_labels` and `remove_labels` (label ids), `priority` (1 to 4), `due` (`today`, `tomorrow`, `next-week`, `{in_days: 0..365}`, `clear`), `start` (`someday`, `clear`), `section` (`{project_id, section_id | null}`), `state` (`complete`, `reopen`), `deadline` (`{in_days: 0..365}`, `clear`), `assignee` (`me`, `clear`), `comment` (`{text}`, at most 2,000 characters), `notify` (`true`), `webhook` (`{webhook_id}`). Applying actions to a task SHALL plan the same field changes a user's own action plans (a completion of a recurring task rolls the series forward and completes the subtree; a date on a parked task un-parks it; `due: clear` ends a recurrence; a project change clears the section unless the chosen section belongs to the new project; labels are written whole from the current list; a reminder follows a moved due or deadline), written as one batch per task. A change the task already has SHALL not be written; a batch with nothing left SHALL be recorded as "already matched". Order: labels removed then added, priority, due, start, deadline, assignee, state, then project and section, then the comment, the notification and the webhook.

#### Scenario: Several changes, one batch
- **WHEN** a rule's actions are "add label errand, priority 2, due tomorrow" and it fires on a parked task
- **THEN** the task gets the label, priority 2, tomorrow's date, leaves Someday, and the task's history shows one version by the rule with the four changes

#### Scenario: Completing a recurring task
- **WHEN** a rule with `state: complete` fires on an occurrence of "every Monday"
- **THEN** the occurrence is completed and the next Monday's occurrence exists, as when the user ticks it

#### Scenario: Nothing to change
- **WHEN** a rule "priority 1" fires on a task that already has priority 1
- **THEN** no operation is written and the run log shows "already matched"

#### Scenario: Comment and notification
- **WHEN** a rule's actions are `comment: {text: "Picked up by the waiting rule"}, notify: true` and it fires
- **THEN** the task gets a comment with that text authored by the user and attributed to the rule, and the user gets an in-app notification naming the rule and the task

### Requirement: Event triggers
After a batch commits, the server SHALL derive rule events from the winning changes it contains, for the batch author's enabled rules only: `task.created` when a live task is created; `task.completed` and `task.reopened` on the completion field; `label.added` and `label.removed` when the named label enters or leaves the task's labels; `assigned.to_me` when the assignee becomes the author; `task.moved` when the task's project (and section, when the trigger names one) becomes the named one; `task.changed` once per batch that changes, on an existing task, at least one of the trigger's fields (`due`; `deadline`; `start`, covering the start and its time; `project`; `section`; `priority`; `assignee`), all of which are stored unencrypted for every account, so it fires the same for end-to-end encrypted accounts, and never for the batch that creates the task; `note.created` when a live standalone note is created; `note.label.added` when the named label enters a standalone note's labels; `note.edited` when a standalone note's title or text changes. `note.edited` SHALL fire once the note has had no winning change to its title or text for 5 minutes, keyed by (rule, note, the time of its last such change), so a burst of saves fires once and a later edit fires again; the wait SHALL be kept by the server's jobs so a restart neither loses nor repeats it, and a note moved to the Trash before the wait ends SHALL not fire it. A note created and then edited within the wait SHALL fire `note.created` at creation and `note.edited` once after the wait. A rule SHALL fire once per matching event when the task also matches the rule's condition at evaluation time, is live and, for every trigger but `task.completed`, open; a note trigger SHALL fire when the note is live and matches the condition at evaluation time. Events from a batch written by a rule SHALL never fire that same rule; a batch written by an import or its undo SHALL produce no rule events. Operations that lost under last-writer-wins SHALL produce no event. Edits made offline SHALL fire when the device syncs them.

#### Scenario: Label added on a phone
- **WHEN** the user adds the label waiting to a task on their phone and the phone syncs
- **THEN** the rule "Label waiting → move to Waiting" fires once, the task is in the Waiting section on every device after sync, and the rule's history lists the run with the task

#### Scenario: Condition fails at the time
- **WHEN** a rule "task created in Inbox with priority 1 → due today" exists and a priority 4 task is created in the Inbox
- **THEN** the rule does not fire and nothing is logged for it

#### Scenario: Import does not fire rules
- **WHEN** an import creates 500 tasks for a user with a `task.created` rule
- **THEN** the rule does not fire for them, and a task created by hand afterwards fires it

#### Scenario: Stale operation
- **WHEN** a device syncs a label change older than the one already stored
- **THEN** no rule event is produced

#### Scenario: Shared project edit by another member
- **WHEN** Bob completes a task in a project Alice shares with him, and Alice has a `task.completed` rule
- **THEN** Alice's rule does not fire, because rules fire for their author's own batches only

#### Scenario: Many saves, one event
- **WHEN** the user writes in the note "Journal" for 20 minutes, the device saving every few seconds, and stops at 10:20
- **THEN** a `note.edited` routine fires once, at about 10:25, and not while the user was writing

#### Scenario: Label on a note offline
- **WHEN** the user adds the label todo to a note offline and the phone syncs an hour later
- **THEN** the `note.label.added` routine fires once after the sync

#### Scenario: Import does not fire note triggers
- **WHEN** an import creates 40 notes for a user with a `note.created` routine
- **THEN** the routine does not fire for them

#### Scenario: Restart during the wait
- **WHEN** the server restarts two minutes after the last edit of a note watched by a `note.edited` routine
- **THEN** the routine fires once after the 5 minutes, and never twice

#### Scenario: Date set on a task under review
- **WHEN** a routine "When a task changes (date, project), if it has the label review → remove the label review" exists and the user sets a date on a task labelled review on their phone, offline, then syncs
- **THEN** after the sync the routine fires once, the label is removed on every device, and the run is listed with the task

#### Scenario: Several watched fields in one edit
- **WHEN** one batch changes both the date and the project of a task watched for date and project
- **THEN** the routine fires once

#### Scenario: Creation and other fields
- **WHEN** a task is created with a date and a project, or only its title or deadline changes
- **THEN** a routine watching date and project does not fire

#### Scenario: A routine's own change
- **WHEN** a routine watching priority sets a task's priority
- **THEN** its own batch does not fire it again

### Requirement: Time triggers
The server SHALL fire `due.reached` at a task's due time (09:00 in the user's time zone for a date-only due; a zoned due at its instant), `overdue` at the user's day start on the day after the due date, and `schedule` at the rule's time on its weekdays, or on its days of the month, in the user's time zone, each against a per-rule watermark kept on the server so that a restart, a slow pass or a missed minute fires each occurrence exactly once and never again. The user's time zone SHALL be the offset the user's devices last reported, UTC until then. A scheduled rule SHALL act on every open, live task matching its condition at that moment, at most 500 per firing; more SHALL be recorded as a partial run and the rest left for the next firing. A day of the month past the end of a month SHALL not fire in that month, `last` SHALL fire on the month's last day, and a schedule SHALL fire at most once a day. A due or overdue trigger whose task is completed, deleted or re-dated before the time SHALL not fire for the old date.

#### Scenario: Sunday evening sweep
- **WHEN** a rule is scheduled on Sunday at 18:00 with the condition "overdue" and the actions "due tomorrow", and at 18:00 on Sunday in the user's zone eleven open tasks are overdue
- **THEN** all eleven get Monday's date in one run and each task's history shows the rule

#### Scenario: Server down at the time
- **WHEN** the server is stopped from 17:50 to 18:20 on that Sunday
- **THEN** the rule fires once on the next pass after 18:20, and not again at 18:00 on Monday

#### Scenario: Due date moved before the time
- **WHEN** a `due.reached` rule exists and a task due today at 15:00 is moved to Friday at 14:00
- **THEN** nothing fires at 15:00 today and the rule fires on Friday at 15:00

#### Scenario: Overdue once per due date
- **WHEN** an `overdue` rule "add label slipped" exists and a task due Monday is not done by Tuesday's day start, is moved to Wednesday, and is still not done by Thursday's day start
- **THEN** the rule fires on Tuesday and again on Thursday, once each, and never twice for the same due date

#### Scenario: Large sweep is partial
- **WHEN** a scheduled rule matches 700 tasks
- **THEN** 500 are changed in that firing, the run is marked partial with the count, and the remaining 200 are handled by the next firing if they still match

#### Scenario: First and last of the month
- **WHEN** a scheduled rule has `month_days: [1, "last"]` at 09:00 and runs through February 2027
- **THEN** it fires on 1 February and 28 February at 09:00 in the user's zone, once each

#### Scenario: A day the month lacks
- **WHEN** a scheduled rule has `month_days: [31]`
- **THEN** it fires on 31 March and 31 May and not in April

### Requirement: Idempotent runs
Every run SHALL be keyed by (rule, task, occurrence): the committed batch for an event trigger, the due instant for `due.reached`, the due date for `overdue`, the scheduled minute for `schedule`. A key SHALL be recorded before the run's batch is written and SHALL make any later attempt with the same key a no-op, so a replayed event, a retried pass or two passes overlapping never apply a rule twice.

#### Scenario: Replayed event
- **WHEN** the worker restarts after writing a run's batch but before marking its event processed
- **THEN** the event is seen again, the key is found and nothing is written a second time

### Requirement: Loop protection
A rule SHALL never fire on a batch it wrote itself. A batch written by rule A MAY fire rule B; the chain depth of a run SHALL be one more than the depth of the batch that triggered it, starting at 1 for a user's batch, and a run at depth 4 or more SHALL not happen and SHALL be recorded as "stopped: too many rules in a row" on the rule that would have run.

#### Scenario: Two rules that undo each other
- **WHEN** rule A says "label x added → remove label x, add label y" and rule B says "label y added → remove label y, add label x", and the user adds label x
- **THEN** A runs (depth 2), B runs (depth 3), A is stopped at depth 4 with the reason in its log, and the task ends with label x; no further run happens

### Requirement: Limits and pauses
An account SHALL run at most 60 rule runs per minute and 2,000 per day (UTC), counted when a run applies changes; a run refused by a limit SHALL be recorded as "skipped: limit" and is not retried. A rule that is refused by the per-minute limit three times within an hour SHALL be paused by the server with the reason "runaway" shown on the Rules page, and the user SHALL be notified in app once; the user turns it back on. Each run SHALL change at most 500 tasks. These bounds SHALL be fixed and documented.

#### Scenario: Runaway rule paused
- **WHEN** a rule fires on more than 60 tasks per minute for several minutes
- **THEN** after its third refusal within the hour the rule is shown paused with "Paused: it ran too often", one notification tells the user, and turning the switch back on resumes it

### Requirement: Attribution and undo
A rule's batch SHALL carry device `rule:<rule-id>` and the author's account as its author; the task's history SHALL label it "Routine (<name>)", the activity log SHALL show it as its own event by the rule, and a value changed by a rule SHALL be restorable from the task's history like any other change, as an ordinary operation by the restoring device. A comment written by a rule SHALL have the user as its author and carry the rule's device. A whole run SHALL also be undoable at once (`routines` "Undo a run"). Rules SHALL never purge, never delete a task permanently and never change membership.

#### Scenario: Restore after a rule
- **WHEN** a rule moved a task's due date and the user opens the task's history
- **THEN** the version reads "Routine (Sunday sweep)" with the old and new dates, and "Restore this value" puts the old date back on every device after sync

### Requirement: Run log
The server SHALL keep, per rule, its most recent 100 runs for 30 days: the time, the trigger occurrence, the task, the outcome (`applied` with the field changes, `already_matched`, `skipped` with a reason, `stopped`, `failed` with the refusal reason, `partial` with counts), and the chain depth, and for routines the per-step records of `routines` "Run records per step"; runs that failed SHALL be kept for 90 days. `GET /api/v1/rules/{id}/runs` SHALL list them newest first; the Rules page SHALL show them in the rule's history and the rule's row SHALL show its last run time and its run count for the last 7 days. Task titles in the log SHALL be resolved on the device from local data, never stored in the log.

#### Scenario: History of a rule
- **WHEN** the user opens the history of "Sunday sweep" after two firings
- **THEN** two runs are listed with their times, each expandable to the tasks it changed with their titles, and a task deleted since is shown by its id with "Deleted task"

#### Scenario: Runs route requires authentication
- **WHEN** a request without credentials asks for `/api/v1/rules/{id}/runs`
- **THEN** the response is 401 `unauthorized`

#### Scenario: Another user's rule
- **WHEN** a user requests the runs of a rule id that belongs to another account
- **THEN** the response is 404 `not_found`

### Requirement: Switches
The owner SHALL be able to turn automations off for the server in Settings → Server (`automations.enabled`, default on), with the optional environment variable `OPENTODO_AUTOMATIONS=off|on` overriding it and making the setting read-only; while off, no rule runs, events are not queued, and the Rules page says so. Each user SHALL be able to pause all their rules at once from the Rules page (`PUT /api/v1/me/rules/paused`), which is server state, not an operation. Each rule has its own `enabled` flag. On a demo instance nothing SHALL run and the rules routes SHALL be refused.

#### Scenario: Owner turns automations off
- **WHEN** the owner turns automations off and a user's rule would have fired
- **THEN** nothing is queued or written, the user's Rules page reads "Automations are off on this server", and turning them back on does not fire the missed events

#### Scenario: Variable wins
- **WHEN** the server runs with `OPENTODO_AUTOMATIONS=off`
- **THEN** the Server page shows the switch off and read-only, naming the variable, and `PUT /api/v1/settings/automations` answers 409 `set_by_environment`

#### Scenario: Invalid variable
- **WHEN** the server starts with `OPENTODO_AUTOMATIONS=sometimes`
- **THEN** it exits with an error naming the variable and the accepted values

#### Scenario: Member cannot change the policy
- **WHEN** a member calls `PUT /api/v1/settings/automations`
- **THEN** the response is 403 `forbidden`

#### Scenario: Demo
- **WHEN** a sandbox on a demo instance calls any `/api/v1/rules` route
- **THEN** the response is 403 `demo_restricted` and no engine runs for the sandbox

### Requirement: Rules routes
`GET|POST /api/v1/rules`, `GET|PATCH|DELETE /api/v1/rules/{id}` SHALL follow the collection conventions (authentication required, soft delete, write-through to the operation log, unknown fields rejected, `read` tokens on reads only, `agent` tokens refused on writes). `POST /api/v1/rules/{id}/test` with `{task_id}` SHALL evaluate the rule's condition against that task and return the planned changes without writing anything. `POST /api/v1/rules/test`, `POST /api/v1/rules/{id}/run`, `GET /api/v1/rules/{id}/runs/{run}`, `POST /api/v1/rules/{id}/runs/{run}/undo`, `GET /api/v1/me/rules/runs` and `GET /api/v1/me/rules/catalogue` SHALL be added as `routines` states, with the same authentication, `read` and `agent` token rules and demo refusal. Every rule representation SHALL carry `trigger`, `condition` (`null` when unset), `actions`, `steps` (`null` when unset) and `paused_reason` (`null`, or `runaway`). The export SHALL include a `rules` array with deleted rules, and the own-format import SHALL restore rules with their ids re-mapped.

#### Scenario: Create a rule through the API
- **WHEN** a script POSTs `{"name":"Waiting","trigger":{"kind":"label.added","label_id":"<waiting>"},"actions":{"section":{"project_id":"<Work>","section_id":"<Waiting>"}}}` with a `full` bearer token
- **THEN** the response is 201 with the rule, `enabled: true`, `condition: null`, `steps: null` and `paused_reason: null`, and devices list it after their next sync

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials lists or creates rules
- **THEN** the response is 401 `unauthorized`

#### Scenario: Agent token
- **WHEN** an `agent` token POSTs a rule
- **THEN** the response is 403 `insufficient_scope` and nothing is written

#### Scenario: Dry run
- **WHEN** a script POSTs `{"task_id":"<id>"}` to `/api/v1/rules/{id}/test` for a task that matches the condition
- **THEN** the response is 200 with `matches: true` and the planned field changes, and the task's history shows nothing new

#### Scenario: Export and re-import
- **WHEN** a user exports, deletes a rule, and imports the export
- **THEN** the rule is back with its trigger, condition and actions pointing at the re-mapped labels, projects and sections

#### Scenario: Create a routine through the API
- **WHEN** a script POSTs a rule with `trigger: {kind: "manual"}`, `actions: null` and three valid steps with a `full` bearer token
- **THEN** the response is 201 with the routine and its `steps`, and devices list it after their next sync

### Requirement: Rules page
The app SHALL have a Routines page at `/routines` (`/rules` redirecting to it), listed in the sidebar's More group in every "How you work" mode and reachable through the command palette ("Go to Routines", "New routine", "Run routine…"), using the page template (title "Routines", actions New routine and Help, an overflow menu with Pause all routines) and a Runs tab with all runs (`routines` "Routine history and all runs"). It SHALL list the user's routines by position with a switch, a one-line summary of trigger, condition and actions or steps, the last run time and the 7-day run count, a paused reason when set, the number of steps not available, a Run now button, and a menu with Edit, Duplicate, Run now, Test, History, Move up, Move down and Delete (confirmed in a dialog). It SHALL render from local data offline; the run history and the live counts need the server and SHALL say so when offline. The page SHALL work with the keyboard throughout.

#### Scenario: Reading the list
- **WHEN** a user with three rules opens Rules
- **THEN** each row reads like "When a task gets the label waiting · if in Work → Move to Waiting, priority 3 · last ran 2 hours ago · 14 runs this week", with its switch, and `Enter` opens the editor

#### Scenario: Offline
- **WHEN** the page is opened without a connection
- **THEN** the rules are listed and editable, the history and counts show "Needs a connection", and a saved edit syncs later

#### Scenario: A routine's row
- **WHEN** a user's routine "Groceries" has three steps
- **THEN** its row reads "Every Friday at 17:00 → get the note of Groceries, split into lines, create tasks in Errands · last ran Friday · 1 run this week" with Run now and its switch

#### Scenario: Old address
- **WHEN** the user opens `/rules` from a bookmark
- **THEN** the Routines page opens at `/routines`

### Requirement: Rule editor
The editor of a routine SHALL be the sentence-card editor of `routines` "Sentence-card editor"; its When card and its Change tasks card SHALL hold the controls of the former rule dialog: a name; a trigger chooser with the fields its kind needs (a label picker, a project and section picker, a time and weekday picker); condition rows added from a menu, one per predicate, each with the picker its kind needs; the action controls of the board rule editor extended with deadline, assignee, comment, notification and webhook; a live "n open tasks match now" line computed on the device; and Save in the editor's header. Unavailable choices SHALL be disabled with a reason (the comment action for an encrypted account, shared projects in the project action, the webhook action without a webhook). Save SHALL write the rule as operations and work offline.

#### Scenario: Build a rule
- **WHEN** the user chooses "a task gets the label" waiting, adds the condition "in project Work (with sub-projects)", sets the action "section Waiting of Work", and saves
- **THEN** the Rules page lists "When a task gets the label waiting · if in Work → Move to Waiting", on every device after sync

#### Scenario: Encrypted account
- **WHEN** a user of an encrypted account opens the actions menu
- **THEN** "Add a comment" is disabled with "Not available for encrypted accounts", and the other actions work

### Requirement: Rule notifications
The server SHALL deliver in-app notifications: "rule fired" when a rule with the `notify` action applies changes (naming the rule and the task), "rule paused" when the server pauses a rule, and the routine kinds `routine_failed` and `routine_proposal` of `routine-inbox` "Routine notifications in the bell". They SHALL be listed and marked read through the notification routes like other kinds, and SHALL not contact any external service.

#### Scenario: Notification arrives
- **WHEN** a rule with `notify` fires on "Call the plumber"
- **THEN** the user sees an unread notification "Sunday sweep changed Call the plumber" that opens the task

### Requirement: CLI commands
`ot rules list` SHALL list the user's rules with their switch and summary, `ot rules enable|disable <id>` SHALL flip the switch through `PATCH /api/v1/rules/{id}`, and `ot rules runs <id>` SHALL list the run log, each with `--json` output described by `ot schema`; these SHALL stay as aliases of `ot routine` (`routines` "Routine CLI"). A `read` token SHALL be refused on `enable` and `disable` with exit code 5.

#### Scenario: List rules
- **WHEN** the user runs `ot rules list --json`
- **THEN** the output is the versioned rule list with `trigger`, `condition`, `actions`, `enabled` and `paused_reason`

### Requirement: Rules contact nothing new
Rules SHALL make no outbound request of their own: a `webhook` action or Send a webhook step queues a delivery to one of the user's existing webhooks under the webhook rules, a Notify me step reaches the user's own delivery channels under their rules, an email step sends through the owner's configured SMTP server to the account's own verified address or a shared project's members under the mail rules, and nothing else leaves the server.

#### Scenario: Network audit
- **WHEN** a user's rules run for a day on a server with no webhook configured
- **THEN** the server makes no outbound request on their account

### Requirement: Older clients and the not_in forms
A value using `not_in` SHALL never make an older client act on more tasks than the condition names. An older server refuses it, so the rule is left out and never runs. An older device's matcher fails on it or does not match, so its device run fails and writes nothing. No `not_in` form SHALL be written as a flag on an `in` form, which an older client would read as its opposite.

#### Scenario: A stale device meets "is not"
- **WHEN** a device of a release before this change, still open on an encrypted account, is sent a device run of a routine whose condition is `priority: {not_in: [1]}`
- **THEN** the device's plan fails, nothing is written, and the run waits for another device or ends as the waiting rule says

### Requirement: Close as Won't do from a rule
A rule's or a routine's Status change, and a board column's on-drop rule, SHALL offer Won't do (`"wont-do"`) beside Complete and Reopen. It SHALL close an open task as Won't do exactly as the app does (OpenSpec `wont-do`): completed and skipped, with its open subtasks unless the person keeps them open; on a repeating task it SHALL skip the current occurrence and keep the series open. It SHALL leave a closed task as it is. Reopen SHALL bring a task closed as Won't do back open and no longer skipped. The server and the device planners SHALL agree on the shared plan fixture.

#### Scenario: Mirror a closed issue
- **WHEN** a routine runs "When the label wontfix is added, change the task: Status Won't do" on an open task with an open subtask
- **THEN** both are closed as Won't do and listed apart in Completed, never counted as done

#### Scenario: A repeating task
- **WHEN** the same routine runs on a task that repeats every Monday
- **THEN** this Monday's occurrence is recorded as skipped and the task stays open, due next Monday
