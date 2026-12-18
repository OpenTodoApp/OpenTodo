# Spec Delta

## MODIFIED Requirements

### Requirement: Task section reference
A task SHALL have an optional `section_id` naming a section of its project; it SHALL default to none and SHALL be stored and synced as an additive task field. Changing a task's project without naming a section SHALL clear its section; changing it while naming a section of the new project SHALL set both in the same write. A task whose section is deleted, belongs to a different project than the task, or has not yet been received SHALL be shown as having no section without any data being written.

#### Scenario: Default
- **WHEN** a task is created without choosing a section
- **THEN** it has no section and is listed under "No section" in its project

#### Scenario: Move to another project clears the section
- **WHEN** a task in section "Doing" of project "A" is moved to project "B" without naming a section
- **THEN** the task has no section and is listed under "No section" in "B"

#### Scenario: Move to another project's section
- **WHEN** a task in project "A" is moved to project "B" while naming B's section "Doing" (a `/B/Doing` token or the Section picker)
- **THEN** the task is in B and Doing, and B's Doing lists it after the move

#### Scenario: Concurrent move and section deletion
- **WHEN** device A moves a task into section "Doing" offline while device B deletes "Doing" offline, and both sync
- **THEN** the section is deleted on both devices, the task keeps its reference to the deleted section in the data, is displayed under "No section", and is not lost

### Requirement: Move tasks between sections
The user SHALL be able to move a task to another section by dragging it onto a column or heading, by pressing Shift+Left or Shift+Right on the selected task in the board, by choosing a section in the task detail panel, and by typing a `/Section` token in quick add or while editing a task's title. While a card is dragged over a column, that column SHALL show a dashed placeholder of the dragged card's height, with an edge that meets 3:1 against the column surface, at the end of the column where the card will land, and the dragged card's origin SHALL stay visible at reduced opacity until the drop. A move by drag, keyboard or the task panel SHALL set the task's section and place it last in the target section, SHALL apply locally at once and work offline, and SHALL converge so two devices moving the same task resolve to the newer move. A task redirected by a quick-add section token SHALL follow the account's Add new tasks preference within the target section; a section set by a title edit SHALL place the task last, like the task panel. A typed section SHALL also set the section's project when it resolves to a unique section of another project; the token rules, suggestions and preview live in `natural-language-capture`. A subtask SHALL NOT take a section from a token: it follows its parent task's section, and the token stays in the title. A task moved to a deleted section, or to a section of another project, SHALL display under "No section" without another write.

#### Scenario: Drag between columns
- **WHEN** the user drags a task from "Backlog" and drops it on "Doing"
- **THEN** the task appears at the bottom of "Doing" immediately and other devices show the same after sync

#### Scenario: Type a section token
- **WHEN** the user types `File the receipts /Doing` in the project's quick add
- **THEN** the task appears in "Doing" at once, at the position the account's Add new tasks preference gives it, without a network round trip, and converges like any create

#### Scenario: Type a unique section of another project
- **WHEN** the user edits a task in "Home" and appends `/Doing`, and "Doing" is unique and belongs to "Work"
- **THEN** the task moves to "Work" and its "Doing" section with Undo, following the existing project-move path when the projects are in different sharing scopes

#### Scenario: Subtask
- **WHEN** the user appends `/Doing` to a subtask's title
- **THEN** the task keeps the token in its title and stays under its parent's section

#### Scenario: Placeholder while dragging
- **WHEN** the user drags a two-line card from "Backlog" over "Doing"
- **THEN** "Doing" shows a dashed placeholder of that card's height at its end, "Backlog" still shows the card at reduced opacity, and releasing outside any column removes the placeholder and writes nothing

#### Scenario: Keyboard move
- **WHEN** a task in "Backlog" is selected on the board and the user presses Shift+Right
- **THEN** the task moves to the next column and stays selected

#### Scenario: Concurrent moves of one task
- **WHEN** device A moves a task to "Doing" offline while device B moves it to "Done" offline, and both sync
- **THEN** every device shows the task in the column chosen by the move with the greater timestamp

#### Scenario: Section deleted before sync
- **WHEN** a device creates a task in "Doing" offline while another device deletes "Doing", and both sync
- **THEN** the task keeps its reference to the deleted section, displays under "No section", and is not lost
