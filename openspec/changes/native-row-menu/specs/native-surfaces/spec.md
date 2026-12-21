## ADDED Requirements

### Requirement: A native row's hold menu offers the web row's actions
With Native screens on, a hold on a row in a native Today, Upcoming, Inbox, project or label SHALL offer, in this order: Complete, Schedule…, Today unless the task is due today, Tomorrow unless it is due tomorrow, the three priorities, Move up and Move down where the list reorders that row by a drag, Move to project…, More actions… and Delete; a completed row SHALL offer Reopen, More actions… and Delete. More actions… SHALL open the web row's own menu for that task over the native list, with every item the web row's menu has. Move up and Move down SHALL write the order a drag writes in that list, and at the edge of the row's section SHALL change nothing and say so. Every action SHALL be an intent the web app applies through its own operations with Undo.

#### Scenario: Move up without dragging
- **WHEN** the person holds "Call the bank", the second task of today in the native Upcoming, and chooses Move up
- **THEN** it becomes the first task of today, Today shows it first too, and Undo puts it back

#### Scenario: The full menu
- **WHEN** the person holds a row in the native Inbox and chooses More actions…, then Labels
- **THEN** the web row's menu opens over the list and its label picker labels the task

#### Scenario: At the edge
- **WHEN** the person chooses Move up on the first task of a project section
- **THEN** nothing moves and the app says the task is at the edge of its section

#### Scenario: Today for a task due today
- **WHEN** the person holds a task already due today
- **THEN** the menu has Tomorrow and no Today
