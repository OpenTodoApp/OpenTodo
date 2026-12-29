## MODIFIED Requirements

### Requirement: Priority is never colour alone
With Priority details on, a row of an open task with priority 1, 2 or 3 SHALL show a priority mark in the priority's colour and with a distinct shape per level: three bars for priority 1, two for priority 2, one for priority 3, drawn with the icon set; priority 4, the default, has none. On a one-line row the mark SHALL follow the title and be read as "Priority n"; on a detailed row it SHALL be followed by the text "P1", "P2" or "P3", or the priority's configured name. With Priority details off, each row SHALL leave out the visible bars and name, retain its completion circle, and expose the same accessible priority for levels 1, 2 and 3. The circle of an open priority-1 or priority-2 task SHALL keep its coloured border and follow the Priority circles preference. With Filled selected, priority 1 is filled more strongly than priority 2 so the levels differ in lightness as well as hue. An open priority-3 task SHALL have a blue outline using its priority colour and an empty centre at rest, including in the task panel. An open priority-4 row SHALL keep its neutral, empty circle. A completed task's circle SHALL keep its filled check without the priority fill.

#### Scenario: One-line row
- **WHEN** a list with Priority details on shows a priority-1 task and a priority-4 task on one-line rows
- **THEN** the first row shows three bars after its title, read as "Priority 1", and the second shows no mark

#### Scenario: Circles that read without colour
- **WHEN** a list shows a priority-1, a priority-2, a priority-3 and a priority-4 task with Filled selected and is seen through a deuteranopia or protanopia simulation, in light or dark
- **THEN** the priority-1 circle is a darker disc than the priority-2 circle, and the priority-3 and priority-4 circles are empty rings

#### Scenario: A low-priority task
- **WHEN** a priority-3 task is open in a list or in the task panel
- **THEN** its completion circle has the priority-3 blue outline and an empty centre at rest

#### Scenario: Priority details are hidden
- **WHEN** Priority details is off and an open priority-1 task whose priority is named "Must" appears in either row layout
- **THEN** it shows neither the bars nor a priority name, its circle uses the selected circle style as before, and the row's accessible content still announces "Must, priority 1" once

## ADDED Requirements

### Requirement: Priority details in Show on rows
Display options SHALL offer one **Priority details** switch for both task-row layouts in each list that offers Show on rows and renders those marks. The switch SHALL be on by default and apply at once. It SHALL follow that list's existing display-option storage, permissions, and reset behavior, working offline and converging like the other row-property switches.

#### Scenario: A list without a saved choice
- **WHEN** an existing or new list has no saved choice for Priority details
- **THEN** the switch is on, One line shows the bars, and Detailed shows both the bars and the priority name

#### Scenario: A choice persists across layouts and sync
- **WHEN** the user turns Priority details off in Today while offline, changes from One line to Detailed, and later syncs from that device
- **THEN** neither layout in Today shows the extra marks, another device sees the same choice after sync, and the saved choices of the other lists are unaffected

#### Scenario: Reset or turn Priority details back on
- **WHEN** a user turns Priority details on again or resets a list's display options
- **THEN** the marks for the current layout reappear immediately

#### Scenario: Compact and non-list task presentations
- **WHEN** the user views a task in the task panel, on a board card, or in a phone list that already omits the extra priority mark
- **THEN** that presentation keeps its existing priority cues
