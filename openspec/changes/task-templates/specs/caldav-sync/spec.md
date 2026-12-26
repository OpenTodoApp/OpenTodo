## ADDED Requirements

### Requirement: Templated tasks are in no calendar
A templated task (`task-templates` "A task can be a template") SHALL be in no calendar collection, whatever its completion and for every app password, event mode included: it SHALL NOT be listed by PROPFIND, calendar-query, calendar-multiget or sync-collection, and its resource SHALL answer as the resource of a task in the Trash does: 404 to GET and DELETE, and 412 to a PUT with `If-Match`.

When a task becomes a template, every task of its tree SHALL leave its calendar: the calendar's CTag and sync token SHALL change, and a sync-collection report with an older token SHALL report each of them as removed (404), although only the top task's field changed; the same holds for the subtasks of a task moved into or out of a template. When it stops being a template, the tasks SHALL be listed again under the resource names and UIDs they had, and a sync-collection report with an older token SHALL report each of them as changed.

A PUT without `If-Match` at the resource name of a templated task, or carrying its UID, SHALL create a new ordinary task under a new id in the calendar it is put into and SHALL never change the template. A VTODO whose `RELATED-TO` names a templated task as its parent SHALL be created without a parent, and a `DEPENDS-ON` relation that names one SHALL NOT become a blocker; both lines SHALL be kept as client data and served back, so a calendar app adds nothing to a template. A templated blocker of an ordinary task SHALL NOT be served as a `DEPENDS-ON` line and SHALL be kept in `blocked_by` when the client writes the task, as for a blocker outside an app password's scope. Nothing is written by this rule: it reads the server's materialised state, so offline devices are unaffected and there is nothing to converge.

#### Scenario: A synced task becomes a template
- **WHEN** a calendar app has synced "Packing list" and its twelve subtasks, a device makes "Packing list" a template, and the app sends a sync-collection report with its token
- **THEN** the report lists the thirteen resources as removed with a new token, and a GET of any of them answers 404

#### Scenario: A pending edit from the calendar app
- **WHEN** the app then sends a change it made offline to one of those subtasks, with `If-Match` and the ETag it held
- **THEN** the response is 412, no operation is written and the template is unchanged

#### Scenario: A write to the old address without a condition
- **WHEN** a client PUTs a VTODO with the UID of a templated task and no `If-Match`
- **THEN** the response is 201, a new ordinary task with a new id exists in that calendar, and the template is unchanged

#### Scenario: A subtask added from a calendar app
- **WHEN** a client PUTs a new VTODO whose `RELATED-TO` names a templated task
- **THEN** the task is created at the top level of that calendar, the `RELATED-TO` line is served back unchanged, and the template has no new step

#### Scenario: Stop using as template
- **WHEN** the user chooses Stop using as template on "Packing list" and the app syncs with the token it got when the tasks left
- **THEN** the report lists the thirteen resources as changed, under the names and UIDs they had before
