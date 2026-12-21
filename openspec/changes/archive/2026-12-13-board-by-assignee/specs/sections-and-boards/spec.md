## ADDED Requirements

### Requirement: Board columns by assignee
On the board of a project shared with at least one other person, the project menu SHALL offer **Columns** with **Sections** and **Assignee** (and **Request status** on a desk). By assignee the board SHALL show an **Unassigned** column first, then one column per member of the project in the membership's order, named by the member's name or else email, each holding the open top-level cards the section columns would hold, in the same order; a task assigned to someone who is no longer a member SHALL be under Unassigned. Dropping a card, or the bulk selection it is part of, on a member's column, or moving it there with `Shift+→`/`Shift+←`, SHALL assign the task to that member, and on Unassigned SHALL remove its assignee, as one step with Undo named like the assignee picker's ("Assigned to Ana", "Unassigned"); a task whose project the member may not be assigned in SHALL be left unchanged. Assignee columns SHALL have no quick add, SHALL NOT fold and SHALL offer no Add section. The Completed column SHALL end the board as with sections. The choice SHALL be kept per project on the device, never synced; on a project that is no longer shared with others it SHALL read as Sections. The write is the task's `assignee_id`, an operation that works offline and converges by last-writer-wins.

#### Scenario: A family board by person
- **WHEN** a project shared by Me, Ana and Bo shows its board by Assignee, and the user drags "Bins" from Unassigned to Ana's column
- **THEN** "Bins" is assigned to Ana, the toast says "Assigned to Ana" with Undo, and Ana's column shows the card on every device after sync

#### Scenario: Unassign
- **WHEN** the user selects a card in Ana's column and moves it with `Shift+←` until it is in Unassigned
- **THEN** the task has no assignee

#### Scenario: Not offered on an unshared project
- **WHEN** the user opens the menu of a board of a project only they belong to
- **THEN** there is no Columns choice, and the board's columns are its sections
