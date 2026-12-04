# Spec Delta

## MODIFIED Requirements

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
