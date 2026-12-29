## ADDED Requirements

### Requirement: Task menus offer only what applies
A task's row menu and its "…" menu on the panel and the page SHALL NOT offer an item of a feature that is switched off for the task's workspace: Start tracking, Stop tracking and Time entries without Time tracking, and Focus on this task without Focus. Assign SHALL NOT be offered in the row menu when none of the tasks is in a shared project; when some are and they are not all in one shared project, it SHALL stay disabled with its reason. For one parked task the person may edit, the row menu SHALL offer **Bring back from Someday**, with the `N` shortcut shown, which clears the start in one step with Undo. In the When editor's Start choices, picking Someday while the task is parked SHALL bring it back the same way. `N` and the command palette's "Bring back … from Someday" SHALL write the same step with Undo. These are local writes, applied at once and offline, that sync and converge per field like any edit of the start.

#### Scenario: Time tracking off
- **WHEN** Time tracking is off and the person opens a task's "…" menu
- **THEN** neither Start tracking nor Time entries is in it

#### Scenario: Nothing shared
- **WHEN** a person with no shared project right-clicks a task
- **THEN** the menu has no Assign item

#### Scenario: One click back from Someday
- **WHEN** the person opens the row menu of a parked task and chooses Bring back from Someday
- **THEN** the task leaves Someday, and the toast offers Undo, which parks it again
