## ADDED Requirements

### Requirement: Archive a section
The menu of a project's section (its heading, its board column and the command palette) SHALL offer "Archive section" for a section that is not archived and "Unarchive" for one that is, to whoever may edit the project's sections; an Inbox section SHALL offer neither. Archiving SHALL write the section's `archived_at` to the time of archiving and Unarchive SHALL write null, each as one operation with Undo that works offline and converges like any other field; neither SHALL write any task. An archived section and the top-level tasks in it, with their subtasks, SHALL leave the project's list under every grouping and the project's board, and the list SHALL end with a group "Archived sections" counting the archived sections, folded by default and opened per device. Open, it SHALL show each archived section with its heading, menu and tasks. The tasks SHALL otherwise be unchanged: Today, Upcoming, search, reminders, feeds and every list that is not the project's list or board SHALL show them as before.

#### Scenario: Archive a finished section
- **WHEN** the user chooses "Archive section" in the menu of "Old stuff", which holds the task "Fence"
- **THEN** "Old stuff" and "Fence" leave the list and the board of the project, the list ends with a folded "Archived sections" group counting 1, and the change reaches other devices after sync

#### Scenario: Look inside and bring it back
- **WHEN** the user opens "Archived sections" and chooses "Unarchive" in the menu of "Old stuff"
- **THEN** "Old stuff" is shown with "Fence" under the group, then returns among the project's sections, and the group goes when no section is archived

#### Scenario: Tasks unchanged
- **WHEN** "Fence", due today, is in the archived section "Old stuff"
- **THEN** Today still lists "Fence", and no operation was written to it
