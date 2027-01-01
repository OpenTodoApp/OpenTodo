# project-organization Specification

## Purpose
Defines projects as the containers tasks live in, the Inbox as the default container, and the views that organise tasks by project.

## Requirements

### Requirement: Project fields
A project SHALL have a name, a colour, a sort position, an archived flag, an optional parent project, creation time, optional deletion time, a note held as a Markdown `description` with its mergeable `notes_doc` document (see `project-notes`), an additive `workspace_id` naming the workspace it belongs to (absent or null means the account's default workspace), and the additive booleans `reusable` and `aisles` of the reusable-list mode (OpenSpec `reusable-lists`; absent means `false`, and `aisles` reads as `false` while `reusable` is `false`), written and synced as an ordinary operation that converges by last-writer-wins. A sub-project SHALL belong to the workspace of its parent; a parent in another workspace SHALL be treated as missing (the project shows at the top level of its own workspace).

#### Scenario: Create a project
- **WHEN** the user creates a project with a name
- **THEN** it appears in the sidebar immediately as a top-level project of the current workspace with an assigned colour and an empty note, and opens as the current view

#### Scenario: Project synced before the note existed
- **WHEN** a device holds a project row received before the note fields existed
- **THEN** the project reads as having an empty note, and no operation is written until someone edits it

#### Scenario: Project synced before workspaces existed
- **WHEN** a device holds a project row received before the `workspace_id` field existed
- **THEN** the project reads as belonging to the default workspace, and no operation is written

#### Scenario: Parent in another workspace
- **WHEN** a project's `parent_id` names a project of another workspace
- **THEN** the project is shown at the top level of its own workspace until the parent is in the same workspace, and no data is changed

#### Scenario: Project synced before reusable lists existed
- **WHEN** a device holds a project row received before the `reusable` and `aisles` fields existed
- **THEN** the project reads as an ordinary project, and no operation is written

### Requirement: Sub-projects through the parent reference
A project whose parent is unset SHALL be a top-level project; a project whose parent is set SHALL be a sub-project of that parent, to any depth. A new project SHALL start at the top level and SHALL be nested only when the user chooses a parent in the create form; the project on screen SHALL NOT be taken as its parent. The parent reference SHALL be stored and synced as the existing `parent_id` field, so edits made offline are applied locally at once and converge under per-field last-writer-wins.

#### Scenario: Create a sub-project
- **WHEN** the user chooses a parent in the create form
- **THEN** the new project appears nested under that parent in the sidebar, with the parent expanded so it is visible

#### Scenario: New projects in a row
- **WHEN** the user creates a project from the sidebar while another project is on screen, and then another one right after
- **THEN** both new projects are top-level

#### Scenario: Parent referencing a missing project
- **WHEN** a project's parent refers to a project this device has not received, or that is deleted
- **THEN** the project is shown at the top level until the parent arrives or is restored, and no data is changed

### Requirement: Inbox is the default container
A task SHALL be an Inbox task while it is open, not deleted, has no project, is not scheduled, and no task above it (its parent, that parent's parent and so on) has a project or is scheduled: a subtask is part of its parent's plan and follows it out of the Inbox. Whether such a parent is open, completed or deleted SHALL NOT matter; a parent the device or server does not know ends the check. An Inbox task belongs to the Inbox of its workspace: the workspace its `workspace_id` names, or the default workspace when the field is absent. A task SHALL be scheduled when it has a do-on date (`due`), a start date (`start` set to a date), is parked in Someday (`start` set to `someday`) or has a time sector (`sector` not empty, OpenSpec `time-sectors`). A deadline, a reminder, a repeat rule without a do-on date, a label or an assignee SHALL NOT make a task scheduled. Membership SHALL be computed on every device from the task's own fields, with no operation written, so it works offline and changes exactly when those fields converge. Every place that lists or counts the Inbox (the Inbox view and its counts, the Process control and the triage queue, the weekly review, the Daily check, the Open Loops pulse, the command-line client, the assistant tools and resources) SHALL use this one rule. Every workspace SHALL have an Inbox that always exists and SHALL not be deletable or renamable. The Inbox view, its counts and the process flow SHALL show the current workspace's Inbox only.

#### Scenario: Task without project
- **WHEN** a task is created outside any project view or its project is cleared
- **THEN** it is listed in the Inbox of the current workspace, carrying that workspace's id

#### Scenario: Subtask of a scheduled parent
- **WHEN** a task without a project has a do-on date and two subtasks without a project or any date
- **THEN** neither the task nor its subtasks are in the Inbox or its count, and when the parent's date is removed all three are back in the Inbox

#### Scenario: Scheduling takes a task out of the Inbox
- **WHEN** an Inbox task without a project is given the do-on date Friday
- **THEN** it leaves the Inbox and its count on every device once the date syncs, it is listed in Upcoming under Friday, and no other field is written

#### Scenario: Clearing the date brings it back
- **WHEN** the user removes the do-on date of a task without a project and without a start
- **THEN** the task is listed in the Inbox again, at its manual position

#### Scenario: A deadline alone does not schedule
- **WHEN** a task without a project has only the deadline 2026-11-06
- **THEN** it stays in the Inbox, and it also appears in Today and Upcoming as the deadlines capability defines

#### Scenario: Concurrent edits converge
- **WHEN** device A gives an Inbox task the start next Monday while device B, offline, moves it into "Home", and both sync
- **THEN** every device shows the task in "Home" starting next Monday and not in the Inbox, because membership follows the converged fields

#### Scenario: Someday is a decision
- **WHEN** the user parks a task without a project in Someday
- **THEN** it leaves the Inbox and is listed in the Someday view

#### Scenario: Project cleared keeps the workspace
- **WHEN** a task in "Website" of "Work" has its project cleared from a device in Work
- **THEN** it is listed in Work's Inbox, not in the default workspace's

#### Scenario: Two Inboxes stay apart
- **WHEN** "Personal" has 3 Inbox tasks and "Work" has 5
- **THEN** the sidebar in Personal reads "Inbox 3", the switcher lists "Work · Inbox 5", and neither view lists the other's tasks

#### Scenario: A time sector is a decision
- **WHEN** an Inbox task without a project is set to This week
- **THEN** it leaves the Inbox and its count on every device once the sector syncs, the command-line client and the assistant tools no longer count it in the Inbox, and clearing the sector brings it back

### Requirement: Rename and recolour
The user SHALL be able to rename a project and choose its colour from a palette.

#### Scenario: Rename
- **WHEN** the user edits the project title and confirms
- **THEN** the new name is shown everywhere the project is referenced, including task rows in other views

### Requirement: Archive a project
Archiving SHALL hide a project from the sidebar without deleting it or its tasks. Its tasks SHALL keep their project reference. Archiving a project SHALL also archive every descendant project, recorded as one archive operation per project so the result converges on every device. Unarchiving a project SHALL unarchive it alone; its descendants SHALL stay archived until unarchived individually. Archiving works offline.

#### Scenario: Archive
- **WHEN** the user archives a project
- **THEN** the project leaves the sidebar, the view returns to the Inbox, and the project's tasks are no longer shown in open views

#### Scenario: Archive cascades to sub-projects
- **WHEN** the user archives a project that has two sub-projects, one of which has its own sub-project
- **THEN** all four projects are archived and leave the sidebar together

#### Scenario: Concurrent archive and move
- **WHEN** device A archives a parent offline while device B moves one of its sub-projects to the top level offline, and both sync
- **THEN** every device shows the moved project archived at the top level if A's archive operation for it is newer, and unarchived at the top level otherwise, with identical results on all devices

### Requirement: Delete a project
Deleting a project SHALL soft-delete it. Its tasks SHALL keep their project reference and stay hidden from every view except the Trash until the project is restored. Its direct sub-projects SHALL move to the deleted project's parent, or to the top level when it had none. No task or project is lost. Deletion works offline and converges on every device.

#### Scenario: Delete with open tasks
- **WHEN** the user confirms deletion of a project with three open tasks
- **THEN** the project and its tasks disappear from Inbox, Today, Upcoming, project views and counts, the project is listed in the Trash, and the three tasks are not shown in the Inbox

#### Scenario: Delete with sub-projects
- **WHEN** the user confirms deletion of a sub-project "Garden" (under "Home") that has sub-projects "Lawn" and "Beds"
- **THEN** "Garden" is listed in the Trash and "Lawn" and "Beds" appear under "Home"

#### Scenario: Restore brings the tasks back
- **WHEN** the user restores the project from the Trash
- **THEN** the project and its three open tasks are visible again exactly as before deletion

### Requirement: Open task counts
The sidebar SHALL show the number of Inbox tasks (OpenSpec `project-organization`, "Inbox is the default container") and of open tasks for Today at all times, and for each project while its row is hovered or focused; on a coarse pointer, where there is no hover, a project's count SHALL be visible at all times. A project row's accessible name SHALL always carry its count ("Website launch, 5 open tasks"), so the number is read whether or not it is visible, and revealing it SHALL not change the row's height or move its label. For a collapsed project the count SHALL include the open tasks of all its non-archived, non-deleted descendants; for an expanded project it SHALL count only the project's own tasks. A count SHALL count the rows at the top of its list: the Inbox and a project list each subtask under its task, so there a task with its open subtasks SHALL count once, and a subtask SHALL count only when its parent is not in the same list (its parent is done, in another project or, for the Inbox, placed); Today, Assigned to me, labels and saved views list every task on its own row, so every task SHALL count there. The Inbox's header, the phone tab bar and the counts the native apps' tab bars show SHALL use the same Inbox number, and a project list's group counts (Tasks, sections, Later) and its Sub-projects rows SHALL count top-level tasks too. Counts SHALL be computed from local data so they are correct offline, and SHALL follow changes from other devices after sync; nothing is written for them.

#### Scenario: Counts update live
- **WHEN** a task in a project is completed
- **THEN** that project's count decreases without a page reload

#### Scenario: Rolled-up count when collapsed
- **WHEN** "Home" has 2 open tasks and its sub-project "Garden" has 3, and "Home" is collapsed
- **THEN** the sidebar shows 5 next to "Home"; expanding it shows 2 next to "Home" and 3 next to "Garden"

#### Scenario: Nothing visible at rest
- **WHEN** no project row is hovered or focused on a desktop with a mouse
- **THEN** no project row shows a number, and a screen reader moving down the tree still reads each project's count

#### Scenario: Touch screen
- **WHEN** the sidebar is shown on a tablet without a mouse
- **THEN** every project with open tasks shows its count at all times, as before this change

#### Scenario: Inbox count follows scheduling
- **WHEN** the Inbox count reads 5 and the user schedules one of its tasks for tomorrow
- **THEN** the count reads 4 at once, offline too, and the tab bar on a phone shows the same number

#### Scenario: A task with nested subtasks
- **WHEN** the Inbox holds one task with two subtasks, which have three and one subtasks of their own, all open
- **THEN** the Inbox's sidebar count, its header and the phone tab bar read 1

#### Scenario: Completing the parent
- **WHEN** the user completes that task and leaves its two subtasks open
- **THEN** the Inbox count reads 2, offline too, as the two subtasks are now the Inbox's top rows

#### Scenario: Today lists every task
- **WHEN** a task and its two subtasks are all due today
- **THEN** Today's count reads 3, as Today lists each of them on its own row

### Requirement: Project tree in the sidebar
The sidebar SHALL render non-archived projects as a tree ordered by position within each level, indenting each level 16 px beneath its parent, inside the sidebar's single scroller. Project rows SHALL be separated by at least 2 px; the open children of a project SHALL be joined to it by a thin vertical guide line in the border colour, running from below the parent's icon down the side of its last visible descendant, and an expanded top-level project's subtree SHALL be followed by 6 px of space before the next top-level project. The guide line is decoration: it is not read by assistive technology, which keeps the tree's levels. Each project SHALL show its icon in its colour, or a coloured dot when it has no icon. The tree SHALL be rendered from local data and SHALL reflect remote moves after sync without a reload.

#### Scenario: Three levels
- **WHEN** "Work" contains "Client A", which contains "Q4 launch"
- **THEN** the sidebar lists "Work", then "Client A" indented beneath it, then "Q4 launch" indented beneath that

#### Scenario: Remote move appears
- **WHEN** another device moves "Q4 launch" directly under "Work" and this device syncs
- **THEN** the sidebar shows "Q4 launch" as a sibling of "Client A" without a page reload

#### Scenario: Children read as children
- **WHEN** "Work" is expanded and contains "Client A" and "Hiring", and "Home" follows it
- **THEN** "Client A" and "Hiring" are indented 16 px under "Work" with a guide line beside them from "Work" down to "Hiring", and "Home" starts 6 px below "Hiring"

#### Scenario: Guide line on narrow screens
- **WHEN** the sidebar shows four levels on a 360 px screen where indentation is capped
- **THEN** the guide lines stop at the capped indentation and the full path is still in each row's tooltip

### Requirement: Deep nesting on narrow screens
Deeply nested levels SHALL stay readable on a 360 px wide screen by capping the visual indentation while keeping the nesting order, and a row's tooltip SHALL show its full path.

#### Scenario: Full path on hover
- **WHEN** the user hovers or focuses "Q4 launch" at the capped indentation
- **THEN** a tooltip reads "Work › Client A › Q4 launch"

### Requirement: Collapse and expand
Each project with sub-projects SHALL be collapsible in the sidebar. Collapse state SHALL be a per-device preference that persists across reloads and is not synced. On a device that has never stored a collapse state, every project with sub-projects SHALL start collapsed. It SHALL be toggled by pointer and by keyboard (Left collapses, Right expands, when a project row is focused), and the Projects header menu SHALL offer "Collapse all" and "Expand all". Navigating to a sub-project SHALL expand its ancestors so the current project is visible.

#### Scenario: Collapse persists locally
- **WHEN** the user collapses "Work" and reloads the app
- **THEN** "Work" is still collapsed on that device and remains expanded on other devices

#### Scenario: Keyboard toggle
- **WHEN** a project row with sub-projects has focus and the user presses Left, then Right
- **THEN** its sub-projects are hidden and then shown again

#### Scenario: Roots only on a new device
- **WHEN** the user signs in on a device for the first time with thirty projects in eleven top-level projects
- **THEN** the sidebar lists the eleven top-level projects, those with sub-projects collapsed with their subtree open-task counts, and a device that already stored a collapse state keeps it

#### Scenario: Collapse all
- **WHEN** the user chooses "Collapse all" from the Projects header menu while "Work" and "Home" are expanded
- **THEN** every project with sub-projects is collapsed on this device, "Expand all" opens them all again, and other devices are unaffected

#### Scenario: Navigation still reveals
- **WHEN** everything is collapsed and the user opens "Designer" from the command palette
- **THEN** "Work" and "Hiring" expand so "Designer" is visible and selected, and the other roots stay collapsed

### Requirement: Move a project
The user SHALL be able to move a project under another project or to the top level from the project header's "Move to" action, reachable by keyboard. The picker SHALL be searchable by name, show each candidate's parent path, and SHALL exclude the project itself, its descendants and archived or deleted projects. A move SHALL set the parent field, place the project last among its new siblings, and SHALL apply locally at once, work offline, and converge on other devices through the operation log.

#### Scenario: Move under another project
- **WHEN** the user opens "Move to" on "Q4 launch" and picks "Marketing"
- **THEN** "Q4 launch" appears as the last sub-project of "Marketing" and its tasks keep their project reference

#### Scenario: Descendants are not offered
- **WHEN** the user opens "Move to" on "Work", which contains "Client A"
- **THEN** "Client A" and "Work" are absent from the list of possible parents and "Top level" is offered

#### Scenario: Search the picker
- **WHEN** the user opens "Move to" on "Q4 launch" and types "mark"
- **THEN** only matching candidates are listed, each with its parent path such as "Work › Marketing", and Enter on the first one moves the project there

#### Scenario: Move offline
- **WHEN** the device is offline and the user moves a project
- **THEN** the sidebar reflects the move immediately and the move is uploaded when the network returns

### Requirement: Cycle prevention
The system SHALL never present a project as its own ancestor. The client SHALL refuse a move whose target is the project itself or one of its descendants. The REST API SHALL reject such a patch. When concurrent moves on different devices nevertheless form a cycle after sync, every device SHALL break the cycle identically: the member whose parent field carries the newest last-writer-wins clock is displayed as a top-level project, no automatic operation is written, and the user may move it again.

#### Scenario: API rejects a cycle
- **WHEN** an authenticated client patches project "Work" with `parent_id` equal to its descendant "Client A"
- **THEN** the response is 400 with code `invalid_input` and the project's parent is unchanged

#### Scenario: API requires authentication
- **WHEN** a request without credentials patches a project's `parent_id`
- **THEN** the response is 401 `unauthorized` and nothing changes

#### Scenario: Concurrent moves form a cycle
- **WHEN** device A moves "X" under "Y" offline while device B moves "Y" under "X" offline, and both sync
- **THEN** both devices show the project whose parent change has the newer clock at the top level and the other nested beneath it, both projects and all their tasks remain reachable, and no device shows a project nested inside itself

### Requirement: Sub-projects inside a project view
A project's view SHALL show a collapsible "Sub-projects" group at the top of its list, using the shared group header, naming each direct non-archived sub-project with its rolled-up open count, each opening that sub-project; the group SHALL be hidden when the project has no sub-projects. A sub-project row SHALL keep the columns of a task row: its project mark in the column of a task's checkbox and its name where a top-level task's title starts, so the project's own top-level tasks line up with the sub-projects and only subtasks are indented. The project's own open tasks follow the group. In the list layout without sections or a grouping, they SHALL follow under a "Tasks" group header with their open count, which folds per project on this device like the Sub-projects group, so they do not read as part of the Sub-projects group; where sections or a grouping are on, the first section or group header follows the group and no "Tasks" header is added. A project without sub-projects SHALL show no "Tasks" header. The board layout SHALL show no Sub-projects group, since its columns are the project's sections; the timeline layout SHALL show the group above its bars. Quick add in a project view SHALL add to that project only, not to its sub-projects. The group and the header SHALL be derived from local data, so they are correct offline and follow projects and tasks created, moved or archived on other devices after sync.

In the list layout, a sub-project row with open tasks or sub-projects SHALL offer an arrow in its fold slot that opens the sub-project in place, while clicking its name still opens the sub-project. An open sub-project SHALL show its own open tasks, with their subtasks, in its section order without section headers (in the view's sort when one is chosen), then its own sub-projects as the same rows one step further in, so its top-level rows add up to its count. Open or folded SHALL be a per-device preference, folded by default, never synced. Its tasks SHALL be rows of the list: the cursor keys, completion, Enter, the actions menu and inline editing SHALL work on them with Undo, and completing or editing one SHALL follow the person's role in the task's own project, so a viewer of that project sees read-only rows. A task SHALL be reordered only among the tasks of its own project; dropping a task on a sub-project row SHALL move it to that sub-project, and dropping it on the "Tasks" header or on one of the parent's section headers SHALL move it to the parent (at that section), each with Undo; the "Tasks" header SHALL stay while a sub-project is open, also when the parent has no open tasks. Ticked tasks of several projects SHALL not be placed among rows, and the app SHALL say why, and neither when the person may not edit tasks there. The view's sort, query filter and duration filter SHALL apply inside each open sub-project. With a grouping or the columns layout on, and in the timeline layout, no arrow SHALL be offered. Opened tasks SHALL be derived from local data, so they work offline and follow writes from other devices after sync.

#### Scenario: Sub-project list
- **WHEN** the user opens "Home", which has sub-projects "Garden" (3 open tasks, with a sub-project holding 1) and "Kitchen" (0)
- **THEN** above Home's tasks a "Sub-projects" group lists "Garden 4" and "Kitchen 0", and it stays collapsed on this device once collapsed

#### Scenario: Tasks apart from sub-projects
- **WHEN** "Home" has the sub-project "Garden" and no sections, and its own tasks "Paint", with the subtask "Buy brushes", and "Tiles"
- **THEN** the "Sub-projects" group lists "Garden", a "Tasks" header reading 3 follows it, "Paint" and "Tiles" start in the same column as "Garden", with their checkboxes under Garden's mark, and only "Buy brushes" is indented

#### Scenario: Sections head the tasks
- **WHEN** "Home" has the sub-project "Garden", the section "Kitchen" and a task with no section
- **THEN** the "Sub-projects" group is followed by the "No section" header and then "Kitchen", and there is no "Tasks" header

#### Scenario: No sub-projects
- **WHEN** the user opens "Errands", which has no sub-projects
- **THEN** there is neither a "Sub-projects" group nor a "Tasks" header

#### Scenario: Board
- **WHEN** the user opens "Home" with sub-projects in the board layout
- **THEN** the board shows its section columns and no Sub-projects group

#### Scenario: Quick add stays in the parent
- **WHEN** the user quick-adds a task while viewing "Home"
- **THEN** the task belongs to "Home" and is not shown inside "Garden"

#### Scenario: Open a sub-project in place
- **WHEN** "Garden" (under "Home") has the open tasks "Mow" and "Weed", and its sub-project "Beds" has "Mulch", and the user presses Garden's arrow, then Beds' arrow
- **THEN** "Mow" and "Weed" appear under Garden's row, then the row "Beds" one step further in, then "Mulch", Home stays on screen, and Garden is open again on this device after a reload and folded on other devices

#### Scenario: The name still opens
- **WHEN** the user clicks the name "Garden" in Home's Sub-projects group
- **THEN** the "Garden" project opens

#### Scenario: Keys and Undo on an opened task
- **WHEN** Garden is open in Home, the user moves the cursor to "Mow" with `j` and presses `x`, then Undo
- **THEN** "Mow" is completed and leaves the list, and Undo puts it back open under Garden

#### Scenario: Viewer of the sub-project
- **WHEN** the user edits "Home" but is a viewer of the shared sub-project "Garden", and opens Garden in place
- **THEN** Garden's tasks are shown read-only: no completion, inline editing or drag

#### Scenario: Drop on a sub-project or the Tasks header
- **WHEN** the user drags Home's task "Paint" onto Garden's row, and later drags Garden's task "Mow" onto the "Tasks" header
- **THEN** "Paint" moves to Garden and "Mow" to Home, each with a toast and Undo, and a drag over a row of another project shows no drop line

#### Scenario: The view's filters apply inside
- **WHEN** Home's query filter is "p1" and Garden is open
- **THEN** only Garden's priority 1 tasks are shown under its row

#### Scenario: No arrow with a grouping or on the timeline
- **WHEN** Home is grouped by priority, or shown as a timeline
- **THEN** its sub-project rows have no arrow and no sub-project's tasks are shown in Home

#### Scenario: A change from another device
- **WHEN** Garden is open in Home and another device adds a task to Garden, which syncs
- **THEN** the task appears under Garden's row without a reload

### Requirement: Archived projects list
The app SHALL list every archived, non-deleted project in the Archived tab of the All projects page, whose label carries their count, sorted by name, each with its parent project's name when it is a sub-project and its open task count; Settings → Data SHALL link to it. Selecting the tab SHALL set the address fragment to `#archived`, and opening the page with that fragment, or changing to it while the page is open, SHALL select the tab. The list SHALL be rendered from local data, so it is correct offline, and SHALL reflect archives and restores from other devices after sync without a reload.

#### Scenario: Listed with context
- **WHEN** "Garden" (a sub-project of "Home" with one open task) and "Trip 2026" are archived
- **THEN** the All projects page's Archived tab reads "2" and, selected, lists "Garden", "In Home · 1 open task", and "Trip 2026", "0 open tasks", in that order

#### Scenario: Nothing archived
- **WHEN** the user has no archived projects
- **THEN** the Archived tab reads "0" and, selected, says there are no archived projects

#### Scenario: Reached from Settings
- **WHEN** the user opens Settings → Data and activates the archived projects link
- **THEN** the All projects page opens with the Archived tab selected

### Requirement: Restore an archived project
Each listed project SHALL have a keyboard-reachable Restore action that sets its existing `archived` field to false through the operation log, restoring that project alone. Restoring SHALL apply locally at once, work offline, and converge on every device under per-field last-writer-wins. This device SHALL not archive a restored project automatically again. Restore SHALL be unavailable when the user's role cannot archive the project.

#### Scenario: Restore from the list
- **WHEN** the user opens Settings → Projects, where "Trip 2026" is listed under Archived projects, and activates its Restore button
- **THEN** "Trip 2026" leaves the list and appears in the sidebar with its tasks, and other devices show it restored after sync

#### Scenario: Restore offline
- **WHEN** the device is offline and the user restores "Trip 2026"
- **THEN** the project appears in the sidebar immediately and the change is uploaded when the network returns

#### Scenario: Concurrent restore and archive
- **WHEN** device A restores "Trip 2026" offline while device B archives it again offline, and both sync
- **THEN** every device shows the result of the newer of the two operations, identically

#### Scenario: Sub-projects stay archived
- **WHEN** the user restores "Home", which was archived together with its sub-project "Garden"
- **THEN** "Home" returns to the sidebar and "Garden" stays listed under Archived projects

#### Scenario: Not archived again automatically
- **WHEN** the user restores a project that has had no open task for 30 days and automatic archiving is on for this device
- **THEN** the next automatic archive pass on this device leaves it in the sidebar

#### Scenario: Role cannot archive
- **WHEN** the user is an editor of a shared, archived project
- **THEN** the project is listed but its Restore action is unavailable, with a note that only the owner or an admin can restore it

### Requirement: Project icon
A project MAY carry an icon from the icon catalogue (`design-system` "Icon catalogue"), stored as an additive `icon` field on the project and changed as an ordinary project operation (applied locally first, converging by last-writer-wins). The project menu SHALL open the searchable icon picker, with "No icon" first. The sidebar, the page header and the project chip SHALL show the icon in the project's colour; without one, or with a name the device does not know, they show a coloured dot.

#### Scenario: Pick an icon offline
- **WHEN** the device is offline and the user picks the "briefcase" icon for "Work" from the project menu
- **THEN** the sidebar shows it at once, and other devices show it after sync

#### Scenario: Pick from the whole catalogue
- **WHEN** the user opens the icon picker of "Garden", types "plant" and picks the sprout icon
- **THEN** the project shows the sprout icon in the sidebar, the header and its chips, on this device at once and on other devices after sync

#### Scenario: Concurrent icon changes
- **WHEN** two devices set different icons for the same project while offline and both sync
- **THEN** every device shows the icon written with the greater timestamp

#### Scenario: Clients that know no icon
- **WHEN** an older client or the CLI reads a project with an icon
- **THEN** the field is ignored and the project renders with its dot as before

### Requirement: Pin a project
Every project menu (the sidebar row, the project header, the All projects page) SHALL offer "Pin to sidebar", or "Unpin from sidebar" while the project is pinned, with the pin icon (`action-menus` "Stateful items show their state"), that adds the project to, or removes it from, the user's favourites. The project SHALL stay in the Projects tree either way. Pinning SHALL be a change to the user's own preference, never to the project, so members of a shared project do not see each other's pins.

#### Scenario: Pin from the header
- **WHEN** the user opens a project's header menu and chooses "Pin to sidebar"
- **THEN** the project appears in the Favourites group with its count, every menu of that project offers "Unpin from sidebar", and the project is still listed in the tree

#### Scenario: Shared project pinned by one member
- **WHEN** Ada pins a project shared with Bob
- **THEN** Bob's sidebar is unchanged and no project operation is written

### Requirement: All projects page
The app SHALL offer an All projects page at `/projects`; below 768 px its active projects are the Projects tab's cards instead (phone-ui "The Projects tab as cards"), with From a template and Archived projects in its menu, and the rest of this requirement applies from 768 px and to the archived projects, reachable with `g Shift+P`, from the palette and from an "All" action on the Projects header, using the page template: Active and Archived tabs with their counts while a project is archived (without one, the active list alone), a find field that narrows the tree keeping ancestors, New project and From a template as actions (below 768 px New project as the bar's one add and From a template in the page's menu), and the projects as a table. The table SHALL keep the project tree (sub-projects indented under their parent, fold and unfold, Collapse all and Expand all in the page menu) and SHALL show for each project its name with icon and colour, its health (statistics "Project health") with its detail, its progress as a ring and a percentage, its open task count, its next due date in the danger colour when it is before today, the members of a shared project as avatars (up to three, then "+n"), when it last changed, and its menu; a click anywhere on a row SHALL open the project. A row's figures SHALL follow the sidebar's rule: a folded row includes its live, unarchived sub-projects, an expanded row only its own tasks. A note under the table SHALL say that health is worked out on the device. Every column but People SHALL sort by its header among siblings, so the tree stays a tree: the first activation in the column's natural direction (health from the most urgent, last change from the newest, the others ascending), the second reversed, the third back to the user's own order, with missing values last in both directions and the sorted column marked for assistive technology; the sort lasts while the page is open. The rows SHALL be reachable by keyboard: Up and Down (and `j`, `k`), Home and End move between rows, Left folds a row or moves to its parent, Right unfolds it, Enter opens the project, and Down from the find field enters the table. The table SHALL drop columns from its end as it narrows (Updated under 68 rem, People under 60 rem, Progress under 52 rem, Next due under 44 rem, Open, Health and the health detail under 36 rem), so a phone shows the name without scrolling sideways; under 36 rem the health word SHALL move under the project name, the Health column and the visible header row SHALL be hidden, so the name keeps the row's width. Where the health detail is dropped, the health word SHALL still say why: it SHALL show the detail in a tooltip on hover and keyboard focus and in place under the word on a tap, without opening the project, and assistive technology SHALL read the detail at every width. The page SHALL render from local data, work offline, and update live after sync.

#### Scenario: Find a project
- **WHEN** the user presses `g Shift+P` and types "des"
- **THEN** the page shows "Work › Hiring › Designer" and "Website launch › Design" with their ancestors and no other project, and Enter on the first opens it

#### Scenario: Every project is one click away
- **WHEN** the user's sidebar shows only Favourites and a collapsed Projects group
- **THEN** the "All" action on the Projects header opens the page listing all thirty projects

#### Scenario: Offline
- **WHEN** the device is offline
- **THEN** the page lists the projects with their health, progress, counts and dates, the archived projects, and the find field works

#### Scenario: A table that says where to look
- **WHEN** "Home renovation" has a task due two days ago, "Personal admin" has an open task "passport" whose deadline passed, "Reading" has had no change for nine days, and "Work" has one task completed and one open due next week
- **THEN** the table reads "Overdue · 1 late" for Home renovation with its next due date in the danger colour, "Late · passport" for Personal admin, "Quiet · 9 days" for Reading, and "On track" with "50%" for Work

#### Scenario: Sort by health
- **WHEN** the user activates the Health header, then again, then a third time
- **THEN** the projects are ordered from Late to On track with projects that have nothing open last, then reversed with those projects still last, then back in the user's own order, and sub-projects stay under their parent each time

#### Scenario: Keyboard through the table
- **WHEN** focus is on "Home", which has the sub-project "Garden", and the user presses `j`, Left, Left, Right and Enter
- **THEN** focus moves to Garden, back to Home, Home folds and hides Garden, unfolds again, and Home opens

#### Scenario: Folded row sums its sub-projects
- **WHEN** "Home" has 2 open tasks and "Garden" under it has 3, one of them due yesterday
- **THEN** expanded, Home reads 2 open and On track and Garden reads 3 and Overdue; folded, Home reads 5 and Overdue

#### Scenario: Phone width
- **WHEN** the page is opened at 360 px wide
- **THEN** each row shows the project's name across the row with its health word under it, no header row and no tabs while nothing is archived, and the page does not scroll sideways

#### Scenario: Why on a phone
- **WHEN** the page is opened at 360 px wide and the user taps "Overdue" on Home renovation's row
- **THEN** "1 late" shows under the word, the project does not open, and a second tap hides it again

#### Scenario: Why with a mouse
- **WHEN** the table is narrower than 36 rem and the user hovers or focuses "Late" on Personal admin's row
- **THEN** a tooltip reads "passport"

#### Scenario: Read aloud
- **WHEN** a screen reader reads Reading's row at any width
- **THEN** it reads "Quiet" followed by "9 days"

#### Scenario: Large text on a phone
- **WHEN** the page is opened at 360 px wide with the browser's text size at 20 px
- **THEN** each row shows the project's full width name with its health word on the line under it, and there is no Health column

#### Scenario: Cards on a phone
- **WHEN** the person opens `/projects` on a 390 px phone
- **THEN** the projects show as cards, not as a table, and the page's menu offers From a template and Archived projects

### Requirement: Drop a task on a project
A task dragged from a list or a board SHALL be droppable on a project row in the sidebar, on the Inbox entry and on a pinned project in Favourites. While the pointer is over a target the target SHALL show the drop ring and the list SHALL not show a drop line. Dropping on a project SHALL move the task to that project exactly as the Move action does, with its sub-tasks, through the operation log, and a toast SHALL name the project with Undo. Dropping on the Inbox SHALL move the task to the Inbox as "Move to the Inbox" defines. When the dragged task is part of the bulk selection, every selected task SHALL move as one batch. Dropping on the project the task is already in, on a project the user may not add tasks to, or pressing Escape SHALL change nothing. The move SHALL apply locally at once, work offline through the outbox and converge per field like any move; on touch the drag starts after the same long press as reordering. `m` remains the keyboard way to move.

#### Scenario: Drop on a project
- **WHEN** the user drags "Buy paint" from the Inbox and releases it over "Home renovation" in the sidebar
- **THEN** the task leaves the Inbox and is in "Home renovation", and the toast reads "Moved to Home renovation" with Undo

#### Scenario: Drop a dated task on the Inbox
- **WHEN** a task without a project is due today and the user drags it from Today onto the Inbox in the sidebar
- **THEN** its do-on date is cleared, it leaves Today and is listed in the Inbox, and the toast reads "Moved to Inbox" with Undo

#### Scenario: Several selected tasks
- **WHEN** three tasks are selected and the user drags one of them onto "Work"
- **THEN** all three move to "Work" and one Undo moves all three back

#### Scenario: Viewer of a shared project
- **WHEN** the user drags a task over a project where they are a viewer
- **THEN** the project shows no drop ring and releasing there changes nothing

#### Scenario: Offline move converges
- **WHEN** the phone is offline, the user drops a task on "Work", and the laptop renames the same task meanwhile
- **THEN** after both sync every device shows the renamed task in "Work"

### Requirement: Maintenance status
A project SHALL have an additive `status` field with the values `active` and `maintenance`.

Reading rules:
- An empty, missing or unknown value SHALL read as `active`, and clients SHALL keep the stored value unchanged.

Sync and storage:
- It SHALL be written as an ordinary project operation, applied locally at once (offline too), synced to every member of a shared project, and converge by last-writer-wins.
- It is not user-written content and is never encrypted.
- It SHALL be included in the JSON export.

While a project is in maintenance:
- its health, stalled marker and next-action marker follow `statistics` "Maintenance in project health" and `method-views` "Maintenance projects are not flagged"
- its tasks SHALL be listed, counted, dated and reminded exactly as before
- the project page's lead line SHALL read "In maintenance"

Where it is set:
- The project menu and the All projects row menu SHALL offer "Put in maintenance", or "End maintenance" while it is in maintenance. Either choice writes one operation and offers Undo.
- In `lists` mode the menu items SHALL be shown only for a project in maintenance.
- In a shared project only those who may change the project's other fields (owner and admins) SHALL be offered the item.

Through the API:
- The `projects` collection SHALL accept and return `status` on create and patch under the same authentication and role rules, refusing any other value with `400 invalid_input`.
- The agent tools' `update_project` SHALL accept it, and project output and resources SHALL carry it.
- `ot projects` SHALL show it.
- A project file in the Markdown vault SHALL carry `opentodo-status: maintenance` while it is in maintenance, and leave the key out otherwise; editing the key SHALL write the field on the next sync.

#### Scenario: Put a project in maintenance offline
- **WHEN** the device is offline and the owner chooses "Put in maintenance" on "Garden"
- **THEN** the project page reads "In maintenance" at once, a toast offers Undo, and the other members see it after sync

#### Scenario: Concurrent changes
- **WHEN** one device ends maintenance on "Garden" and another puts it back, both offline, and both sync
- **THEN** every device shows the value written with the greater timestamp

#### Scenario: Simple lists
- **WHEN** a user in `lists` mode opens the menu of an active project
- **THEN** no maintenance item is shown, exactly as before this change

#### Scenario: Set via the API
- **WHEN** a script PATCHes `{"status":"maintenance"}` to a project it may change, with a bearer token
- **THEN** the response is 200 with the value, and devices show the project in maintenance after sync

#### Scenario: Invalid status
- **WHEN** a script PATCHes `{"status":"paused"}` to a project
- **THEN** the response is 400 `invalid_input` naming `status`, and the project is unchanged

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials PATCHes a project's `status`
- **THEN** the response is 401 `unauthorized` and nothing is written

#### Scenario: Editor of a shared project
- **WHEN** an editor of the shared project "Household" opens its menu
- **THEN** no maintenance item is offered, and a PATCH of `status` by that editor is refused with 403 as for the project's other fields

### Requirement: Empty Projects view

When the Projects view has loaded and contains no projects, it SHALL show the shared empty state with the title "No projects yet", one line that distinguishes projects from labels, and a primary "New project" action. Activating the action SHALL open the existing project creation prompt.

#### Scenario: Empty state offers creation

- **WHEN** a user with no projects opens the Projects view
- **THEN** the view shows the title, the distinguishing line and a New project action

#### Scenario: The action starts creation

- **WHEN** the user activates New project from the empty state
- **THEN** the existing creation prompt opens with the first field focused

#### Scenario: A populated view is unchanged

- **WHEN** the user has at least one project
- **THEN** the empty state is absent and the projects table renders as before

### Requirement: Project progress on the project page
A project's page SHALL show the project's progress beside its title as a progress ring and a whole percentage ("40%", read "40% done"); on a phone the line under the title SHALL read "40% done". The figure SHALL be the project's own tasks at every level of subtask, by the rule of statistics "Project health": completed tasks over completed and open tasks (deferred and someday ones included), a recurring series counted once through its open task, and deleted, skipped and start guide sample tasks left out; it SHALL equal the All projects table's progress for the project's unfolded row. A project whose flow is Area, a reusable list (reusable-lists "Reusable list mode"), which is restocked rather than finished, and a project with no counted task SHALL show no progress, on its page and in its All projects row; a reusable list's tasks still count in a folded parent's figures, as an area's do. The figure SHALL be worked out on the device from local rows, offline too, with no request, no write and nothing stored, and SHALL update live after a local write or a sync, so two synced devices show the same figure.

#### Scenario: Beside the title
- **WHEN** "Website launch" has three completed tasks and two open ones
- **THEN** its page reads "60%" with a ring beside the title, the same figure as its All projects row

#### Scenario: Ticking a task offline
- **WHEN** the device is offline and the user completes one of the two open tasks
- **THEN** the figure reads "80%" at once

#### Scenario: Recurring series and samples
- **WHEN** a project holds one open task, one completed task, a daily series completed on five days and the start guide's sample tasks
- **THEN** its page reads "33%": the series counts once as open and the samples not at all

#### Scenario: An area or an empty project
- **WHEN** the user opens an area, or a project with no task yet
- **THEN** no progress shows beside its title

#### Scenario: A grocery list for the next trip
- **WHEN** a reusable "Groceries" list holds fifteen items ticked off on the last trip and ten added for this one
- **THEN** no progress shows beside its title or in its All projects row, and turning the mode off shows "60%"

### Requirement: Drop a task on Today
A task dragged from a list or a board SHALL be droppable on the Today entry of the sidebar. While the pointer is over it, Today SHALL show the drop ring and the list SHALL not show a drop line. Dropping SHALL plan the task for today by the rule of a drop on a day group in Upcoming (`upcoming-drag`): the do-on date moves to today and keeps its time, a span moves whole, the deadline stays and a deferred task becomes due today, through the operation log, and a toast SHALL read "Scheduled for today" with Undo. When the dragged task is part of the bulk selection, every selected task SHALL be planned as one batch, and tasks already planned for today SHALL write nothing. Dropping a task the user may not edit, or pressing Escape, SHALL change nothing. The change SHALL apply locally at once, work offline through the outbox and converge per field like any date edit.

#### Scenario: Drop on Today
- **WHEN** the user drags "Report" from the project "Work" and releases it over Today in the sidebar
- **THEN** "Report" is planned for today and stays in "Work", and the toast reads "Scheduled for today" with Undo

#### Scenario: Keeps its time
- **WHEN** the user drops "Call", planned for Saturday at 09:30, on Today
- **THEN** "Call" is planned for today at 09:30

#### Scenario: Several selected tasks
- **WHEN** two selected tasks without a date are dropped on Today
- **THEN** both are planned for today, the toast reads "2 tasks scheduled for today", and one Undo puts both back

#### Scenario: Viewer of a shared project
- **WHEN** the user drags a task of a project where they are a viewer onto Today
- **THEN** nothing changes

#### Scenario: Offline
- **WHEN** the phone is offline and the user drops a task on Today, and the laptop renames the same task meanwhile
- **THEN** the task shows under Today at once, and after both sync every device shows the renamed task planned for today

### Requirement: Drop a task on Anytime
A task dragged from a list or a board SHALL be droppable on the Anytime entry of the sidebar. While the pointer is over it, Anytime SHALL show the drop ring and the list SHALL not show a drop line. Dropping SHALL clear the task's schedule (do-on date, start, time sector, evening and part of the day) as "Move to the Inbox" clears it, keeping its project, priority and deadline, through the operation log, and a toast SHALL read "Date removed from 1 task" with Undo. A repeating task SHALL keep its schedule, since clearing its date would end the series, and the toast SHALL say that it stays scheduled because it repeats. When the dragged task is part of the bulk selection, every selected task SHALL be cleared as one batch, and tasks without a schedule SHALL write nothing. Dropping a task the user may not edit, or pressing Escape, SHALL change nothing. The change SHALL apply locally at once, work offline through the outbox and converge per field like any date edit.

#### Scenario: Drop on Anytime
- **WHEN** the user drags "Report" of "Work", due today at 09:30 with a deadline on the 30th, from Today onto Anytime in the sidebar
- **THEN** "Report" has no do-on date, stays in "Work" with its deadline, and the toast reads "Date removed from 1 task" with Undo

#### Scenario: Several selected tasks
- **WHEN** two selected dated tasks and one daily "Water plants" are dropped on Anytime
- **THEN** the two lose their dates in one batch, "Water plants" keeps its date, the toast reads "Date removed from 2 tasks · “Water plants” repeats, so it stays scheduled", and one Undo restores both dates

#### Scenario: Viewer of a shared project
- **WHEN** the user drags a task of a project where they are a viewer onto Anytime
- **THEN** nothing changes

#### Scenario: Offline
- **WHEN** the phone is offline and the user drops a dated task on Anytime, and the laptop renames the same task meanwhile
- **THEN** the task has no date at once, and after both sync every device shows the renamed task without a date

### Requirement: Project marks across the signed-in app

Where a project picker displays a colour dot next to a project name, it SHALL display the configured icon in the project colour when available, including any marked selected value. Archived Projects, Notes rows, Monthly Look, Project Walk, Loop, the Activity Feed, Trash and Quick Add SHALL use the same rule at their existing project marks. The mark SHALL be decorative and SHALL use the local project fields, including offline. As project fields sync to other devices, each device SHALL show the resulting icon if its catalogue can render it. These views SHALL keep the coloured dot for an absent, unknown or unavailable icon.

#### Scenario: A known icon identifies the same project across views

- **WHEN** a project with a known icon appears in a project picker, archive, note row or review screen
- **THEN** the mark uses the configured icon and the project colour, with the project name available as before

#### Scenario: A device cannot render the project icon

- **WHEN** a project has no icon, its icon name is unknown, or its icon is not yet available on the device
- **THEN** the mark shows the project colour dot without changing project data

#### Scenario: An option does not refer to a project

- **WHEN** a picker offers No project, Top level or another choice that does not refer to a project
- **THEN** the option retains its existing symbol and selection behaviour

### Requirement: The sidebar's project menu
A project's menu in the sidebar, in the Projects tree and in Favourites, SHALL be the project header's menu: the same items for the person's role, with the same handlers, confirmations and dialogs, led by the header's Share button as Share project (Members for a role that only sees the members), which opens the same Share dialog, and with Move up and Move down for the row, where the person may reorder it and the row can go, in their place in the order of every object menu (`action-menus`), after Pin to sidebar. A right-click on a sidebar row that has a menu SHALL open that menu and suppress the browser's own, except in a text field (the inline rename) and over selected text; a right-click raised by touch SHALL be suppressed and left to the touch hold. Archiving or deleting a project from the sidebar SHALL go to the Inbox only when that project's page is open, and leave any other page as it is. The All projects page keeps its own row menu.

#### Scenario: The whole menu from the sidebar
- **WHEN** the owner right-clicks the second of three projects in the sidebar
- **THEN** its menu opens with Share project, then Rename, Appearance… and Pin to sidebar, Move up and Move down, and the header's other items (Move to, Duplicate, Save as template, Fields, Activity, History, Routines, Display mode, Archive, Delete last), and the browser's menu does not appear

#### Scenario: The same role rules
- **WHEN** an editor of a shared project opens its sidebar menu
- **THEN** it offers what the header offers an editor, without Rename, Appearance…, Archive or Delete

#### Scenario: Share from the sidebar
- **WHEN** the owner chooses Share project in a sidebar project's menu
- **THEN** the project's Share dialog opens, as from the header's Share button, and a viewer of a shared project finds Members there instead

#### Scenario: Archive from another page
- **WHEN** the person is in Today and archives a project from its sidebar menu
- **THEN** the project is archived after the confirmation and Today stays on screen

#### Scenario: Rename keeps the field's menu
- **WHEN** the person right-clicks inside the inline rename field of a sidebar project
- **THEN** no app menu opens and the field's own menu appears

### Requirement: Archive several projects at once
The All projects table SHALL let the user tick several projects and archive them together. Ctrl or ⌘+click on a row SHALL tick it without opening it; Shift+click and Shift+↑/↓ SHALL extend from the last tick; Space or x on a row SHALL tick or untick it; while anything is ticked, Ctrl+A SHALL tick every listed row and Escape SHALL clear the selection. "Select projects" in the page's menu SHALL show the boxes without ticking anything, for touch screens. While the boxes show, each row's box SHALL stand where its colour mark is and a click on a row SHALL tick it. Only projects the user may archive from the Project menu SHALL be tickable. While projects are ticked, the selection bar SHALL show their count, Archive and Clear. Archive SHALL ask first, naming the count, and SHALL then archive every ticked project with its sub-projects in one batch with one Undo toast; a project already archived or listed twice through its parent SHALL be written once. The selection is device state, never synced, and archiving works offline.

#### Scenario: Archive three projects after an import
- **WHEN** the user Ctrl+clicks "Home", Shift+clicks "Work" (with "Garden" under "Home" between them) and chooses Archive in the bar, then confirms "Archive 3 projects?"
- **THEN** Home, Garden and Work are archived in one batch and leave the table, the other projects stay, and the toast offers Undo, which brings all three back

#### Scenario: A viewer's project
- **WHEN** a project is shared with the user as a viewer and the user presses Space on its row
- **THEN** nothing is ticked and the selection bar does not appear

### Requirement: Move to the Inbox
Moving a task to the Inbox from the app SHALL make it an Inbox task. The moves are a drop on the sidebar's Inbox, "No project" in the task panel's project picker or in the list's edit bar, and bulk Move to the Inbox. One batch SHALL clear the task's project and its schedule (do-on date, start, time sector, evening and part of the day), keeping its workspace as a move to no project does; Undo SHALL restore every field. A scheduled task already without a project SHALL be unscheduled the same way; a task that is not scheduled SHALL have nothing written for its schedule. A repeating task SHALL keep its whole schedule (do-on date, start, Someday, time sector, evening and part of the day), since clearing its date would end the series, and SHALL lose only its project; the confirmation (the toast, or the bulk review's result) SHALL say that it stays scheduled because it repeats, naming the task when it is the only one and giving the count otherwise, in every language's plural forms. A move out of a shared project SHALL write the unscheduled copy as any move across sharing scopes does. A drop into a list's "No project" group SHALL change only the project and keep the date, its toast naming the group's heading; a move to another workspace's Inbox SHALL change only the workspace; a move through REST, MCP, CalDAV or the CLI SHALL change only what it writes. The batch SHALL apply locally at once, work offline through the outbox and converge per field by last-writer-wins.

Wherever the app heads or names the place of tasks without a project, it SHALL say "Inbox" only when they are Inbox tasks and "No project" otherwise: the task panel's place, and the group of tasks without a project in Today, Upcoming, Someday, Anytime, Completed, label pages, Assigned to me and saved views grouped by project (a group with any task that is not an Inbox task is "No project").

#### Scenario: Picker on a dated task in a project
- **WHEN** a task of "Home" is due Friday and the user picks "No project" in its project picker
- **THEN** it has no project and no do-on date, it is listed in the Inbox, and Undo puts it back in "Home" on Friday

#### Scenario: Edit bar on a dated task without a project
- **WHEN** a task without a project is due today and the user picks "No project" in the list's edit bar in Today
- **THEN** its date is cleared, it leaves Today and is listed in the Inbox

#### Scenario: Repeating task
- **WHEN** a task without a project, "Water plants", repeats every day and the user drops it on the Inbox
- **THEN** nothing is written, the task keeps its date, and the toast reads "“Water plants” repeats, so it stays scheduled"

#### Scenario: Several tasks, two repeating
- **WHEN** the user drops three ticked tasks of "Home" on the Inbox, two of them repeating
- **THEN** all three leave "Home", the one that does not repeat is listed in the Inbox, and the toast reads "Moved to Inbox; 2 repeating tasks stay scheduled"

#### Scenario: Bulk move with a repeating task
- **WHEN** the user moves four ticked tasks to the Inbox with bulk Move to project and applies the review, one of them repeating
- **THEN** the result reads "4 changes applied; 1 repeating task stays scheduled"

#### Scenario: Offline move converges
- **WHEN** the phone is offline and the user drops a dated task on the Inbox, while the laptop renames it
- **THEN** after both sync every device shows the renamed task in the Inbox, without a date

#### Scenario: A dated task without a project is named "No project"
- **WHEN** a task without a project is due today and the user opens it, or groups Today by project
- **THEN** the panel's place reads "No project" and the group heading reads "No project"

#### Scenario: Inbox tasks keep the Inbox heading
- **WHEN** the Anytime view lists two tasks without a project, neither scheduled
- **THEN** their group is headed "Inbox"

### Requirement: The path above a sub-project
From 768 px, a sub-project's page header SHALL show the projects above it before its name, in the same pattern as a task's path: the top-level project first, then the parents down to the nearest one, each followed by a chevron, then the sub-project's mark and name as the page's title, which can still be renamed there. Every project above SHALL be reachable from the path by pointer and by keyboard: the top-level project and the nearest parent are steps that open their project with a click, Enter or Space, and two or more projects between them fold into one "…" menu button whose items open them, as a task's parents in between do. The path SHALL be a navigation landmark named "Project path" and SHALL read from the start of the line in a right-to-left language, its chevrons pointing along it. A top-level project's header SHALL be as before, with no path. The path SHALL name the projects the sidebar nests the sub-project under: a missing, deleted or archived parent ends it, and a cycle from concurrent moves breaks where the sidebar breaks it, so no project is shown as its own ancestor. It is derived from local data, so it is correct offline and follows a project moved on another device once that syncs, without a reload; it writes nothing.

#### Scenario: Three levels
- **WHEN** the user opens "Client A", under "Halloween" under "Clients", in a 1280 px window
- **THEN** the header reads "Clients › Halloween › Client A" with "Client A" as the title, and activating "Halloween" opens Halloween, whose header reads "Clients › Halloween"

#### Scenario: Four levels
- **WHEN** "Clients" is itself under "Work" and the user opens "Client A"
- **THEN** the header reads "Work › … › Halloween › Client A", and the "…" menu lists "Clients"

#### Scenario: By keyboard
- **WHEN** focus is before the header of that four-level "Client A" and the user presses Tab
- **THEN** focus reaches "Work", the "…" button, "Halloween" and the name "Client A" in that order; Enter on "…" opens the menu with "Clients" focused, and Enter there opens Clients

#### Scenario: A top-level project
- **WHEN** the user opens "Clients", which has no parent
- **THEN** the header shows its mark and name as before, with no path

#### Scenario: Right to left
- **WHEN** the app is in Arabic and the user opens "Client A"
- **THEN** the path starts at the right edge with "Clients", its chevrons point to the left, and Tab moves through it from right to left

#### Scenario: Moved on another device
- **WHEN** "Client A" is open and another device moves "Halloween" under "Seasonal", which syncs
- **THEN** the header reads "Seasonal › Halloween › Client A" without a reload

#### Scenario: A parent that is gone
- **WHEN** "Halloween" is deleted while "Client A" still names it as parent
- **THEN** "Client A" shows no path, as it shows at the top level of the sidebar

#### Scenario: An archived parent
- **WHEN** "Halloween" is archived while "Client A" is not
- **THEN** "Client A" shows no path, as it shows at the top level of the sidebar

#### Scenario: A cycle from concurrent moves
- **WHEN** one device puts "Halloween" under "Client A" while another puts "Client A" under "Halloween", and the sidebar shows "Client A" on top with "Halloween" under it
- **THEN** "Client A" shows no path and "Halloween" reads "Client A › Halloween"

### Requirement: Needs a next action setting
A project SHALL have an additive boolean field `no_next_action`, false by default, shown as the setting "Needs a next action", which is on while the field is false. While it is off, the project follows method-views "Projects that need no next action have none"; its tasks are listed, counted, dated and reminded exactly as before.

Sync and storage:
- It SHALL be written as an ordinary project operation, applied locally at once (offline too), synced to every member of a shared project, and converge by last-writer-wins.
- A missing value SHALL read as false. It is not user-written content and is never encrypted.
- It SHALL be included in the JSON export.

Where it is set:
- The project menu (page header, sidebar and the All projects row menu) SHALL offer "Needs a next action" as a check item. In `lists` mode it SHALL be shown only while the setting is off.
- The command palette SHALL offer "Doesn't need a next action" or, while it is off, "Needs a next action" for each project.
- The Loop home's Place move SHALL offer "Doesn't need a next action" on each project it lists.
- Each choice SHALL write one operation and offer Undo. In a shared project only those who may change the project's other fields (owner and admins) SHALL be offered it.

Through the API:
- The `projects` collection SHALL accept `no_next_action` on create and patch under the same authentication and role rules, refusing a value that is not a boolean with `400 invalid_input`, and every representation SHALL carry it (`false` when unset).
- The agent tools' `update_project` SHALL accept it, and project output SHALL carry it.

#### Scenario: Turn it off from the project menu
- **WHEN** the owner of "Family" unchecks "Needs a next action" in its menu while offline
- **THEN** one operation is written, a toast offers Undo, "Family" leaves Place at once, and the change reaches the other members after the next sync

#### Scenario: An editor
- **WHEN** an editor of the shared project "Family" opens its menu
- **THEN** "Needs a next action" is not offered

#### Scenario: Refused over REST
- **WHEN** a client patches a project with `{"no_next_action": "yes"}`
- **THEN** the server answers `400 invalid_input` and nothing is written

#### Scenario: Without authentication
- **WHEN** a request patches `no_next_action` without a session or token
- **THEN** the server answers `401` and nothing is written

#### Scenario: Through the agent tools
- **WHEN** an assistant calls `update_project` with `no_next_action: true` for "Family"
- **THEN** the field is written as one operation and `list_projects` returns `no_next_action: true` for it

### Requirement: Move several projects to the Trash
While projects are ticked on the Projects page's Active tab or its Archived tab, and every ticked project is the user's own and not shared, the selection bar SHALL offer **Move to Trash**. It SHALL ask first, naming how many projects were ticked and how many open tasks go with them, and SHALL then move the ticked projects and their sub-projects, archived or not, to the Trash in one batch with one Undo toast. A shared sub-project SHALL stay, with everything under it, and SHALL move up to its nearest ancestor that stays; every project that goes keeps its tasks, as deleting one project does, and stays in the Trash for 30 days. While a shared project is ticked, the bar SHALL NOT offer Move to Trash. The batch SHALL apply locally at once, work offline and converge per field.

#### Scenario: Clear the archive after an import
- **WHEN** the user opens the Archived tab, chooses **Select all** in the page's menu and **Move to Trash** in the bar, and confirms "Move 200 projects to the Trash?"
- **THEN** the archived projects and their sub-projects are in the Trash, the Archived tab is empty, and the toast's Undo brings them all back

#### Scenario: A shared project in the selection
- **WHEN** the user ticks "Home" and a shared project "Team"
- **THEN** the bar offers Archive but not Move to Trash

### Requirement: Select several archived projects
The Archived tab SHALL tick projects as the Active tab does (Ctrl or ⌘+click, Shift+click, Space or x, Ctrl+A, Escape, and **Select projects** in the page's menu), only projects the user may restore being tickable. Its selection bar SHALL show the count, **Restore**, Move to Trash (see "Move several projects to the Trash") and Clear. Restore SHALL bring every ticked project back in one batch with one Undo toast, each one alone as restoring one does, and each SHALL join this device's list that automatic archiving skips. On both tabs, **Select all** in the page's menu SHALL show the boxes and tick every listed project the user may tick. Each tab keeps its own selection, cleared when the tab changes; the selection is device state, never synced.

#### Scenario: Restore three at once
- **WHEN** the user Ctrl+clicks three archived projects and chooses Restore in the bar
- **THEN** the three are back in the sidebar in one batch, and Undo archives them again

### Requirement: Reorder projects over the API
`PATCH /api/v1/projects/{id}` SHALL accept `position`, a number, like the project's other fields, written through the operation log so devices converge on it by last-writer-wins and show the new order after their next sync. Projects SHALL be ordered by position among the projects with the same parent; a client moves a project by writing the midpoint between its new neighbours' positions, as the app does. A value that is not a number SHALL be refused with 400 and nothing written. Who may write it is as for the project's other fields (an admin or the owner of a shared project).

#### Scenario: A client reorders a project
- **WHEN** a client PATCHes `{"position": 1500.5}` on a project with a bearer token
- **THEN** the response is 200 with the project carrying that position, and the sidebar on every device shows it in its new place after sync

#### Scenario: Not a number
- **WHEN** the body sets `position` to `"first"`
- **THEN** the response is 400 and the project is unchanged

### Requirement: Include sub-projects in a project's list
A project's display panel SHALL offer "Include sub-projects", a switch, off by default, while the project is shown as a List and has at least one sub-project that is not archived. The choice SHALL be personal and per project, written as the `project_prefs.sub_projects` boolean through an operation that applies at once, works offline and converges per field; a missing or non-boolean value SHALL read as off. While on, the List SHALL hold the project's own open tasks and the open tasks of every sub-project at any depth that is not archived and not under an archived project, under the page's grouping, order, query filter and duration filter; a task of a sub-project SHALL show its project on its row, and a sub-project's task whose section belongs to its own project SHALL be listed under "No section". The Sub-projects group SHALL stay above the tasks without offering to open a sub-project in place. A sub-project's task SHALL keep its project, section and order: dragging it SHALL take no place among the rows, a project's own task SHALL take no place beside it, and a drop on a section header SHALL move it into the project with Undo. Quick add SHALL add to the project itself. Completed tasks, the Board, the Timeline and the Calendar SHALL be unchanged, and with the switch off the List SHALL be exactly as without it.

#### Scenario: See everything under Work
- **WHEN** "Work" has one task, its sub-project "Servers" one open and one completed task, and "Machines" under "Desktop" under "Work" one task, and the user turns on Include sub-projects in the display panel of "Work"
- **THEN** the List of "Work" shows three tasks, "Servers" and "Machines" named on their rows, and the choice reaches the user's other devices after sync

#### Scenario: Archived sub-project
- **WHEN** Include sub-projects is on for "Work" and "Desktop" is archived
- **THEN** the tasks of "Desktop" and "Machines" leave the List of "Work"

#### Scenario: Not offered
- **WHEN** the user opens the display panel of a project without sub-projects, or of "Work" on its Board
- **THEN** the panel offers no Include sub-projects, and the Board shows only the tasks of "Work"

#### Scenario: Drag keeps projects apart
- **WHEN** Include sub-projects is on and the user drags a task of "Servers" between two rows
- **THEN** no drop line shows and the task keeps its project, section and place

### Requirement: Keep a project out of Anytime
A project SHALL have an additive boolean field `out_of_anytime`, false by default, shown as the setting "Show in Anytime", which is on while the field is false. While the field is true for a project or for any project above it, Anytime SHALL leave out the project's tasks, open and completed. The tasks SHALL be unchanged and SHALL be listed, counted, dated, searched and reminded everywhere else as before: in the project, in Today and Upcoming by their dates, in Someday, labels, saved views and Assigned to me. A deleted project SHALL NOT decide for the projects that were under it.

Sync and storage:
- It SHALL be written as an ordinary project operation, applied locally at once (offline too), synced to every member of a shared project, and converge by last-writer-wins.
- A missing value SHALL read as false. It is not user-written content and is never encrypted.
- It SHALL be included in the JSON export.
- What Anytime leaves out SHALL be derived from the synced rows without any write, so every device agrees once it has synced. The app, the assistant tools and `ot` SHALL use one rule, checked by one shared set of test vectors.

Where it is set:
- The project menu (page header, sidebar and the All projects row menu) SHALL offer "Show in Anytime" as a check item in every mode, and the command palette SHALL offer the same item on a project's page. In a shared project only those who may change the project's other fields (owner and admins) SHALL be offered it.
- Each choice SHALL write one operation and offer Undo.
- In a sub-project that is out of Anytime through a project above it, the item SHALL be unchecked and disabled, and SHALL name that project.

Through the API:
- The `projects` collection SHALL accept `out_of_anytime` on create and patch under the same authentication and role rules, refusing a value that is not a boolean with `400 invalid_input`, and every representation SHALL carry the project's own value (`false` when unset).
- The assistant tools' `update_project` SHALL accept it, and project output SHALL carry it. `ot project edit` SHALL set it with `--no-anytime` and clear it with `--anytime`.
- `list_tasks` with `view: "anytime"` and `ot list --anytime` SHALL leave those tasks out, unless the call names a project, whose own undated tasks SHALL then be listed.

#### Scenario: A shopping list
- **WHEN** the user unchecks "Show in Anytime" in the menu of "Shopping", which has a section for each store and only undated items, while offline
- **THEN** one operation is written, a toast offers Undo, Anytime lists none of its items at once, and "Shopping" still lists them all

#### Scenario: Sub-projects follow
- **WHEN** "Shopping" is out of Anytime and holds the sub-project "Bakery" with the undated task "Bread"
- **THEN** Anytime does not list "Bread", nothing was written on "Bakery", and the menu of "Bakery" shows "Show in Anytime" unchecked and disabled, naming "Shopping"

#### Scenario: A date still counts
- **WHEN** an item of "Shopping" gets a date of today while the project is out of Anytime
- **THEN** Today lists it as any other task

#### Scenario: An editor
- **WHEN** an editor of the shared project "Shopping" opens its menu
- **THEN** "Show in Anytime" is not offered

#### Scenario: Concurrent changes
- **WHEN** one device unchecks "Show in Anytime" while another, offline, renames the project
- **THEN** both changes are kept on every device after they sync

#### Scenario: Refused over REST
- **WHEN** a client patches a project with `{"out_of_anytime": "yes"}`
- **THEN** the server answers `400 invalid_input` and nothing is written

#### Scenario: Without authentication
- **WHEN** a request patches `out_of_anytime` without a session or token
- **THEN** the server answers `401` and nothing is written

#### Scenario: Through the assistant tools
- **WHEN** an assistant calls `update_project` with `out_of_anytime: true` for "Shopping", then `list_tasks` with `view: "anytime"`
- **THEN** the field is written as one operation, the list has none of the tasks of "Shopping", and the same call with its `project_id` lists its undated tasks
