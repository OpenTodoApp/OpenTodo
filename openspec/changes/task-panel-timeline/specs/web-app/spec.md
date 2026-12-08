## MODIFIED Requirements

### Requirement: Task panel layout
The task page SHALL show, top to bottom: a compact header with the breadcrumb (the list the task was opened from as a link back to it, the task's project, its parent tasks as Subtask path requires, and the task), the task's place in the list it was opened from ("4 / 12") with the next and previous task, a menu holding Delete, Copy link, Attach, Version history, Time entries (while time tracking is on) and the less frequent actions, and Close; then the content column with the task's checkbox and editable title, the notes (never clamped), the project's custom fields, the subtasks as one bordered block with their count and progress, the attachments list only when there are attachments, and the task's timeline (see "Task timeline"), the comment composer pinned to the bottom; and the facts column, which also holds Attach in its Add menu, beside the content from 1024 px and running the column's full height, above the notes below that. The docked panel of a page that keeps a split SHALL keep the earlier panel layout: the sticky header with the subtask path as its first line when the task has a parent, then the checkbox, the title, the menu (with Expand) and Close, the facet lines with Add, the custom fields, the subtasks, the attachments, the notes in full and the timeline.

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

### Requirement: Task panel facets
The panel SHALL group the task's properties into up to five facet lines, each with a leading icon and parts separated by a middle dot: Where (project › section, the parent task, the origin), When (do on, repeat, deadline, start, evening, reminders, zone), How (priority, estimate, and the tracked time while time tracking is on and the task has tracked time or a running entry), Labels (the label chips) and Who (assignee, blocked by, blocks). Where, When and How SHALL always be shown; Labels SHALL be shown when the task has a label, and Who when any of its parts has a value. The tracked part SHALL read like the row chip ("35m tracked", ticking while an entry runs) and SHALL open the task's Time entries. A part SHALL read with the words the list row uses for the same fact.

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
