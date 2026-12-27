## MODIFIED Requirements

### Requirement: The look of the phone lists
Below 768 px every phone list SHALL draw a soft light of the accent behind its title that rises from the canvas under the status bar and fades before the first rows, so no edge shows where the status bar ends, and its bar at the top SHALL be clear until the title has scrolled away and then frosted with its hairline. The native lists of the phone apps SHALL draw the light the same way. A card of phone rows, a tile and the task page's cards and the date sheet's groups SHALL have the phone card radius (16 px). The light SHALL NOT print. Presentation only.

#### Scenario: The title in the light
- **WHEN** Today is open at the top on a phone, in the light or the dark theme
- **THEN** a wash of the accent shows behind the title and is gone before the first group, and the bar at the top has no hairline

#### Scenario: No line under the status bar
- **WHEN** Inbox, Today or Upcoming is open at the top on a phone with a status bar, with OpenTodo's theme or one of the user's own
- **THEN** the colour right under the status bar is the canvas, and the light grows from it behind the title

#### Scenario: Scrolled away
- **WHEN** the user scrolls Today until its title has left the screen
- **THEN** the bar at the top shows the title over a frosted canvas with its hairline, and the rows never show through it

#### Scenario: Fields to add
- **WHEN** a task with only a date and a project is open on a 360 px phone
- **THEN** Start, Deadline, Reminder and the other fields without a value are neither tiles nor rows: they are items of the sheet the Add row opens
