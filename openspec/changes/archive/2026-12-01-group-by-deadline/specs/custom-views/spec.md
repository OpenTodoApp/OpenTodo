## MODIFIED Requirements

### Requirement: Grouping and sort options
A list view SHALL group its results by project, due date, deadline, priority, label or none, and sort within groups by due date, priority, position, created time, deadline, title or a sortable Number or Date custom field, ascending or descending, as stored on the view; under a deadline sort or a custom-field sort, tasks without a value SHALL come last in either direction. A custom-field sort SHALL be stored as `field:<definition-id>` and resolve the selected definition's decrypted name on the device, then match live definitions case-insensitively among each task's applicable fields, including inherited parent-project fields. Definition IDs are non-content metadata, so the operation log SHALL NOT contain the field name. Renaming the selected definition SHALL keep the sort attached to its ID; a deleted or unavailable definition SHALL use the default order while retaining the ID. Equal custom-field values SHALL fall back to due date, priority, position and task id in that order. Defaults SHALL be grouping by project and sort by due date ascending with undated tasks last. Options SHALL be changeable from the view's display panel with the keyboard; sort direction is under More options. The New view page SHALL group and sort the same way, so a saved view shows what was seen before saving.

Grouping by due date SHALL show Earlier (before today), Today, Tomorrow, each later date and No date. Grouping by deadline SHALL show the same groups by each task's deadline, Earlier holding the deadlines before today (OpenSpec `task-list-presentation` "Words for tasks that are late"), and **No deadline** last; today SHALL be the user's logical today, which begins at their day start (OpenSpec `date-time-preferences`), and a task's due date SHALL play no part in it. The grouping SHALL be stored as the view's `group_by` `deadline`, written as an operation that works offline and converges per field by last-writer-wins; a client that does not know it SHALL show the view grouped by project without rewriting it. `/api/v1/views` SHALL accept `"group_by":"deadline"` on create and patch with the same authentication and error rules as every other option, and the export SHALL carry it unchanged. On the Board layout each deadline group SHALL be a column. A drag between deadline groups SHALL change the task's place in the view's own order and never its deadline, as between due-date groups.

#### Scenario: Sort by a custom Number field
- **WHEN** the user orders "Work tomorrow" by the Number field "WSJF", descending
- **THEN** each group shows tasks with the greatest WSJF value first and tasks without a value last

#### Scenario: Sort by a custom Date field
- **WHEN** the user orders "Work tomorrow" by the Date field "Review date", ascending
- **THEN** each group shows the earliest review date first and tasks without a value last

#### Scenario: Equal field values use the default order
- **WHEN** two tasks have the same value for the selected custom field
- **THEN** they are ordered by due date, then priority, then position and task id

#### Scenario: Group by due date
- **WHEN** the user sets grouping to due date on "Work tomorrow"
- **THEN** results are shown under "Earlier", "Today" and "Tomorrow" headings in that order

#### Scenario: Sort by priority descending within groups
- **WHEN** sort is set to priority with descending direction
- **THEN** within each group priority-1 tasks come first and priority-4 last

#### Scenario: Same order before and after saving
- **WHEN** the user groups the New view page's results by priority and orders them by title, then saves the view
- **THEN** the saved view shows the same groups in the same order

#### Scenario: Sort by deadline
- **WHEN** the user orders "Work tomorrow" by deadline
- **THEN** tasks with the nearest deadline come first and tasks without a deadline last

#### Scenario: Manual order after saving
- **WHEN** the user saves a view from the New view page and then chooses Order by Manual order on it
- **THEN** the view lists its tasks by their positions until the user moves one, after which the moved order is kept on the view

#### Scenario: Group by deadline
- **WHEN** today is 10 October and "Work" holds tasks with deadlines on 8, 10 and 11 October and one without a deadline, and the user sets grouping to deadline
- **THEN** results are shown under "Earlier", "Today", "Tomorrow" and "No deadline", in that order, whatever their due dates

#### Scenario: Deadline grouping after midnight
- **WHEN** the day starts at 04:00, it is 01:30 on 11 October and a task's deadline is 10 October
- **THEN** the task is under "Today", not "Earlier"

#### Scenario: Older client
- **WHEN** a view grouped by deadline syncs to a device whose client does not offer the grouping, and that device renames the view
- **THEN** that device shows the view grouped by project, and every device keeps the view's grouping by deadline after sync

#### Scenario: Grouping by deadline over the API
- **WHEN** a script PATCHes `{"group_by":"deadline"}` on a view with a bearer token, and then `{"group_by":"deadlines"}`
- **THEN** the first response is 200 with the view grouped by deadline, the second is 400 naming `view.group_by`, and a request without a token is 401
