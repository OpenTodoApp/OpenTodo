## ADDED Requirements

### Requirement: The side panel follows the cursor after its paint

While the side panel shows the cursor's task, a cursor move SHALL be painted before the panel shows the new task, and a cursor that has moved on before then SHALL NOT show the tasks it passed in the panel.

#### Scenario: Holding j

- **WHEN** someone holds j in a list beside the side panel and lets go on the tenth task
- **THEN** each move is painted at once and the panel shows the tenth task
