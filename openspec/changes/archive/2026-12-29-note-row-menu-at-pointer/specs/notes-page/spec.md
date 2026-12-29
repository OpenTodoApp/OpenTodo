## ADDED Requirements

### Requirement: A note row's menu at the pointer
A right-click on a row of the Notes list SHALL open the note's menu at the pointer, as a task row's menu opens, and SHALL keep the browser's own menu away. The row's More button SHALL still open the menu at the button, a right-click raised by a touch long press SHALL open it as before, and closing the menu SHALL return the focus to the row when nothing else took it.

#### Scenario: Right-click on a wide window
- **WHEN** the Notes list is shown in a 1600 px window and the person right-clicks a row 300 px from its start
- **THEN** the note's menu opens beside the pointer, not at the row's end

#### Scenario: The More button
- **WHEN** the person clicks a row's More button
- **THEN** the menu opens at the button

#### Scenario: Escape
- **WHEN** the menu opened by a right-click is closed with Escape
- **THEN** the focus is on the row's open control
