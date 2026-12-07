## MODIFIED Requirements

### Requirement: Display options on Today, Upcoming and the Inbox
Today, Upcoming and the Inbox SHALL offer the display panel of saved views (OpenSpec `custom-views` "Display panel") from a display button among the header's actions, and below 768 px in the phone bar's slot that project and label pages use. The panel SHALL show only these parts:
- **Today:** Rows (One line, Detailed); Group by: Time of day (default), Project, Deadline, Priority, Label or None; Order by: Due date (default), Priority, Created, Deadline, Title, Manual order or a sortable Number or Date custom field; the direction under More options (ascending by default); Completed tasks: Hide or Show (see "Completed tasks on Today"); Nest subtasks (off by default).
- **Upcoming:** Rows; Later days: Summarised (default) or In full (see "Calm Upcoming"); Order by with the same choices as Today, Manual order included; the direction; Nest subtasks. No Group by.
- **Inbox:** Rows; Group by: None (default), Due date, Deadline, Priority or Label; Order by: Manual order (default), Priority, Due date, Created, Deadline or Title; the direction. No Nest subtasks, because the Inbox always shows subtasks under their parent.

Each of the three SHALL offer **Show on rows**, as a project page does (GitHub issue #2263), kept in its own synced preference. None of the three SHALL offer Layout, and Upcoming and the Inbox SHALL not offer Completed tasks. Today SHALL offer Manual order under every grouping, and Upcoming SHALL offer it too (see "Manual order of the day"). A stored order this build does not know SHALL read as the view's default. A choice SHALL apply at once. Rows SHALL show the account's row layout until the view has its own choice. Custom-field orders SHALL be matched and sorted as on a label page (OpenSpec `list-display-options` "Display options on project and label pages").

#### Scenario: Today's choices
- **WHEN** the user opens Display options on Today
- **THEN** Group by offers Time of day, Project, Deadline, Priority, Label and None with Time of day chosen, Order by offers Due date, Priority, Created, Deadline, Title and Manual order with Due date chosen, Completed tasks offers Hide and Show, and Nest subtasks is off

#### Scenario: Upcoming has no grouping
- **WHEN** the user opens Display options on Upcoming
- **THEN** the panel shows Rows, Later days with Summarised chosen, Order by with Manual order among its choices, More options and Nest subtasks, and no Group by or Completed tasks

#### Scenario: Inbox's choices
- **WHEN** the user opens Display options on the Inbox
- **THEN** Group by offers None, Due date, Deadline, Priority and Label, Order by offers Manual order first, and no Nest subtasks switch is shown

#### Scenario: Phone
- **WHEN** the user opens Today on a 375 px screen
- **THEN** the display button is in the bar's slots, and the panel opens as a bottom sheet
