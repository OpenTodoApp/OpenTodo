## ADDED Requirements

### Requirement: The add row in use
A list's add row on a computer SHALL show the date and reminder buttons and one `⋯` button; the other tools (project, label, priority and the rest) SHALL be in a small card under `⋯`, each with its name. A tool whose field the line sets SHALL be drawn in the accent, and `⋯` SHALL be too when a tool in its card is set. The card SHALL close on Escape, on a press outside it and when a tool is chosen; Escape with the card closed SHALL behave as before. No button in sight SHALL move or appear while typing, except that the `+` SHALL become a Send button in the same place and size while the field has text; Enter SHALL still add. The words of a chip SHALL open that chip's field to change it, as its tool does. Until this device has added three tasks with at least one chip from a line row, the room under a focused, empty row SHALL show a quiet example of what the row understands; the count is device state and writes no op. When an added task lands in sight, its row SHALL be tinted for a moment (a still tint with reduced motion) and a toast "Task added" SHALL offer Undo, which deletes the task through an op; a task out of sight keeps the "Added to …" note. Everything here SHALL work offline, and an Undo converges like any delete.

#### Scenario: Send in place of +
- **WHEN** the person types "Call the plumber" in Today's row
- **THEN** the `+` becomes a filled Send button in the same place, no other button moves, and Enter or a click adds the task

#### Scenario: A tool in the card
- **WHEN** the person types "#Home" and opens `⋯`
- **THEN** `⋯` is in the accent, the card lists Project in the accent with its name, and Escape closes the card while the row keeps focus

#### Scenario: Editing a chip
- **WHEN** the person clicks the words of the "Tomorrow 10:00" chip
- **THEN** the date picker opens for that date, as the date button does

#### Scenario: Undo
- **WHEN** the person adds "Water the plants" in Today and it lands in sight
- **THEN** its row is tinted for a moment and "Task added · Undo" shows; Undo removes it

#### Scenario: The example goes away
- **WHEN** the person has added three tasks with chips on this device
- **THEN** the focused, empty row no longer shows the example

### Requirement: Quick add panel
On a computer, a page without a list of its own (the calendar, habits, people, notes and the others except Settings) SHALL offer the quick add in a small panel near the top of the page, opened by `q` (`keyboard-shortcuts`) and the sidebar's Add task. The panel SHALL hold the same row as a list's, with the same look, tools, chips and suggestions, and SHALL take the page's context: the calendar's day (or today) as the due date when the line names none, and the person of a person's page. It SHALL close on Escape, on a press outside it and on leaving the page, and SHALL stay open after an add with an empty field. Adding SHALL go through the same local-first path as the list's row, offline included, with the same "Added to …" note.

#### Scenario: On a person's page
- **WHEN** the person opens Mara's page, presses `q`, types "Send the photos" and presses Enter
- **THEN** a task "Send the photos" linked to Mara is added to the Inbox, and the panel stays open with an empty field

#### Scenario: Closing
- **WHEN** the panel is open and the person presses Escape with the row empty
- **THEN** the panel closes and focus returns to the page

#### Scenario: Offline
- **WHEN** the device is offline and a task is added from the panel
- **THEN** it is saved on the device and syncs when the connection returns
