# Spec Delta

## MODIFIED Requirements

### Requirement: Add mode
In Add mode the palette's field SHALL be the quick add, with the defaults of the screen it was opened from (today's date in Today, the project in a project, the Inbox elsewhere), and the inline highlighting of `natural-language-capture`. Under the field it SHALL show one row per field: When, Project, Label, Priority and Estimate always, Section when the line sets a section or the project has sections, and Deadline, Repeats, Reminder and Time spent when the line sets them. Each row shows its name and either the value the line sets, with a "Keep as text" control that dismisses that token, or a hint saying how to set it; at its right it shows the token that sets the field (`#`, `@`, `/`, `p`, `+`). A footer SHALL show the title as it will be saved ("Understood as you type" before any attribute is recognised) and the keys Enter (Add), Shift+Enter (Add and open) and Escape. `↓` and `↑` in the field SHALL move a highlight over the rows while no suggestion list is open; Tab on a highlighted row, or a click on a row, SHALL edit it: a set row's words are selected in the field, and an unset row's token is started at the end of the line (opening the project, section or label suggestions for `#`, `/` and `@`). Enter SHALL create the task through the same local-first path as the list's quick add, show the same "Added to …" toast, and keep the palette open with an empty field; Shift+Enter SHALL create it the same way, close the palette and open the new task in the list it went to. Add mode SHALL work offline exactly like the quick add.

#### Scenario: Add from Settings
- **WHEN** the user presses `q` in Settings, types `Call Sam tomorrow at 4pm @call` and presses Enter
- **THEN** a task "Call Sam" is in the Inbox due tomorrow at 16:00 with the label call, the toast reads "Added to Inbox · Open", and the field is empty and still focused

#### Scenario: Add in a project
- **WHEN** the palette is opened from the project "Home" and switched to Add with `+`, and the user adds `Fix the tap`
- **THEN** the task is created in Home, and the Project row shows "Home" before Enter

#### Scenario: Offline
- **WHEN** the device is offline and the user adds a task from Add mode
- **THEN** the task appears at once in its list and syncs when the connection returns

#### Scenario: Field rows follow the line
- **WHEN** a project "Home renovation" with no sections and a label "call" exist and the user types `Call Mia about the tiles tomorrow 5pm #HomeRenovation @call p2`
- **THEN** When reads tomorrow at 17:00, Project "Home renovation", Label "call", Priority "Priority 2", Estimate shows a hint to type `+30m`, there is no Section row, and the footer reads "→ Call Mia about the tiles"

#### Scenario: Section row follows the line
- **WHEN** the project "Home" has a "Backlog" section and the user types `File the receipts /Backlog` in Add mode
- **THEN** the Section row reads "Backlog", the Project row reads "Home", and the footer reads "→ File the receipts"

#### Scenario: Keep a token as text from its row
- **WHEN** the line is `Review may report` and the user activates "Keep as text" on the When row
- **THEN** the When row shows its hint, the title reads `Review may report`, and the task has no due date

#### Scenario: Edit an unset row from the keyboard
- **WHEN** the line is `Buy primer`, the user presses `↓` twice to highlight Project and presses Tab
- **THEN** the line reads `Buy primer #` with the caret at its end and the project suggestions are open

#### Scenario: Edit an unset Section row from the keyboard
- **WHEN** the line is `Buy primer` in a project with sections, the user presses `↓` three times to highlight Section and presses Tab
- **THEN** the line reads `Buy primer /` with the caret at its end and the section suggestions are open

#### Scenario: No Section row without a section
- **WHEN** the line sets no section and the project has no sections, or the palette is in the Inbox
- **THEN** the rows have no Section row

#### Scenario: Edit the section row
- **WHEN** the line reads `File the receipts /Backlog` in Add mode and the user selects the Section row
- **THEN** `/Backlog` is selected in the field, and typing over it starts a new section token

#### Scenario: Add and open
- **WHEN** the user is in Settings, has typed `Draft the offer #Work` in Add mode and presses Shift+Enter
- **THEN** the task is created in Work, the palette closes, and the Work project opens with the new task selected and open
