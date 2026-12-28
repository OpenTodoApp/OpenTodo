## ADDED Requirements

### Requirement: Next-action choices are readable and discoverable
A next-action field (Place, and quick add opened from the weekly review's project walk) SHALL list the project's open tasks when the empty field gets focus, with none chosen, so choosing an existing task needs no undiscovered key. ↓ SHALL move into the list, Enter alone SHALL still add what was typed, and Esc SHALL close the list and keep the text. Each listed task's title SHALL wrap whole in its row instead of cutting to one line, so tasks with similar beginnings can be told apart. It SHALL work offline, from the device's own rows, and write nothing until a task is chosen or added, through the operation log as before.

#### Scenario: Focus lists the choices
- **WHEN** the user focuses the empty next-action field of a project with open tasks, on a computer or a touch screen
- **THEN** the open tasks are listed with none chosen, and pressing Enter after typing a new step still adds it as a new task

#### Scenario: A long title is readable
- **WHEN** a listed task's title is longer than the list is wide
- **THEN** the title wraps onto as many lines as it takes and is readable in full in its row
