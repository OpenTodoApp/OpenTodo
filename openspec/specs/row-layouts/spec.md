# row-layouts Specification

## Purpose
Defines the two task row layouts, One line and Detailed, the priority mark that never relies on colour alone, and where the layout is chosen: for the account in Settings and per view, project or label in Display options.

## Requirements

### Requirement: One-line and detailed rows
A list row SHALL have one of two layouts. **One line** (the default) SHALL be the Precision row of `task-list-presentation`, unchanged apart from the priority mark. **Detailed** SHALL show the title (wrapping to two lines at most), then the parent task's name when the task is shown outside its parent's subtree, then one details line with, where set and not hidden by the list's display options: the do date with its time, the priority mark with its text, the deadline, the start, the project with its colour dot, the estimate, the assignee and the other facts of the row, and the labels on one line with as many chips as the row's width holds followed by "+n" for the rest, every name read by assistive technology and listed in a tooltip. The details line SHALL wrap at a narrow width and at a large text size instead of cutting values off, and a detailed row SHALL have no time column (its time is in the details line). The do date SHALL show in both layouts wherever the row shows it today. Board cards and the compact rows of the Plan and the calendar SHALL keep their own shapes.

#### Scenario: Detailed row of a subtask in Today
- **WHEN** Detailed is on and Today lists "Book flights", a priority-2 subtask of "Plan trip" due today at 09:30 with the labels "call", "errand" and "waiting"
- **THEN** the row shows "Book flights", then "Plan trip", then a line with "09:30", the two-bar mark with "P2" and the three label chips

#### Scenario: Labels that do not fit
- **WHEN** a detailed row has five labels and room for two
- **THEN** two chips are shown followed by "+3", and a screen reader reads all five names

#### Scenario: Phone with a large text size
- **WHEN** Detailed is on and the text size is 125% on a 390 px screen
- **THEN** each row's details wrap onto further lines and no value is cut off except long names, which end in an ellipsis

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

### Requirement: Where the row layout is chosen
The account SHALL have one row layout, set in Settings › Appearance as "Task rows" (One line or Detailed), stored in the user's synced preferences and used by every list without its own choice: Today, Upcoming, the Inbox, search results and the other built-in lists, and every view, project or label that has not chosen. A saved view, the New view page, a project's list, a label's page, Today, Upcoming and the Inbox SHALL offer One line and Detailed in their display panel, showing the layout in use; a choice SHALL be stored on the view, in the user's personal preferences of the project, on the label, or in the user's preferences for that built-in view, apply at once and win over the account's. Every choice SHALL be an operation written locally first, working offline and converging per field by last writer wins. An empty or unknown stored value SHALL read as the account's layout (for the account itself, One line) and SHALL not be rewritten.

#### Scenario: Account choice
- **WHEN** the user picks Detailed under Settings › Appearance › Task rows on the laptop
- **THEN** Today and the Inbox show detailed rows on the laptop at once and on the phone after sync, and a project without its own choice does too

#### Scenario: A project's own choice
- **WHEN** the account uses Detailed and the user picks One line in the display options of the project "Home"
- **THEN** "Home" shows one-line rows and the other lists stay detailed

#### Scenario: Today's own choice
- **WHEN** the account uses One line and the user picks Detailed in Today's display options
- **THEN** Today shows detailed rows and Upcoming and the Inbox keep one-line rows

#### Scenario: Unknown value
- **WHEN** a newer client stores a row layout this version does not know on a view
- **THEN** this version shows the view in the account's layout and leaves the stored value unchanged

### Requirement: Labels fit the One line row column
When the One line layout displays labels, its chips SHALL stay on one line within the labels slot. The row SHALL show the longest ordered prefix of full chips that fits alongside a `+N` count for the remaining labels. If no full chip fits, the first label name SHALL end in an ellipsis, leaving room for the count if there are remaining labels. A cut name and the count SHALL each reveal their respective full names on pointer hover or keyboard focus and remain readable by assistive technology. The row SHALL update this presentation as its width or labels change.

#### Scenario: Many labels in a fixed column
- **WHEN** a One line row has four labels and its column can fit two full chips alongside the count
- **THEN** the first two names and `+2` are visible on one line, and hovering or focusing `+2` reveals the last two names

#### Scenario: Long first label
- **WHEN** the first label and the remaining-label count cannot both fit at full width
- **THEN** the row shows that label with an ellipsis alongside the whole count, and hovering or focusing the cut label reveals its full name

#### Scenario: Available space changes
- **WHEN** widening the list makes room for another full chip or removes the need for the count
- **THEN** the row updates the visible labels and count to match the new width

#### Scenario: Detailed rows
- **WHEN** the same task is displayed in Detailed
- **THEN** the labels continue to use the Detailed row's existing layout and overflow behavior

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

### Requirement: Notes on detailed rows
A list row in the Detailed layout whose task has notes SHALL show, between its title and its details line, the first two lines of the notes as plain text, as a board card does (OpenSpec `sections-and-boards` "Notes preview on cards"): at the metadata size in the muted tone, with formatting removed, read from the notes as the device has them after any decryption, and nothing for notes the device cannot decrypt. A completed task's row SHALL show its notes too. A row that shows its notes SHALL leave out the notes marker beside its title. "Show on rows" SHALL offer **Notes** as a property, shown by default, stored with the list's other hidden properties; with Notes off the list's rows SHALL show no notes and keep the marker. One-line rows, phone rows and board cards SHALL be unchanged. It is display only: it writes nothing, shows offline from the device's rows at once, and follows the notes as they sync and converge.

#### Scenario: Notes under a detailed row
- **WHEN** Detailed is on and a project lists the completed task "12/2025" with the notes "**100** für 1 Woche"
- **THEN** its row shows "12/2025", then "100 für 1 Woche" in the muted tone, then its details line, and no notes marker beside the title

#### Scenario: Notes turned off
- **WHEN** the user turns off Notes under Show on rows in the project's Display options
- **THEN** the project's detailed rows show no notes and show the notes marker again, on every device after sync

#### Scenario: One-line rows
- **WHEN** a list uses One line
- **THEN** its rows show the notes marker only, as before

#### Scenario: Edited offline
- **WHEN** the device is offline and the user changes a task's notes
- **THEN** its detailed row shows the new notes at once, and other devices show them after the next sync
