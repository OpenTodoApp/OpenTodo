## MODIFIED Requirements

### Requirement: Month on narrow screens
Below 640 px the grid SHALL show each day's things as marks instead of titles: its first three things (the tasks spanning or due that day, then its projected occurrences) each as a mark in its Colour by hue, the calendar's existing choice of project or label, with a projected occurrence told apart from a task without colour, and with a mark dimmed on a past day or for a completed task; more than three things SHALL be shown as `+N`. Where the cell is too narrow for a title, as on a phone, a mark SHALL be a short bar. A day with events SHALL show the event mark beside its number. The marks SHALL be decoration: each day's accessible name SHALL keep its date and its count of tasks. The focused day's tasks SHALL be listed under the grid with the same rows, selection and actions as a list. Below 640 px one month SHALL be shown whatever the months shown on the device, and the setting SHALL be kept for wider screens. Nothing SHALL overflow horizontally. The marks SHALL be drawn from local rows only, offline as online, so two devices holding the same synced tasks draw the same marks.

#### Scenario: Phone layout
- **WHEN** the Month view is opened at 360 px width
- **THEN** the seven columns fit without horizontal scroll, each day shows its marks, and tapping a day lists its tasks below the grid

#### Scenario: Marks in their project's colour
- **WHEN** Colour by is Project, and the 12th holds two tasks of a blue project, one task of a green project and a daily repeating task at 390 px
- **THEN** the 12th shows two blue bars, one green bar and `+1`, and it is announced with its date and "3 tasks"

#### Scenario: Marks by label
- **WHEN** Colour by is Label and a task on the 12th carries a red label
- **THEN** its bar is red, whatever its project's colour

#### Scenario: Several months on a phone
- **WHEN** the device shows three months and the window narrows to 390 px
- **THEN** one month is shown with the focused day's list under it, and widening the window shows three months again

## ADDED Requirements

### Requirement: The chosen day is marked
At every width the focused day of the Month grid SHALL be marked by an accent ring around its day number, distinct from today's filled accent circle; when today is the focused day its number SHALL be both filled and ringed. The ring SHALL meet a 3:1 contrast against the cell in light and dark. The focused cell SHALL carry `aria-selected="true"` and today's cell `aria-current="date"`. The keyboard focus ring of the cell SHALL be unchanged.

#### Scenario: Tap another day on a phone
- **WHEN** at 390 px today is the 4th and the user taps the 12th
- **THEN** the 12th's number is ringed in the accent and announced as selected, the 4th keeps its filled circle without the ring, and the list under the grid shows the 12th's tasks

#### Scenario: Today chosen
- **WHEN** the Month opens on the current month
- **THEN** today's number is filled and ringed
