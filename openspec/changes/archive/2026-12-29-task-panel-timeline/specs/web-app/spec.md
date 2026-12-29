## MODIFIED Requirements

### Requirement: Task panel layout
The task page SHALL show, top to bottom: a compact header with the breadcrumb (the list the task was opened from as a link back to it, the task's project, its parent tasks as Subtask path requires, and the task), the task's place in the list it was opened from ("4 / 12") with the next and previous task, a menu holding Delete, Copy link, Attach, Version history, Time entries (while time tracking is on) and the less frequent actions, and Close; then the content column with the task's checkbox and editable title, the notes (never clamped), the project's custom fields, the subtasks as one bordered block with their count and progress, the attachments list only when there are attachments, and the task's timeline (see "Task timeline"), the comment composer pinned to the bottom; and the facts column, which also holds Attach in its Add menu, beside the content from 1024 px and running the column's full height, above the notes below that. The docked panel of a page that keeps a split SHALL keep the earlier panel layout: the sticky header with the subtask path as its first line when the task has a parent, then the checkbox, the title, the menu (with Expand) and Close, the facet lines with Add, the custom fields, the subtasks, the attachments, the notes in full and the timeline, with a hairline under the facet lines. While the docked panel's body is at least 48 rem wide its facet lines with Add SHALL stand in a column at its trailing side, apart by a hairline, taking two fifths of the body and at least 16 rem, and the custom fields, the subtasks, the attachments and the notes SHALL take the rest beside them; the timeline follows under both.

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
- **THEN** the panel body shows, top to bottom, the facet lines, the subtasks, the attachments, the whole note and the timeline, and the facet lines are at the same height as for a task without notes

#### Scenario: Facts above the notes on a narrow task page
- **WHEN** the user opens a task as a page at 768 px wide
- **THEN** the facts card is shown between the title and the notes

#### Scenario: A docked task at its usual width
- **WHEN** the user opens "Get three quotes for the kitchen" (today 10:00, reminder 09:45, Home renovation, 1 h) from Today on a 1900 px screen with the side panel at its default width
- **THEN** the panel shows the facet lines (the project, "Today 10:00", the estimate) ending with Add, each on one line, then a hairline, then the subtasks and the notes at the panel's full width

#### Scenario: A docked task with its facts beside it
- **WHEN** the user opens "Get three quotes for the kitchen" on a 1900 px screen with the side panel widened with its handle to 1000 px
- **THEN** the panel shows the subtasks and the notes on its left, and on its right a column of about 380 px holding the facet lines ending with Add


### Requirement: Task panel facets
The panel SHALL group the task's properties into up to five facet lines, each with a leading icon and parts separated by a middle dot: Where (project › section, the parent task, the origin, except an import's origin without a link), When (do on, repeat, deadline, start, evening, reminders, zone), How (priority, estimate, and the tracked time while time tracking is on and the task has tracked time or a running entry), Labels (the label chips) and Who (assignee, blocked by, blocks). Where, When and How SHALL always be shown; Labels SHALL be shown when the task has a label, and Who when any of its parts has a value. The tracked part SHALL read like the row chip ("35m tracked", ticking while an entry runs) and SHALL open the task's Time entries. A part SHALL read with the words the list row uses for the same fact. With a stored task fields layout (see `appearance-preferences` "Task fields preference"), every Always field that applies SHALL be a part while the person may change the task, the faint placeholder of an unset part where it has no value, the parts of each line SHALL follow the person's order, and the lines SHALL follow the order of their first field. An import's origin without a link ("Imported from Todoist") SHALL NOT be a part of the Where line: it SHALL be shown as one quiet line at the foot of the panel's properties, after the notes, while an origin with a link keeps its part in Where.

#### Scenario: Full task reads as four lines
- **WHEN** the user opens a task due tomorrow at 09:00 that repeats every 3 months, has a deadline in 9 days, a start two days ago, two reminders, priority 2, a 2 h estimate, no label and no tracked time, is assigned to the user and waits for "Collect the numbers", in "Website launch › Doing"
- **THEN** the panel shows exactly four facet lines: "Website launch › Doing"; "Tomorrow 09:00 · every 3 months · deadline Sun 25 Oct, 9 days · since Wed 14 Oct · 2 reminders"; "P2 · 2 h"; "You · waits for Collect the numbers"

#### Scenario: Labels on their own line
- **WHEN** the user opens a task with no priority, a 30 min estimate and the label "errand"
- **THEN** the How line reads "Priority · 30m" with "Priority" in the faint tone, and the next line holds the "errand" chip alone

#### Scenario: Tracked time on the How line
- **WHEN** the user opens a task with priority 2, a 2 h estimate and 35 minutes tracked, and activates "35m tracked"
- **THEN** the How line reads "P2 · 2 h · 35m tracked", and the task's Time entries open with the entries and the total

