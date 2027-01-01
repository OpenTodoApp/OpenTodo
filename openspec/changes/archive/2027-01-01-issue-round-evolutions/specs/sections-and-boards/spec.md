## ADDED Requirements

### Requirement: Drag a board column by its heading
On a board the person can edit, a section column SHALL be movable by dragging its heading with a mouse or pen: while dragged, the column under the pointer SHALL show a line on the side the dragged one lands (its left half before it, its right half after it), and the drop SHALL move the section there among the project's sections, with the same position writes as Move left and Move right. A drop on "No section" SHALL make the section the first. Presses on the heading's buttons, menu or rename field SHALL keep their own meaning; on touch the heading SHALL keep scrolling the board, with Move left and Move right in the section menu. Columns of a status or an assignee SHALL NOT be draggable.

#### Scenario: Drag a column to the start
- **WHEN** on a board with sections "To do", "Doing" and "Done" the person drags "Done" by its heading to the left half of "To do"
- **THEN** the columns read "No section", "Done", "To do", "Doing", on every device after sync

#### Scenario: A click on the heading's menu stays a click
- **WHEN** the person presses the heading's ⋯ button and moves the mouse a few pixels
- **THEN** no column drag starts
