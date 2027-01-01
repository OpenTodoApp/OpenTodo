# list-display-options Specification

## Purpose
Defines the display options of a project's list and a label's page: grouping and order chosen in the views' display panel, stored per project and per label for the user, synced, and switched back to manual order by a manual move.

## Requirements

### Requirement: Display options on project and label pages
A project page in the List layout and a label page SHALL offer the display panel of saved views (OpenSpec `custom-views` "Display panel") from a display button among the header's actions (in the phone bar's slots below 768 px), with **Group by** and **Order by** and the direction under **More options**, with **Show on rows** (one toggle per row property, as a saved view's, all shown by default; GitHub issue #2263), with **Completed tasks** (Hide or Show; OpenSpec `task-list-presentation` "Completed tasks at the end of every list"), and without the layout part. While a project's List shows its completed tasks, the panel SHALL offer **Keep completed tasks in place** under Completed tasks (OpenSpec `task-list-presentation` "Completed tasks kept in place"). A reusable list SHALL offer neither, because its ticked items are always shown. A project SHALL offer grouping by Section (default), None, Due date, Deadline, Priority or Label; a label page by Project (default), None, Due date, Deadline or Priority. Both SHALL offer ordering by Manual order, Priority, Due date, Created, Deadline, Title or a sortable Number or Date custom field (OpenSpec `custom-fields` "Sortable custom field values"), ascending or descending. Custom-field options SHALL be matched case-insensitively by name and shown once; if matching definitions have different types across tasks, Number values SHALL sort before Date values, followed by Text values in both directions, with values reversed within each type descending; missing values SHALL remain last in either direction. A choice SHALL apply at once. A project's Board layout SHALL show the panel with **Order by**, the direction and **Completed tasks** only, its columns being its grouping: each column's cards SHALL follow the project's Order by, the same stored choice as its List layout, Manual order (ascending) showing them by position as before, and the Completed column SHALL keep its most recent first. Dropping a card among a column's cards, or moving it with the keyboard, SHALL switch to Manual order as in "Moving a task switches to manual order"; a drop on a column SHALL leave the order unchanged. The Timeline layout SHALL not show the panel and SHALL be unchanged by it.

#### Scenario: Choose a custom field order on a project
- **WHEN** the user opens Display options on a project with a live Number field named "WSJF" and chooses WSJF
- **THEN** the project's list orders its tasks by their WSJF values and the choice is stored for that project only

#### Scenario: Choose a custom field order on a label page
- **WHEN** the user opens Display options on a label whose tasks span projects with same-named Number fields
- **THEN** Order by offers that field once and the label's tasks are ordered by the values from their respective project definitions

#### Scenario: Group a project by priority
- **WHEN** the user opens Display options on the project "Home" and chooses Group by Priority
- **THEN** the list shows the headings "Priority 1" and "Priority 2" with the project's tasks under them, and the choice is stored for "Home" only

#### Scenario: Choices of a label page
- **WHEN** the user opens Display options on the label "errand"
- **THEN** Group by offers Project, None, Due date, Deadline and Priority, and Order by offers Manual order, Priority, Due date, Created, Deadline, Title and applicable Number and Date custom fields

#### Scenario: Board unchanged
- **WHEN** a project grouped by priority is switched to the Board layout
- **THEN** the board shows one column per section as before, and its display panel offers Order by, the direction and Completed tasks but no Group by

#### Scenario: Board ordered by due date
- **WHEN** the user opens the display panel on the board of "Courses" and chooses Order by Due date
- **THEN** each column lists its cards soonest due first with undated cards last, the List layout of "Courses" is ordered by due date too, and a card dragged onto another column lands in its place by due date there

#### Scenario: Drag within a sorted column
- **WHEN** the board of "Courses" is ordered by due date and the user drags "Quiz" above "Exam" in the same column
- **THEN** the project's order becomes Manual order and "Quiz" is placed before "Exam"

#### Scenario: Hide the estimate on a project's rows
- **WHEN** the user turns off Estimate under Show on rows on the project "Home"
- **THEN** no row of "Home" shows its estimate, the task page still does, other pages keep theirs, and the choice reaches the user's other devices

### Requirement: Grouping and order of a project or label list
Grouping and order SHALL apply to a project's top-level tasks; each SHALL keep its subtasks under it in their manual order. Groups SHALL have the headings and order of a saved view's grouping (due date: Earlier, Today, Tomorrow, each later date, No date; deadline: Earlier, Today, Tomorrow, each later date, No deadline; priority: Priority 1 to 4; label: the labels in label order, then No label). A task SHALL be listed once: a task with several labels under the first of them in label order. Grouping by Section SHALL keep the project's sections with their headers, collapsing, adding and dropping, ordering the tasks inside each; None SHALL list the tasks without headings. Due date, deadline and custom-field orders SHALL list tasks without a value last in either direction; for priority, descending SHALL put priority 1 first. Equal custom-field values SHALL fall back to due date, priority, position and task id, in that order. Grouped by Section, a project's deferred and parked tasks SHALL stay in their section under its Later (OpenSpec `start-dates` "Deferred tasks"), in the section's order; under every other grouping, in a project without sections and on the timeline, a project's Later group SHALL stay at the end. The Completed group SHALL stay at the end. The defaults SHALL show what the pages showed before: a project by section in manual order, a label by project in manual order.

#### Scenario: Order inside sections by a custom field
- **WHEN** a project with sections is ordered by its Number field "Effort", descending
- **THEN** each section lists tasks with the greatest Effort first, tasks without Effort last, and the sections keep their order and headers

#### Scenario: Keep subtasks and Later tasks in place
- **WHEN** a project is ordered by a custom field and a top-level task has subtasks
- **THEN** its subtasks remain under it in manual order, each section's Later stays after the section's active tasks, and the Completed group remains at the end

#### Scenario: Subtasks stay with their parent
- **WHEN** a project is grouped by priority and a priority-2 task has a priority-4 subtask
- **THEN** the subtask is listed under its parent in the "Priority 2" group, indented

#### Scenario: Order inside sections
- **WHEN** a project with sections is ordered by priority, descending
- **THEN** each section lists its priority-1 tasks first, and the sections keep their order and headers

#### Scenario: Several labels
- **WHEN** a project is grouped by label and a task carries "work" and "call", with "call" first in the label order
- **THEN** the task is listed once, under "call"

#### Scenario: Later at the end under another grouping
- **WHEN** a project with sections and a deferred task is grouped by priority
- **THEN** the deferred task is listed in one Later group after the priority groups

#### Scenario: Group a project by deadline
- **WHEN** a project is grouped by deadline and a task with a deadline next Friday has a subtask without one
- **THEN** the task is listed under next Friday's heading with its subtask under it, indented, and tasks without a deadline are under "No deadline" before Later and Completed

#### Scenario: Drag between deadline groups
- **WHEN** a project grouped by deadline is ordered by priority and the user drags a task from "Tomorrow" to a line in "No deadline"
- **THEN** the page switches to Manual order and the task takes that place in the project's order, its deadline unchanged

### Requirement: Display options are stored per project and per label
A project's options SHALL be stored in the user's personal preferences row of that project and a label's on the label, as one operation per field written locally first, so they work offline, follow the user to their own devices after sync and survive a restart. On a shared project each member SHALL keep their own options; a viewer may set theirs. Concurrent changes SHALL converge per field (last writer wins): a grouping changed on one device and an order changed on another both survive. A missing, empty or unknown stored value SHALL read as the default without being rewritten. Completed tasks and Keep completed tasks in place SHALL be stored the same way. A project without a synced choice for either SHALL read what this device chose before the choice was synced, if anything, without writing it.

#### Scenario: Survives a restart and syncs
- **WHEN** the user orders the label "errand" by deadline on the laptop, offline, then reconnects and opens "errand" on the phone after a restart
- **THEN** the phone lists the errands by deadline

#### Scenario: Personal on a shared project
- **WHEN** Ana groups the shared project "Launch" by due date
- **THEN** Ben, a member, still sees "Launch" by section

#### Scenario: Unknown value
- **WHEN** a newer client stores an order this version does not know on a project
- **THEN** this version shows the project in manual order and leaves the stored value unchanged

#### Scenario: Hidden before the choice was synced
- **WHEN** a device had "Show completed tasks" turned off by hand for "Launch" before the upgrade, and the user opens "Launch" there afterwards
- **THEN** its completed tasks are still hidden on that device, no operation is written, and choosing Show in Display options shows them on every device after sync

### Requirement: Moving a task switches to manual order
On a project or label page shown in another order than manual ascending, dropping a dragged task among its rows, or moving it with Alt+Up, Alt+Down, Alt+Shift+Up or Alt+Shift+Down, SHALL first set the page's order to Manual order (ascending) and then apply the move as in manual order; the grouping SHALL stay. On a label page the move SHALL change the label page's own manual order (OpenSpec `manual-ordering`, "Manual order of a label page or saved view"), never the tasks' project positions. A drop on a section heading or a sidebar target SHALL leave the order unchanged.

#### Scenario: Drag under a priority order
- **WHEN** a project is ordered by priority and the user drags "Buy bulbs" below "Call plumber"
- **THEN** the project's order becomes Manual order and "Buy bulbs" is placed after "Call plumber" in the manual order

#### Scenario: Keyboard move under a title order
- **WHEN** a project is ordered by title and the user presses Alt+Down on its first task
- **THEN** the order becomes Manual order and the task moves one place down in it

#### Scenario: Label page under a deadline order
- **WHEN** the label page "errand" is ordered by deadline and the user presses Alt+Up on its second task
- **THEN** the label page's order becomes Manual order, the task is first on the page, and its project is unchanged

### Requirement: Display options from the keyboard
A project's list, a label's page and a saved view SHALL let the user change Group by, Order by and the direction from the keyboard (OpenSpec `keyboard-shortcuts`, "Group and order keys"), with the choices the page's panel offers except custom-field orders. A keyed change SHALL be the same change as the panel's: the same stored fields, one operation per changed field written locally first, offline and per-field convergence as in "Display options are stored per project and per label", personal on a shared project. Choosing the value already in effect SHALL write nothing.

#### Scenario: Same as the panel
- **WHEN** the user presses `r o t` on the label "errand" and then opens Display options
- **THEN** the panel shows Order by Title, the label's stored order is Title, and the phone lists the errands by title after it syncs

#### Scenario: Personal on a shared project
- **WHEN** Ana presses `r g d` in the shared project "Launch"
- **THEN** her list is grouped by due date and Ben still sees "Launch" by section

#### Scenario: Nothing to write
- **WHEN** a project is grouped by priority and the user presses `r g p`
- **THEN** no operation is queued and the notice reads "Group by: Priority"

### Requirement: Urgency order on project and label pages
A project page in the List layout, a label page and the Inbox SHALL offer **Urgency** in Order by, after Title and before any custom field (OpenSpec `urgency-score`). Choosing it SHALL order the top-level tasks by score, most urgent first, and set the direction to ascending, which for this order reads **Most urgent first**; the direction under More options SHALL offer **Least urgent first**, which reverses it. Ascending is the stored direction of the most urgent first so that a client without the order, which reads `urgency` as the page's default, shows that default order and not its reverse. Equal scores SHALL fall back to due date, priority, position and task id, in that order. Subtasks SHALL stay under their parent, and the Later and Completed groups at the end. The choice SHALL be stored as `sort_by` `urgency` in the user's preferences of that project or on the label, like every order: written locally first, working offline, converging per field by last-writer-wins, and read as the default by clients that do not know it, without being rewritten. The order SHALL follow changes at once: a task whose score changes, locally or after sync, moves to its new place.

#### Scenario: Order a project by urgency
- **WHEN** the user opens Display options on "Work" and chooses Urgency
- **THEN** the task with the highest score is first, the direction reads Most urgent first, and the choice is stored for "Work" only as `sort_by` `urgency` with `sort_dir` `asc`

#### Scenario: Offline and on another device
- **WHEN** the device is offline and the user orders the label "errand" by urgency, then reconnects, and opens "errand" on the phone after sync
- **THEN** both devices list the errands by urgency

#### Scenario: Older client
- **WHEN** a client without urgency support opens a project ordered by urgency
- **THEN** it shows manual order, not reversed, and leaves the stored `urgency` unchanged

#### Scenario: Personal on a shared project
- **WHEN** Ana orders the shared project "Launch" by urgency
- **THEN** Ben, a member, still sees "Launch" in his own order

#### Scenario: Blocker completed
- **WHEN** a project is ordered by urgency and the task blocking "Book flights" is completed
- **THEN** "Book flights" moves up at once, because its blocked component is gone

### Requirement: Urgency score shown with its order
While a list is ordered by urgency, each top-level list row from 640 px SHALL show its score with one decimal in the faint tone with tabular figures in the row's trailing group, as a button named "Urgency <score>, show why". Focusing it SHALL show the breakdown as a tooltip, one component per part with its label and signed value, then the total with two decimals, and hovering it SHALL do the same where the row's revealed actions do not cover it; while it has the focus the revealed actions SHALL give way so it stays visible. Enter or Space on it SHALL open the same breakdown as a popover, and Escape SHALL close it and return focus to the button. For one task the row's menu (its More button, a right-click or a touch hold) SHALL offer **Why here?**, opening the same breakdown in the menu, a bottom sheet below 640 px. Below 640 px rows SHALL show no score. Subtask rows, cards and lists in any other order SHALL show no score, and the menu SHALL have no **Why here?** in any other order.

#### Scenario: Breakdown from the keyboard
- **WHEN** a list is ordered by urgency and the user tabs to the score of a priority-1 task due today that blocks two tasks and was created 30 days ago
- **THEN** the tooltip reads "Due today +8.80 · Priority 1 +6.00 · Blocks 2 tasks +8.00 · Age 30 d +0.16 = 22.96" and the chip reads 23.0

#### Scenario: Keyboard popover
- **WHEN** the user presses Enter on a row's score
- **THEN** the breakdown opens as a popover, and Escape closes it with focus back on the score

#### Scenario: From the row menu
- **WHEN** a list ordered by urgency is open on a desktop, where the revealed actions cover a hovered row's end, and the user opens a row's menu
- **THEN** **Why here?** shows the breakdown

#### Scenario: Phone
- **WHEN** a list ordered by urgency is opened at 390 px and the user opens a row's touch menu
- **THEN** the row shows no score, and the menu's "Why here?" opens the breakdown in a bottom sheet

#### Scenario: Other orders show nothing
- **WHEN** the same list is ordered by priority
- **THEN** no row shows a score and the menu has no "Why here?"

### Requirement: Priority order starts with priority 1 first
Choosing **Priority** in Order by, from a Display options panel or with the keyboard (a project's, a label's or the Inbox's page, Today, Upcoming, a saved view or the New view page), SHALL set the direction to descending, which lists priority 1 first, together with the order. The person MAY reverse it afterwards under More options or with the keyboard, and that direction SHALL be kept as stored, also after a reload or on another device. Choosing Priority while it is already the order SHALL write nothing. The direction SHALL be the existing stored `sort_dir`, written locally first as an operation that works offline and converges per field by last-writer-wins like every display option; a direction already stored with Priority SHALL NOT be rewritten.

#### Scenario: Priority 1 first
- **WHEN** the user orders the label "errand" by Priority from its Display options
- **THEN** the priority-1 task is listed first, More options shows Descending (p1 first), and the label stores `sort_by` `priority` with `sort_dir` `desc`

#### Scenario: A reversed direction stays
- **WHEN** the user then chooses Ascending (p4 first) and later presses `r o p` on the same page
- **THEN** the list stays priority 4 first and nothing is written

#### Scenario: From the keyboard
- **WHEN** the user presses `r o p` on a saved view ordered by due date
- **THEN** the view is ordered by priority with priority 1 first and the notice reads "Order by: Priority · Descending (p1 first)"

### Requirement: Tasks without a date first or last
Display options on a project page, a label page and the Inbox SHALL offer, under More options, **No date** with "At the bottom", the default, and "At the top". With "At the top", an order by due date, deadline or a date custom field SHALL put the tasks without that date first in either direction, and Group by due date or deadline SHALL put the "No date" group first; the dated tasks and groups SHALL keep their order. The choice SHALL be stored with the page's other display options (`undated` on the project's personal prefs and on the label, `inbox_undated` on the user's prefs, "first" or empty) and synced like them. Today and Upcoming SHALL NOT offer it.

#### Scenario: Undated tasks first
- **WHEN** a project ordered by due date has Pay rent due tomorrow, Call Anna due next week and Read a book without a date, and the user picks No date → At the top
- **THEN** the list reads Read a book, Pay rent, Call Anna, and on the user's other device after sync too

#### Scenario: No date group first
- **WHEN** the Inbox is grouped by due date and No date is At the top
- **THEN** the "No date" group is the first group, above Today

#### Scenario: Default unchanged
- **WHEN** a user never changed No date
- **THEN** tasks without a date stay at the end, as before

### Requirement: Group a project with its sub-projects by project
While a project's List includes its sub-projects, its Group by SHALL also offer Project, and only then or while Project is chosen. Grouped by Project, the project's own top-level tasks SHALL come first under the project's name, then each sub-project with open tasks in the sidebar's order, headed by its path below the project (for example "Garden › Beds"); each task SHALL keep its subtasks under it, and Later and Completed SHALL stay at the end. While sub-projects are not included, a stored Project grouping SHALL read as grouping by section.

#### Scenario: Sub-projects in sidebar order
- **WHEN** "Home" includes its sub-projects "Kitchen" and "Garden" (with "Beds" inside it) and is grouped by Project
- **THEN** Home's own tasks come first under "Home", then "Kitchen", "Garden" and "Garden › Beds" in the sidebar's order

#### Scenario: Not offered without sub-projects
- **WHEN** a project's List does not include its sub-projects and is not grouped by Project
- **THEN** its Group by does not offer Project
