## MODIFIED Requirements

### Requirement: Task detail panel
Opening a task SHALL show it as its own page at `/task/<id>` (see "Task page") for editing title, notes, project, priority, dates and every other task property, with complete, delete and close actions. The page SHALL list the properties the task has in its facts column, and offer every other property in one Add menu there (see "Task facts: what is set, and Add"). A task SHALL open from Enter on a selected row, from a double-click on a row, from Open task in an expanded row, from Open details or `Shift+Enter` in the desktop inline editor, from a finger tap or a click below 768 px, and from a click on a row under the account's "Open details" choice (`task-list-presentation` "Click a task to: the account's choice and the server's default"). Fine-pointer selection and editing in eligible lists follow `task-list-presentation` "A click selects the row, a second click edits its title". Enter in an already active inline editor saves the edit and closes the editor, as defined by "Inline title editing". Only a page that keeps a split SHALL show the task in the shell's panel slot beside its content instead, and only from 1024 px; below that it opens the page too. The pages that keep a split are Process the Inbox, the Inbox itself (see `inbox-triage` "Inbox list and detail"), and, for a user who chose the side panel (`appearance-preferences` "Task opening preference"), the lists and the calendar views of "Task details in a side panel". In the Inbox split the task under the cursor shows beside the list and Enter opens its page. Where another capability says the task panel or the detail panel, it means the task page, or the docked panel on a page that keeps a split.

#### Scenario: Open from the list
- **WHEN** the user presses Enter on a selected task, or taps a task's title on a touch screen
- **THEN** the task opens as its page, the address is `/task/<id>`, and nothing is docked beside the list

#### Scenario: Click selects on a desktop
- **WHEN** the user clicks a task's title in Today with a mouse on a 1280 px wide screen, and a moment later clicks it again
- **THEN** the first click selects the row and the task page does not open; the second makes the title editable in the list

#### Scenario: Click edits in place on a desktop
- **WHEN** a task is selected in Today and the user clicks its title with a mouse on a 1280 px wide screen
- **THEN** the title becomes editable in the list and the task page does not open

#### Scenario: Empty task shows few things
- **WHEN** the user opens a task with a title, a project and nothing else
- **THEN** the facts column lists the project and one Add menu, no row reads as an unset property such as "Set a deadline", and no empty form field is shown

#### Scenario: Open on a phone
- **WHEN** the user opens a task from Today on a 390×844 phone
- **THEN** the task page fills the screen with Back to Today in the bar, the facts under the notes, and no tab bar or add button

#### Scenario: Drag the handle to close
- **WHEN** the user opens a task on a 390 px phone
- **THEN** it opens as its page with no handle and no scrim, and Back in the bar returns to the list where it was

#### Scenario: Reading comments does not close the sheet
- **WHEN** the user scrolls the task page down to the comments and drags down on a comment
- **THEN** the page scrolls and nothing closes

#### Scenario: Scrim and Close
- **WHEN** the user chooses Close on the task page, or Back on a phone
- **THEN** the list it was opened from shows with the task's row selected

#### Scenario: Triage keeps its split
- **WHEN** the user presses Enter on the card in Process the Inbox on a 1280 px wide screen
- **THEN** the task opens in the panel beside the card, and Escape closes it and returns to the card

#### Scenario: The Inbox keeps its split
- **WHEN** the user selects a task in the Inbox on a 1280 px wide screen, then presses Enter
- **THEN** the task shows in the panel beside the list, then opens as its page at `/task/<id>`

#### Scenario: Side panel chosen
- **WHEN** a user who chose the side panel presses Enter on a selected task in Today on a 1280 px wide screen
- **THEN** the task shows in the panel beside Today and no page opens

### Requirement: Task details in a side panel
For a user who chose the side panel (`appearance-preferences` "Task opening preference"), the following lists SHALL keep a side panel in the shell's panel slot from 1024 px of screen width: Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, Next, Waiting, projects (list, board and timeline), labels, places, the Filter view and saved views. The panel SHALL show the docked task as "Task panel layout" describes it: the checkbox, the title, the menu with Expand, Close, the notes, the facets, the custom fields, the subtasks, the attachments and the Comments, Activity, History and Time tabs.

The panel SHALL be either open or closed. Its state SHALL be kept on the device across lists and reloads, and it SHALL be open the first time.

While the panel is open:
- A first click on a task's row or title (it selects the row), Enter on a selected row whose task is not shown, and moving the cursor (`j`, `k`, the arrow keys) SHALL show that task in the panel. While rows are ticked for a bulk action the panel SHALL keep its task.
- A separate qualifying click on the selected title, `F2`, or the **Edit** menu action SHALL edit in place where the list has the inline editor, and the panel SHALL keep showing the task (`task-list-presentation` "Inline title editing").
- Focus SHALL stay on the list when the panel follows the cursor, after a key and after a click on a row alike; the panel takes focus only when the user moves into it.
- Following the cursor SHALL cost the list what moving the cursor costs without the panel: one render of the list and of the two rows whose selection changed per move, at any list size.
- Enter on the row whose task is shown SHALL open the task page.
- With no task shown the panel SHALL read "No task selected" and "Select a task to see its details here." (the Inbox keeps its own sentence, `inbox-triage` "Inbox list and detail"), with the same Close and resize handle. A list with no rows SHALL show no empty pane.

The panel SHALL never close by itself. Escape on the list and a click on the empty part of the list clear the cursor and leave the panel as it is. Completing the shown task and ticking rows leave it too. Going to another list leaves the panel open, showing "No task selected" until a task is chosen there. A task that is deleted leaves the empty pane in its place. Only the panel's Close button, or Escape while focus is inside the panel, SHALL close it.

