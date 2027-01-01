## MODIFIED Requirements

### Requirement: Inline title editing
In the list layout of the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels and places, a qualifying fine-pointer click on the title of the row that was already selected when the press began SHALL turn its title into a text field in place, with the caret where the user clicked ("A click selects the row, a second click edits its title"). This SHALL hold with the task page preference, beside the side panel and in the Inbox's split alike. `F2` on a selected editable row SHALL open the same editor with the caret at the end. Enter or a click outside the row SHALL save the title and end editing without opening an add field. Esc SHALL discard the title change and leave the row selected. `Shift+Enter` SHALL save and open the task with the caret at the end of its notes, as `Shift+Enter` in quick add starts a new task's notes (#4096). Only one row SHALL be edited inline at a time. Pressing and moving in its field selects text, and the other rows stay draggable. Edits SHALL apply locally at once, work offline and converge per field like any title edit, also while the side panel shows the same task. Viewers SHALL never get the inline editor. Under the account's "Open details" choice ("Click a task to: the account's choice and the server's default") a click SHALL never start the editor; `F2` and **Edit** still do. The row's controls keep their own actions.

The existing single-row actions menu SHALL offer **Edit** in those lists for one writable task or subtask. On touch, the menu is reachable with the existing hold gesture and through More actions where available. The action SHALL select the row and focus the title field in the same row without opening the task. The compact touch editor SHALL provide visible and accessible **Save** and **Cancel** controls. It uses the existing title operation, leaves the checkbox and nesting controls in place and restores focus to the list after saving or cancelling. The bulk menu and viewers SHALL have no Edit action.

In the phone preview below 768 px, a short left swipe released at 48 px or more and below 96 px on a writable row SHALL open and focus its compact title editor during the release gesture. The pencil is feedback during the swipe. A release at 96 px or more SHALL open Schedule. The title swipe SHALL be unavailable during bulk selection or while the row is editing, and SHALL not open the task page.

#### Scenario: Fix a typo in place
- **WHEN** "Renew pasport" is the selected row and the user clicks inside its title between "pas" and "port", types `s` and presses Enter
- **THEN** the title is "Renew passport", no panel or page opened, and the row stays selected

#### Scenario: Cancel
- **WHEN** the user is editing a title inline and presses Esc
- **THEN** the title is unchanged, the editor closes and the row is still selected

#### Scenario: Keyboard start
- **WHEN** a row is selected with `j` and the user presses `F2`
- **THEN** the row's title becomes editable with the caret at the end

#### Scenario: Open the details from the editor
- **WHEN** the user is editing inline and presses `Shift+Enter`
- **THEN** the title is saved, the task opens, and the caret is at the end of its notes, also when the panel was already showing that task

#### Scenario: Edit beside the side panel
- **WHEN** the side panel shows "Order the tiles", its row is selected, and the user clicks its title in the list, types " and grout" and presses Enter
- **THEN** the row's title is edited in place, the panel's title reads "Order the tiles and grout", and the panel stays open on it

#### Scenario: Panel open means switch
- **WHEN** the panel shows one task and the user clicks another task's title
- **THEN** the panel shows the clicked task and no inline editor opens

#### Scenario: Phone
- **WHEN** the user taps a task's title on a 390 px wide touch screen
- **THEN** the task opens as its page as before, and no title field opens

#### Scenario: Edit a subtask from the row menu on a phone
- **WHEN** the user holds an editable subtask in a manually ordered project on a 390 px touch screen, chooses **Edit**, changes the title and taps Save
- **THEN** the field starts focused in the subtask's existing row, the task remains in the same tree position, and the title is saved without opening the task

#### Scenario: Short and full left swipes on a phone
- **WHEN** the user swipes a writable row 60 px left
- **THEN** the row opens and focuses the compact title editor on release
- **WHEN** the user swipes a row 100 px left
- **THEN** the existing Schedule sheet opens

#### Scenario: Cancel a title edit on touch
- **WHEN** the user changes the inline draft and taps Cancel
- **THEN** the original title remains and the row receives focus

#### Scenario: Viewer on touch
- **WHEN** a viewer holds a subtask in a shared project
- **THEN** the action menu has no **Edit** and a tap can still open the subtask

#### Scenario: Title editing is a separate choice on a hybrid
- **WHEN** a user taps a title with a finger on a 1024 px tablet with a mouse connected
- **THEN** the tap opens the task as before and the same row's **Edit** menu action remains available only for editable tasks

#### Scenario: Saving an existing title leaves creation idle
- **WHEN** a user edits a nested subtask inline, changes the title and presses Enter
- **THEN** the title saves, the row stays at the same level, focus returns to the list, and neither a new task nor an add field appears

#### Scenario: Viewer
- **WHEN** a viewer of a shared project clicks the title of the selected row
- **THEN** no title field opens and the row stays selected

#### Scenario: Preference to open details
- **WHEN** a device had stored the old device preference "Click a task to: Open details", the account's choice is "Select, then edit the title", and the user clicks the title of a row that is not selected with the task page preference
- **THEN** the row is selected and no page opens, as on the account's other devices

#### Scenario: Selecting text does not drag
- **WHEN** the user is editing a title inline in a manually ordered list and drags across the words in its field
- **THEN** the words are selected, the row does not move, and every other row can still be dragged

#### Scenario: Empty area opens the panel
- **WHEN** a user with the side panel clicks a row in the space between its title and its project name
- **THEN** the row is selected and the task shows in the panel, and no inline editor opens

#### Scenario: Empty area with "Open details"
- **WHEN** a device had stored the old device preference "Click a task to: Open details", the account's choice is "Select, then edit the title", and the user clicks a row's left padding with the task page preference
- **THEN** the row is selected and no page opens

#### Scenario: Controls keep their actions
- **WHEN** the user clicks a row's checkbox, its chevron or its revealed More action
- **THEN** the task completes, its subtasks fold, or the row menu opens, and no title field opens

#### Scenario: A drag does not open
- **WHEN** the user presses a row's empty area, drags it to another place in a manually ordered list and releases
- **THEN** the task moves and the panel does not open
