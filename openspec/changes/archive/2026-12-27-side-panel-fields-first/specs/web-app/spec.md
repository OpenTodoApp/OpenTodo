## MODIFIED Requirements

### Requirement: Task panel layout
The task page SHALL show, top to bottom: a compact header with the breadcrumb (the list the task was opened from as a link back to it, the task's project, its parent tasks as Subtask path requires, and the task), the task's place in the list it was opened from ("4 / 12") with the next and previous task, a menu holding Delete, Copy link, Attach and the less frequent actions, and Close; then the content column with the task's checkbox and editable title, the notes (never clamped), the project's custom fields, the subtasks as one bordered block with their count and progress, the attachments list only when there are attachments, and the tabbed area with Comments, Activity, History and Time, the comment composer pinned to the bottom; and the facts column, which also holds Attach in its Add menu, beside the content from 1024 px and running the column's full height, above the notes below that. The docked panel of a page that keeps a split SHALL keep the earlier panel layout: the sticky header with the subtask path as its first line when the task has a parent, then the checkbox, the title, the menu (with Expand) and Close, the facet lines with Add, the custom fields, the subtasks, the attachments, the notes in full and the tabs, with a hairline under the facet lines; except that while the docked panel's body is at least 48 rem wide its facet lines with Add SHALL stand in a column at its trailing side, apart by a hairline, taking two fifths of the body and at least 16 rem, and the custom fields, the subtasks, the attachments and the notes SHALL take the rest beside them; the tabs follow under both.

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

#### Scenario: A docked task at its usual width
- **WHEN** the user opens "Get three quotes for the kitchen" (today 10:00, reminder 09:45, Home renovation, 1 h) from Today on a 1900 px screen with the side panel at its default width
- **THEN** the panel shows the facet lines (the project, "Today 10:00", the estimate) ending with Add, each on one line, then a hairline, then the subtasks and the notes at the panel's full width

#### Scenario: A docked task with its facts beside it
- **WHEN** the user opens "Get three quotes for the kitchen" on a 1900 px screen with the side panel widened with its handle to 1000 px
- **THEN** the panel shows the subtasks and the notes on its left, and on its right a column of about 380 px holding the facet lines ending with Add
