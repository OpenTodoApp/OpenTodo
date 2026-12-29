## ADDED Requirements

### Requirement: Default reminders on imported tasks
A task the importer creates from another app's file SHALL get the importing person's default reminder by the rule of "Default reminder when a task gets a due date": when it has a due date, its source gave it no relative reminder, and it is neither completed nor a habit. The firing time SHALL be computed in the time zone chosen for the import. A default reminder whose firing time lies before the import SHALL be created with `dismissed_at` set to the import time, so no notification is sent for it. A task from an OpenTodo export SHALL keep only the reminders of its file. The reminder SHALL be written as operations of the import, reach every device by sync and converge like any reminder, and undoing the import SHALL remove it.

#### Scenario: Dated task from Todoist
- **WHEN** "Tasks with a time" is "30 minutes before" and a Todoist task due 2030-03-04 at 10:00 with no reminder is imported in Europe/Berlin
- **THEN** the task has one relative reminder with `offset_minutes` -30 that fires at 09:30 Berlin time on that day

#### Scenario: Overdue task
- **WHEN** a task due on a past date is imported while a default for tasks with a date is set
- **THEN** its default reminder is created dismissed and no notification is sent

#### Scenario: Source reminder kept alone
- **WHEN** an imported task carries a reminder 5 minutes before its due time
- **THEN** it has only that reminder

#### Scenario: No default set
- **WHEN** the person has no default reminder and imports dated tasks
- **THEN** only the reminders of the file are created

### Requirement: Default reminders for a past import
`POST /api/v1/import/jobs/{id}/reminders` SHALL give the person's default reminder to each task that one of the caller's finished imports created and that is live, open, not a habit, has a due date and has never had a reminder, live or deleted, computed in the time zone of that import, with a firing time already past created dismissed. It SHALL answer `{tasks}`, the number of tasks that got one, write through the operation log, record the reminders with the import so undoing it removes them, and add none when called again. It SHALL need a signed-in session or token (401 without), answer 404 for an unknown job or another account's job and 409 while the caller runs another import or undo, and be refused on the public demo. Settings → Import → Past imports SHALL offer **Add reminders** on a finished import that created tasks while a default reminder is set, behind a confirmation, and say how many tasks got one. The action needs the server; the reminders reach the person's devices by sync.

#### Scenario: Tasks imported before the fix
- **WHEN** a Todoist import created dated tasks with no reminder and the person, with a default set, chooses Add reminders on it
- **THEN** each open dated task of that import gets the default reminder, the ones due in the past dismissed, and the screen says how many

#### Scenario: Reminder removed on purpose
- **WHEN** the person deleted the reminder of an imported task and then chooses Add reminders on its import
- **THEN** that task stays without a reminder

#### Scenario: Twice
- **WHEN** Add reminders runs a second time on the same import
- **THEN** it adds no reminder and answers `{tasks: 0}`

#### Scenario: Another account's import
- **WHEN** a signed-in person calls the route with the id of another account's import
- **THEN** it is refused with 404 `not_found` and nothing is written

#### Scenario: Unauthenticated request
- **WHEN** a request without a session or token calls `POST /api/v1/import/jobs/{id}/reminders`
- **THEN** it is refused with 401 and nothing is written
