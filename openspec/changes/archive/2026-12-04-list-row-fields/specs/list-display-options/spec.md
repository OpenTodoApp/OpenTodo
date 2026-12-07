## MODIFIED Requirements

### Requirement: Display options on project and label pages
A project page in the List layout and a label page SHALL offer the display panel of saved views (OpenSpec `custom-views` "Display panel") from a display button among the header's actions (in the phone bar's slots below 768 px), with **Group by** and **Order by** and the direction under **More options**, with **Show on rows** (one toggle per row property, as a saved view's, all shown by default; GitHub issue #2263), and without the layout and completed tasks parts. A project SHALL offer grouping by Section (default), None, Due date, Deadline, Priority or Label; a label page by Project (default), None, Due date, Deadline or Priority. Both SHALL offer ordering by Manual order, Priority, Due date, Created, Deadline, Title or a sortable Number or Date custom field (OpenSpec `custom-fields` "Sortable custom field values"), ascending or descending. Custom-field options SHALL be matched case-insensitively by name and shown once; if matching definitions have different types across tasks, Number values SHALL sort before Date values, followed by Text values in both directions, with values reversed within each type descending; missing values SHALL remain last in either direction. A choice SHALL apply at once. A project's Board and Timeline layouts SHALL not show the panel and SHALL be unchanged by it.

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
- **THEN** the board shows one column per section as before and the header shows no display button

#### Scenario: Hide the estimate on a project's rows
- **WHEN** the user turns off Estimate under Show on rows on the project "Home"
- **THEN** no row of "Home" shows its estimate, the task page still does, other pages keep theirs, and the choice reaches the user's other devices
