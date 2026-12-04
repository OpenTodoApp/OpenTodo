# Spec Delta

## MODIFIED Requirements

### Requirement: Task detail panel
Opening a task SHALL show it as its own page at `/task/<id>` (see "Task page") for editing title, notes, project, priority, dates and every other task property, with complete, delete and close actions. The page SHALL list the properties the task has in its facts column, and offer every other property in one Add menu there (see "Task facts: what is set, and Add"). A task SHALL open from Enter on a selected row, from Open details or `Shift+Enter` in the inline editor, and from a click on a row's title when the inline editor does not apply (see `task-list-presentation` "Inline title editing"). Only a page that keeps a split SHALL show the task in the shell's panel slot beside its content instead, and only from 1024 px; below that it opens the page too. The pages that keep a split are Process the Inbox, the Inbox itself (see `inbox-triage` "Inbox list and detail"), and, for a user who chose the side panel (`appearance-preferences` "Task opening preference"), the lists of "Task details in a side panel". On the Inbox the task under the cursor shows beside the list, a click on a title shows it there instead of editing it in place, and Enter opens its page. Where another capability says the task panel or the detail panel, it means the task page, or the docked panel on a page that keeps a split.

#### Scenario: Open from the list
- **WHEN** the user presses Enter on a selected task, or taps a task's title on a touch screen
- **THEN** the task opens as its page, the address is `/task/<id>`, and nothing is docked beside the list

#### Scenario: Click edits in place on a desktop
- **WHEN** the user clicks a task's title in Today with a mouse on a 1280 px wide screen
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

### Requirement: Task panel layout
The task page SHALL show, top to bottom: a compact header with the breadcrumb (the list the task was opened from as a link back to it, the task's project, its parent tasks as Subtask path requires, and the task), the task's place in the list it was opened from ("4 / 12") with the next and previous task, a menu holding Delete, Copy link, Attach and the less frequent actions, and Close; then the content column with the task's checkbox and editable title, the notes (never clamped), the project's custom fields, the subtasks as one bordered block with their count and progress, the attachments list only when there are attachments, and the tabbed area with Comments, Activity, History and Time, the comment composer pinned to the bottom; and the facts column, which also holds Attach in its Add menu, beside the content from 1024 px and running the column's full height, above the notes below that. The docked panel of a page that keeps a split SHALL keep the earlier panel layout: the sticky header with the subtask path as its first line when the task has a parent, then the checkbox, the title, the menu (with Expand) and Close, the facet lines with Add, the custom fields, the subtasks, the attachments, the notes in full and the tabs.

#### Scenario: Delete from the header menu
- **WHEN** the user opens the header menu on the task page and chooses Delete
- **THEN** the task moves to the Trash, the page returns to the list it was opened from, and a toast offers Undo

#### Scenario: Scrolled panel keeps its context
- **WHEN** the user scrolls the task page down to the comments
- **THEN** the header with the breadcrumb, the place in the list and Close stays visible, and on a wide screen so does the facts column

#### Scenario: Long title
- **WHEN** the user opens a task whose title is wider than the content column
- **THEN** the title wraps under the checkbox and remains editable in place, and the breadcrumb shortens its last crumb with an ellipsis

#### Scenario: Back to the list from the breadcrumb
- **WHEN** the user opens a task of the project "Home" from Today on a wide screen and activates the first crumb, "Today"
- **THEN** Today shows with that task selected at the same scroll position, as with Esc or Close

#### Scenario: Opened from its own project
- **WHEN** the user opens a task from its project "Home"
- **THEN** the breadcrumb starts with "Home", once, and activating it returns to the project with the task selected

#### Scenario: No list to return to
- **WHEN** the user opens a link to a task that has no project
- **THEN** the breadcrumb starts with "Inbox" as a link, which opens the Inbox with the task selected

#### Scenario: Properties first in the panel
- **WHEN** the user opens, in the docked panel, a task with a forty-line note, two subtasks and an attachment
- **THEN** the panel body shows, top to bottom, the facet lines, the subtasks, the attachments, the whole note and the tabs, and the facet lines are at the same height as for a task without notes

#### Scenario: Facts above the notes on a narrow task page
- **WHEN** the user opens a task as a page at 768 px wide
- **THEN** the facts card is shown between the title and the notes

## REMOVED Requirements

### Requirement: Task facts column
**Reason**: It listed every property, an unset one as a quiet action, so a task with one date showed about eleven rows of what it did not have (interface guide rule 3).
**Migration**: See "Task facts: what is set, and Add": the set properties are rows, the rest are items of one Add menu.

## ADDED Requirements

### Requirement: Task facts: what is set, and Add
The task page SHALL show the properties the task has in a facts column of labelled rows, in up to four groups set apart by space and without headings, each row naming its property, in this order on every width: schedule (Do, Time sector, Start, Deadline, Reminder, Repeat), details (Priority, Estimate, Energy, Assignee, Blocked by, Blocks, Location), labels, and project (project, section, parent task, origin). A row SHALL read in the list row's words, and a value too long for its row SHALL end with an ellipsis. The project row SHALL show the task's project, or Inbox for a task in the Inbox; a task outside the Inbox without a project has none (`inbox-means-unplaced`), so Project is then offered in Add. The parent task SHALL be its row and the breadcrumb, not also a line under the title. A property without a value SHALL NOT be a row: the column SHALL end with one Add menu offering, grouped the same way, every property the task has no value for and that applies, then the attach choices (files, a link) while the task may be changed (Energy only with Energy levels on, Location only with Locations on, Time sector only with time sectors on, Assignee only when the account can assign, Section only when the project has sections; never Blocks or the origin, which follow from other tasks and the task's source). Picking a property in Add SHALL show its row, in a quiet tone with the action that sets it ("Set a deadline"), with its editor open; when that editor closes without a value the row SHALL leave again and focus SHALL return to Add. Activating a row SHALL open the same editor the facet part opens (see "Facet editors are popovers"), anchored to the row, and write the same operation. The list keys that open an editor (`d`, `Shift+N`, `b`, `e`) SHALL open the task page with that row shown and its editor open. For a viewer every row SHALL be text, and there SHALL be no Add menu. Below 768 px the phone task page SHALL show the facts (see `phone-ui` "What a task could have, in one Add row").

#### Scenario: A task with one date
- **WHEN** a repeating task due on 28 December, with no other property than its project, is opened on a 1280 px screen
- **THEN** the column reads Do · 28 Dec and Repeat · every month on day 28, then Add, with no heading and no row such as "Set a start", "Add a place" or "No project", and Add offers Project and Attach

#### Scenario: Add a deadline
- **WHEN** the user opens Add on that page and picks Deadline
- **THEN** a Deadline row appears with the When editor open on its Deadline segment anchored to it, and a picked date reads in the row afterwards

#### Scenario: Add closed empty
- **WHEN** the user picks Priority in Add and closes its editor without choosing one
- **THEN** the Priority row is gone and focus is on Add

#### Scenario: Deadline from the list
- **WHEN** a task is selected in Today and the user presses `d`
- **THEN** the task's page opens with a Deadline row and the When editor on its Deadline segment, the date field focused

#### Scenario: At most seven things
- **WHEN** a task with a title and a project only is opened
- **THEN** the column shows at most seven rows, every one with a value, and one Add menu

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens one of its tasks
- **THEN** the facts read as text, no row opens an editor, no unset fact is listed and there is no Add menu