While the panel is closed:
- Moving the cursor SHALL show nothing.
- A click that selects a different row, a direct tap to open, Enter on a selected row, Open details, a task chosen in the command palette, and a link to a task in a note SHALL open the panel again with that task. Editing the selected title leaves the panel closed.

Below 1024 px, and on the screens not listed (dashboards, the review screens, Close the day), a task SHALL open as its page whatever the preference. Expanding a row's details in place (`task-list-presentation` "Expanded rows") SHALL work as it does without the panel, and the rows SHALL lay out by their own width as the panel narrows the list. The panel SHALL read and edit the task through the same operations as the task page, so it works offline and converges like any edit.

The calendar's Day, Week, Month and Plan, in Calendar and in a project's Calendar layout, SHALL keep the side panel in the same slot from the same width, sharing it with the planning list ("Plan from a list"):
- Opening a task there (a double-click, a second tap, a click under "Open details", Enter, the task menu's Open) SHALL show it in the panel, in place of the planning list when that is open. The calendar SHALL NOT show the empty pane, and selecting a task SHALL NOT replace the planning list.
- While the panel shows a task, selecting another task in the calendar SHALL show that task, as moving the cursor does in a list.
- Closing the task (its Close, or Escape in the calendar) SHALL empty the slot, and SHALL bring the planning list back when it was open before the task replaced it.
- Below that width a task SHALL open as its page there as before, and the dashboards, the review screens and Close the day SHALL keep opening the page whatever the preference.

#### Scenario: Click shows the task beside a project
- **WHEN** a user with the side panel opens a project on a 1440 px wide screen and clicks the title of "Order the tiles"
- **THEN** "Order the tiles" is selected and shows in the panel beside the list with its notes, subtasks and Comments tab, the title is not edited in place, and no page opens

#### Scenario: A second click edits beside the panel
- **WHEN** the panel shows "Order the tiles", its row is selected, and the user clicks its title again
- **THEN** the title becomes a text field in the list and the panel still shows "Order the tiles"

#### Scenario: The panel follows the keyboard
- **WHEN** the panel shows a task in a label's list and the user presses `j` twice
- **THEN** the panel shows the task two rows down, and focus stays on the list

#### Scenario: Never closes by itself
- **WHEN** the panel shows a task in Upcoming and the user presses Escape on the list, clicks the empty space under the last row, then completes the shown task with its checkbox
- **THEN** no row is selected and the panel still shows the task, now completed

#### Scenario: Closed stays closed
- **WHEN** the user closes the panel with its Close button, moves the cursor with `j` and `k`, and reloads the page
- **THEN** no panel opens at any point

#### Scenario: Reopen with a click or Enter
- **WHEN** the panel is closed and the user selects a task with `j` and presses Enter
- **THEN** the panel opens with that task, and a second Enter opens the task's page at `/task/<id>`

#### Scenario: Edit a selected title while the panel is closed
- **WHEN** the panel is closed, the user selects an editable task with `j`, then clicks its selected title with a fine pointer
- **THEN** the title becomes editable inline and the panel stays closed

#### Scenario: Escape inside the panel
- **WHEN** focus is in the panel's Comments tab and the user presses Escape outside a text field
- **THEN** the panel closes, focus returns to the list, and moving the cursor opens nothing

#### Scenario: Another list
- **WHEN** the panel shows a task in Today and the user goes to the Filter view
- **THEN** the panel stays open beside the results and reads "No task selected" until the user selects a result

#### Scenario: Offline edit in the panel
- **WHEN** the device is offline and the user changes the shown task's notes in the panel
- **THEN** the change applies at once, and reaches the other devices on the next sync like an edit on the task page

#### Scenario: Narrow window
- **WHEN** a user with the side panel presses Enter on a selected task in a 900 px wide window
- **THEN** the task opens as its page and no panel is shown

#### Scenario: A task from the calendar takes the planning list's place
- **WHEN** a user with the side panel has the planning list open in Week on a 1280 px screen and double-clicks the block of "Call the bank"
- **THEN** "Call the bank" shows in the panel in place of the planning list, and no page opens

#### Scenario: Calendar keeps its planning list
- **WHEN** the panel shows "Call the bank" in Week after replacing the planning list, and the user clicks the panel's Close
- **THEN** the planning list shows in the slot again

#### Scenario: A project's Calendar layout
- **WHEN** a user with the side panel double-clicks a task in a project's Calendar layout on a 1280 px screen
- **THEN** the task shows in the panel beside the calendar and the project page stays

#### Scenario: The calendar on a phone
- **WHEN** a user with the side panel taps a task twice in Day on a 390 px wide phone
- **THEN** the task opens as its page as before

#### Scenario: A row still expands in place
- **WHEN** the panel shows a task and the user presses → on another selected row of the same list
- **THEN** that row's details open under it in the list, and the panel shows the selected row's task

#### Scenario: Expand the row beside the panel
- **WHEN** a device had stored the old device preference "Click a task to: Expand the row", the panel is open in Today and the user clicks the title of "Order the tiles"
- **THEN** the row is selected and its details stay hidden, the panel shows "Order the tiles", and focus stays on its row

#### Scenario: Expand the row with the panel closed
- **WHEN** a device had stored the old device preference "Click a task to: Expand the row", the panel is closed and the user clicks the title of "Order the tiles"
- **THEN** the row is selected, its details stay hidden, and the panel opens with "Order the tiles"

#### Scenario: Following a large list
- **WHEN** the panel is open beside a project of 2,000 tasks and the user presses `j` three times
- **THEN** each press shows the next task in the panel, draws the list once and re-renders two rows
