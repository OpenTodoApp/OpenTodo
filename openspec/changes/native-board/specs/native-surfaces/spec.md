## ADDED Requirements

### Requirement: Native board on iPhone
With Native screens on, a project in its Board layout on the iPhone SHALL be drawn natively: its columns side by side, each with its name, count and add, and its cards as native rows. The columns SHALL be the web board's. Every word and every change SHALL come from the web app. A shell without the capability SHALL show the web board.

#### Scenario: Opening a board
- **WHEN** the person opens a project whose layout is Board
- **THEN** its columns show side by side, and a swipe moves to the next column

#### Scenario: Completing a card
- **WHEN** the person taps a card's circle
- **THEN** the task is completed and the toast offers Undo

#### Scenario: Moving a card
- **WHEN** the person holds a card and drags it onto another section's column
- **THEN** the task moves to that section

#### Scenario: Back to the list
- **WHEN** the person picks List in the header's menu
- **THEN** the project shows as its native list
