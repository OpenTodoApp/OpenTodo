## MODIFIED Requirements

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