#### Scenario: Facet without values is hidden
- **WHEN** a task has no assignee, no blockers and nothing waits for it
- **THEN** no Who line is shown, and "Assignee" and "Blocked by" are offered in the Add menu

#### Scenario: Same words as the row
- **WHEN** a task is due today, repeats every day and is marked for the evening
- **THEN** its When line starts "Today · evening · every day", in the date tone the row uses

#### Scenario: Origin opens its source
- **WHEN** the user presses Enter on the origin part of a task captured from `https://example.org/post`
- **THEN** the page opens in a new tab, no editor opens, the panel stays as it was, and Remove origin in the panel's header menu clears the origin as one offline-capable write

#### Scenario: Viewer reads the lines
- **WHEN** a viewer of a shared project opens one of its tasks
- **THEN** the facet lines render as text, no part opens an editor, and the Add menu is absent

#### Scenario: Import origin without a link at the foot
- **WHEN** the user opens a task imported from Todoist, whose origin has no link
- **THEN** the Where line shows its project without the origin, and "Imported from Todoist" is one quiet line after the notes

#### Scenario: Import origin with a link stays
- **WHEN** the user opens a task imported from Trello, whose origin links to the card
- **THEN** "Imported from Trello" is a part of the Where line that opens the card

#### Scenario: Layout in the panel
- **WHEN** the person's layout has Start, Do, Deadline and Labels Always, in that order, every other field If set, and they open a task due today in "Casa › Documenti" with priority 2
- **THEN** the lines read, in order, When "Start · Today · Deadline" with Start and Deadline faint, Labels with its faint placeholder, How "P2", Where "Casa › Documenti" (the other fields keep the default order, Priority before Project)

### Requirement: Task panel comment composer
The comment composer SHALL be pinned to the bottom of the task page's content column (of the panel when docked), under the task's timeline, resting as a single line that expands to the full composer (the rich-text editor, attach, the submit key hint and the round Send control of the shared composer frame, see `comments` "Composer behaviour") when focused, when it holds a draft or a reply target, or when `Shift+C` is pressed; `Shift+C` SHALL close the task's Version history or Time entries when one is open, scroll the timeline to its end and focus the composer. The editor's own keys SHALL apply only while the composer has focus and SHALL never fire a page shortcut.

#### Scenario: Shortcut to the composer
- **WHEN** the task's Version history is open and the user presses `Shift+C` outside a text field
- **THEN** Version history closes, the timeline shows its newest entries, and the composer is expanded with the editor and has focus

#### Scenario: Composer without scrolling
- **WHEN** a task with thirty comments is opened
- **THEN** the composer line is visible at the bottom of the page before the user scrolls

#### Scenario: At rest
- **WHEN** a task without a draft is opened and nothing is focused
- **THEN** the composer is one line reading "Write a comment…" with no buttons under it, and the Comments list has the space the full composer used

#### Scenario: Editor keys stay in the editor
- **WHEN** the composer has focus and the user presses `c` or `1`
- **THEN** the character is typed into the comment and the task is neither completed nor reprioritised

### Requirement: Task panel in viewer mode
For a viewer of a shared project every property row SHALL render as read-only text without an editor, the header SHALL omit Complete and Delete, and the timeline's comment composer SHALL remain writable because viewers may comment.

#### Scenario: Viewer opens a task
- **WHEN** a viewer opens a task in a shared project
- **THEN** the properties cannot be edited, a read-only note is shown, and the comment composer is available

### Requirement: Task details in a side panel
For a user who chose the side panel (`appearance-preferences` "Task opening preference"), the following lists SHALL keep a side panel in the shell's panel slot from 1024 px of screen width: Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, Next, Waiting, projects (list, board and timeline), labels, places, the Filter view and saved views. The panel SHALL show the docked task as "Task panel layout" describes it: the checkbox, the title, the menu with Expand, Close, the notes, the facets, the custom fields, the subtasks, the attachments and the timeline with its composer ("Task timeline").

The panel SHALL be either open or closed. Its state SHALL be kept on the device across lists and reloads, and it SHALL be open the first time.

While the panel is open:
- A first click on a task's row or title (it selects the row), Enter on a selected row whose task is not shown, and moving the cursor (`j`, `k`, the arrow keys) SHALL show that task in the panel. While rows are ticked for a bulk action the panel SHALL keep its task.
- A separate qualifying click on the selected title, `F2`, or the **Edit** menu action SHALL edit in place where the list has the inline editor, and the panel SHALL keep showing the task (`task-list-presentation` "Inline title editing").
- Focus SHALL stay on the list when the panel follows the cursor, after a key and after a click on a row alike; the panel takes focus only when the user moves into it.
- Following the cursor SHALL cost the list what moving the cursor costs without the panel: one render of the list and of the two rows whose selection changed per move, at any list size.
- Enter on the row whose task is shown SHALL open the task page.
- With no task shown the panel SHALL read "No task selected" and "Select a task to see its details here." (the Inbox keeps its own sentence, `inbox-triage` "Inbox list and detail"), with the same Close and resize handle. A list with no rows SHALL show no empty pane. For a user who never chose how tasks open (the empty preference, which reads as the side panel), the panel SHALL take no room while it shows no task: the list keeps the whole width, and the panel appears beside it when a task is shown.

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
- **THEN** "Order the tiles" is selected and shows in the panel beside the list with its notes, subtasks and its timeline ending at the composer, the title is not edited in place, and no page opens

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
- **WHEN** focus is in the panel's timeline and the user presses Escape outside a text field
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

