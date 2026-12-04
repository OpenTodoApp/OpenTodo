## MODIFIED Requirements

### Requirement: Keyboard on the timeline
`j` and `k` SHALL select rows, Enter SHALL open the selected task, Left and Right SHALL shift the selected task's dates by one day, Shift+Left and Shift+Right SHALL move its deadline (creating it from the due date when absent), and the day/week zoom SHALL be reachable by Tab in the project's display options. No rescheduling SHALL require a pointer; the start is also editable from the detail panel.

#### Scenario: Shift with arrows offline
- **WHEN** the device is offline, a task due on the 10th is selected and the user presses Right three times
- **THEN** the task is due on the 13th at once and the change is uploaded on the next sync

#### Scenario: Deadline from the keyboard
- **WHEN** a task due on the 10th with no deadline is selected and the user presses Shift+Right
- **THEN** the task gains the deadline of the 11th and the bar extends

#### Scenario: Zoom from the display options
- **WHEN** the user opens the display options of a project in the timeline layout and chooses Weeks
- **THEN** the axis shows weeks, the choice is kept on this device, and nothing is written to the op log

### Requirement: The range has visible controls
The timeline SHALL offer three buttons on the grid's top edge, over the corner where the task names' column meets the axis, named Earlier, Today and Later: Earlier and Later move the range by the step the keys `[` and `]` move it (one week in Days, four in Weeks), and Today returns it to today. They SHALL be there on every device, so a device without a keyboard can move the range, and SHALL take no row of their own above the grid. The keys stay. Moving the range changes what is shown and writes nothing.

#### Scenario: Move the range on a phone
- **WHEN** a person taps Later in Days
- **THEN** the timeline starts one week later

#### Scenario: Back to today
- **WHEN** the range was moved and a person taps Today
- **THEN** the timeline shows today's range again

#### Scenario: Nothing between the quick add and the grid
- **WHEN** a project in the timeline layout is opened at 1280 px
- **THEN** the grid starts right under the quick add, with Earlier, Today and Later on its top edge and no zoom, hint or range row above it
