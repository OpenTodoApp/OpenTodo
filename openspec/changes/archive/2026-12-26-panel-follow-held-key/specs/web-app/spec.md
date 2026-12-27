## MODIFIED Requirements

### Requirement: The side panel follows the cursor after its paint

While the side panel shows the cursor's task, a cursor move SHALL be painted before the panel shows the new task, and a cursor that has moved on before then SHALL NOT show the tasks it passed in the panel. While the key that moves the cursor is held down (it repeats), the panel SHALL NOT follow; once the key is let go, it SHALL show the task the cursor stopped on.

#### Scenario: Holding j

- **WHEN** someone holds j in a list beside the side panel and lets go on the tenth task
- **THEN** each move is painted at once, the panel does not change while the key is held, and it shows the tenth task once j is let go

#### Scenario: One press

- **WHEN** someone presses j once beside the side panel
- **THEN** the moved cursor is painted first and the panel shows its task right after