#### Scenario: The default panel waits for a task
- **WHEN** a user who never chose how tasks open views Today at 1500 px with nothing selected, then clicks a task's row
- **THEN** the list takes the whole width with no "No task selected" pane, and after the click the task shows in the panel beside the list

## ADDED Requirements

### Requirement: Task timeline
The task page, the docked panel and the phone's task page SHALL show one timeline under the task's content, oldest first and ending at the composer: comment threads in full, and the task's changes as grouped runs (`activity-log` "Grouped activity runs") in time order, starting with its creation. A comment SHALL appear once, as its thread. It reads local data, so it works offline with unsent changes marked pending.

#### Scenario: Comments among changes
- **WHEN** a task was created on Monday, Bob commented on Tuesday, the user changed its date on Wednesday and Ada replied on Thursday
- **THEN** the timeline reads: created Monday; Bob's thread with Ada's reply; the date change on Wednesday; and the composer under it

#### Scenario: A burst of changes
- **WHEN** the user renamed the task and changed its due date and priority within two minutes
- **THEN** the timeline shows one run "You renamed the task and changed the due date and priority" that expands to three events

#### Scenario: Offline
- **WHEN** the device is offline and the user changes the priority and comments
- **THEN** both appear at the end of the timeline at once, marked as pending until they are sent

#### Scenario: Older entries
- **WHEN** the device holds only recent changes of a long-lived task and is online
- **THEN** "Show older" at the top of the timeline loads earlier changes from the server above the first entry, without moving the entry in view

### Requirement: Timeline filter
The timeline SHALL have a filter of two options, All and Comments, under its heading "Activity", with the comment count on Comments; All SHALL be the default and the choice SHALL be remembered on the device only. Comments SHALL show the threads alone. The heading and the filter SHALL stay pinned under the panel header once scrolled to, and changing the filter SHALL NOT move them or make the panel jump; the panel SHALL remain one scroll region.

#### Scenario: Comments only
- **WHEN** the user chooses Comments on a task with 4 comments and 20 changes
- **THEN** the timeline lists the four threads with the composer under them, and another task opened on this device also shows Comments

#### Scenario: Pinned while reading
- **WHEN** the user has scrolled the panel to the 10th of 14 comments and chooses All
- **THEN** the heading and filter stay under the header at the same position, and the entries around the 10th comment stay in view

#### Scenario: By keyboard
- **WHEN** the user tabs to the filter and presses the right arrow
- **THEN** Comments is chosen and announced as "Comments, 4 comments, selected"

### Requirement: Version history and Time entries from the task
The task's header menu SHALL offer Version history and, while time tracking is on, Time entries. Each SHALL open in a dialog over the task (a bottom sheet on a phone) and return focus to where it was opened on close. Version history SHALL hold the task's versions and restore actions (`trash-and-history` "Revision history"); Time entries SHALL hold its entries, total, Start or Stop and manual entries (`time-tracking` "Time tab and manual entries").

#### Scenario: Restore from Version history
- **WHEN** the user opens the task's menu, chooses Version history and restores yesterday's title
- **THEN** the title is restored, the dialog closes with the title shown, and the change appears at the end of the timeline

#### Scenario: Time entries without tracked time
- **WHEN** a task has no tracked time and the user chooses Time entries from its menu, enters `45m` and saves
- **THEN** one entry of 45 minutes is added, and the How line reads "45m tracked"

#### Scenario: Time tracking off
- **WHEN** the workspace has time tracking off
- **THEN** the task's menu has no Time entries item and the How line no tracked part

#### Scenario: Escape
- **WHEN** Time entries is open from the How line and the user presses Escape
- **THEN** the dialog closes and focus is back on "35m tracked"

## REMOVED Requirements

### Requirement: Task panel tabs
**Reason**: The four tabs split one story into four places. Comments and Activity are one timeline ("Task timeline"), History and Time open from the task's menu and its How line ("Version history and Time entries from the task").
**Migration**: The remembered tab (`ot.taskTab`) is read once: `comments` becomes the Comments filter, `activity` All, and `history` and `time` All; then it is no longer written. A link or a screen that asked for a tab (Statistics' time entries) opens the task with Time entries open.

### Requirement: Conversation tabs stay reachable
**Reason**: There is no tab bar any more; the timeline's heading and filter stay pinned instead ("Timeline filter").
**Migration**: None for data. The pinned heading behaves as the pinned tab bar did.
