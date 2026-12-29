# bulk-actions Specification

## Purpose
Lets the user tick several tasks in a list and complete, prioritise, label, reschedule, move, assign or trash them in one step, written as one batch of operations that can be undone in one step.

## Requirements

### Requirement: Select tasks with the keyboard
In a task list `x` or Space SHALL tick or untick the cursor row, `Shift+↓`/`Shift+↑` (also `Shift+J`/`Shift+K` without Vim keybindings) SHALL move the cursor and select the range from where ticking started, `Ctrl`/`⌘`+`A` SHALL tick every row once one is ticked, and Escape SHALL clear the ticks before the cursor. The cursor stays distinct from the ticked set; read-only tasks are never ticked. The selection is device interface state: no data, nothing synced.

#### Scenario: Tick and extend
- **WHEN** the cursor is on the second row and the user presses `x`, then `Shift+↓` twice
- **THEN** rows two, three and four are ticked, the cursor is on row four, and the bar reads "3 selected"

#### Scenario: Shrink the range
- **WHEN** rows two to four are ticked by extension and the user presses `Shift+↑`
- **THEN** row four is unticked, rows two and three stay ticked, and the cursor is on row three

#### Scenario: Select all
- **WHEN** one row is ticked and the user presses `Ctrl+A`
- **THEN** every row shown in the list is ticked except read-only ones, and the browser's own select-all does not run

#### Scenario: Escape order
- **WHEN** three rows are ticked, the detail panel of the cursor task is open and the user presses Escape twice
- **THEN** the first Escape closes the panel and the second clears the ticks, leaving the cursor where it was

#### Scenario: Space with no cursor
- **WHEN** no row is the cursor and the user presses Space outside a text field
- **THEN** nothing is ticked and the page scrolls as usual

### Requirement: Select with a pointer or on touch
Each row SHALL show a selection checkbox whenever any row is ticked; it SHALL NOT appear on hover or on the cursor row alone. With a pointer, `Ctrl`/`⌘`+click on a row SHALL tick it without opening it and Shift+click SHALL select the range from where ticking started. On a touch screen, selection lives on the row's grip — a marker at the row's right edge, shown only where a coarse pointer is the primary one — and the row body's own long press SHALL not tick anything (it is the actions menu's gesture; see action-menus). A tap on the grip SHALL tick the row (or untick it when it is already ticked), show the checkboxes on every row and the selection bar, and give one short haptic pulse where the device supports it; holding the grip still for the hold interval SHALL do the same, and SHALL be idempotent on a row that is already ticked. Movement on the grip SHALL start the drag immediately — a grip is never a scroll — dragging the whole ticked selection once the press is on a ticked row, with the usual lift feedback. "Select tasks" in the page's overflow menu SHALL show the checkboxes without ticking a row. The row body's press SHALL arm during the hold interval with held feedback on the row, and a long press on a row that is already ticked SHALL arm without ticking anything new; a long press on a row that is already ticked, followed by movement, SHALL start the drag of the selection once the hold has elapsed: movement before the hold is a scroll, and the drag lifts only on movement after it, never under a still finger. The checkboxes SHALL stay shown until Done in the selection bar, or until the selection is cleared or used. Checkboxes SHALL be at least 48×48 px on touch screens and announce their state, and the box SHALL occupy the same 20 px control slot as the completion circle it stands in for, drawn by the app rather than by the platform's native control, so its alignment is identical on every device. Selection is device state and never an operation; it works offline and is never synced.

#### Scenario: Range by Shift+click
- **WHEN** the user `Ctrl`+clicks the first row and Shift+clicks the fifth row
- **THEN** rows one to five are ticked and none opens

#### Scenario: Hover does not offer selection
- **WHEN** nothing is ticked and the user points at a row and clicks its round checkbox
- **THEN** the task is completed and nothing is ticked

#### Scenario: A tap on the grip starts a selection
- **WHEN** a user on a phone taps the marker at a row's right edge
- **THEN** the row is ticked, every row shows its checkbox, the selection bar appears, one haptic pulse fires, and the task did not open

#### Scenario: Long press starts a selection
- **WHEN** a user on a phone presses the row's grip and holds it still past the hold interval, then lifts
- **THEN** the row is ticked, every row shows its checkbox, the selection bar appears, one haptic pulse fires, and the task did not open

#### Scenario: The row body's long press never ticks
- **WHEN** a user on a phone holds the body of a row still past the hold interval
- **THEN** no row is ticked and no checkbox appears — the hold opens the row's actions menu instead (action-menus)

#### Scenario: Touch selection mode
- **WHEN** a user on a phone chooses "Select tasks" in the bar's overflow, ticks two rows and taps Done
- **THEN** the checkboxes hide again, the two rows stay ticked and the bar stays shown until the selection is cleared or used

#### Scenario: Hold and move drags the selection
- **WHEN** two rows are ticked and the user presses and holds one of them, waits for the hold to elapse, then moves the finger
- **THEN** the drag of both tasks starts with its usual feedback, as it did before this change, and no third row is ticked

#### Scenario: The grip drags at once
- **WHEN** a user on a phone presses a row's grip and moves it past the drag threshold without waiting for the hold
- **THEN** the drag lifts immediately — the grip never scrolls — carrying the ticked selection when the pressed row is ticked, and the row body is untouched

#### Scenario: A move before the hold is a scroll
- **WHEN** a user on a phone presses a row's body and moves past the drag threshold before the hold interval elapses
- **THEN** the page scrolls (or the swipe runs), the row is not ticked and no drag starts

#### Scenario: The checkbox sits in the row's control slot on every device
- **WHEN** a phone user enters Select mode and compares a row's selection box with where its completion circle sits
- **THEN** the box is centred in the same 20 px slot, at the same size, with no platform-specific offset

### Requirement: Where selection is available
Selection SHALL work in the Inbox, Today, Upcoming, Assigned to me, Completed, project lists and boards, label views, the Filter view and saved views. On a board `Shift+↓`/`↑` extend within the column. It SHALL NOT be offered on dashboards or in the Day and Week calendars. Navigating to another view SHALL clear the selection, and a ticked task that leaves the list (completed, moved, filtered out) SHALL leave the selection.

#### Scenario: Filter view
- **WHEN** the user runs `@errand` in the Filter view, ticks three results and presses `c`
- **THEN** the three tasks are completed and leave the results, and the bar disappears

#### Scenario: Board column
- **WHEN** a card is ticked on a board and the user presses `Shift+↓`
- **THEN** the next card of the same column is ticked

### Requirement: Selection bar and Actions menu
While tasks are ticked the list SHALL show a bar with the count (announced to assistive technology), an Actions button and Clear. `.` outside text fields SHALL open the Actions menu for the ticked tasks, or for the cursor task when nothing is ticked. Each menu item SHALL show its shortcut, and an unavailable action SHALL be disabled with the reason.

#### Scenario: Menu contents
- **WHEN** the user opens the Actions menu
- **THEN** it offers complete or reopen, priority 1–4, labels, date (today, tomorrow, next week, no date, pick a date), move to a project, move to a section, assign, and move to Trash last in the danger colour

#### Scenario: Open the menu by key
- **WHEN** four rows are ticked and the user presses `.`
- **THEN** a menu titled "4 tasks" opens with focus on its first item, and Escape returns focus to the list

#### Scenario: Unavailable with a reason
- **WHEN** the ticked tasks belong to two different projects and the user opens the Actions menu
- **THEN** "Assign" is disabled and its description says the tasks must be in one shared project

### Requirement: Actions apply to every ticked task as one batch
Complete or reopen (`c`), priority (`1`–`4`), date and move to Trash (Delete) SHALL apply to every ticked task as one batch of operations written together: the change shows at once on every affected row, is queued while offline, syncs as ordinary per-field operations and converges by last-writer-wins per task and field. Each task SHALL follow the same rules as the single-task action (recurrence, subtasks), and a task reached twice SHALL get each change once.

#### Scenario: Complete five offline
- **WHEN** the device is offline, five rows are ticked, one of them repeating every week, and the user presses `c`
- **THEN** four tasks gain a completion time, the recurring one gets a completed occurrence and moves to next week, all five changes leave the view at once and reach other devices after the next sync

#### Scenario: Mixed completion state
- **WHEN** two ticked tasks are open and one is completed and the user presses `c`
- **THEN** the two open tasks are completed and the completed one is left as it is; pressing `c` on a selection of only completed tasks reopens them

#### Scenario: Reschedule
- **WHEN** three rows are ticked and the user chooses Date → Tomorrow
- **THEN** each task is due tomorrow with its time of day kept, and tasks that had no date are due tomorrow without a time

#### Scenario: Concurrent edit converges
- **WHEN** a batch sets priority 1 on ten tasks while a phone changes the title of one of them offline, and both sync
- **THEN** every device shows that task with priority 1 and the new title

#### Scenario: Parent and subtask both ticked
- **WHEN** a parent and one of its subtasks are both ticked and the user presses Delete
- **THEN** the parent and all its subtasks are in the Trash, each with one deletion operation

### Requirement: Labels on several tasks
`L` or Labels with tasks ticked SHALL open the label picker showing labels carried by every ticked task as checked. Picking a label SHALL remove it from each ticked task when every ticked task carries it, and otherwise SHALL add it to each ticked task that lacks it, deciding from the ticked tasks as stored at the moment of the pick, not from what the picker showed, so a pick made before the picker has read the tasks acts as the checked state would have shown. While the picker is open its checks SHALL follow the ticked tasks as read: they SHALL appear when the read of the current selection lands, SHALL change after each pick, and SHALL never show the labels of an earlier selection. Each task's label array SHALL be read immediately before it is written, inside the batch, and written whole, so sequential edits on one device never lose a label; concurrent writes converge per task by last-writer-wins as for a single task.

#### Scenario: Add a label to three tasks
- **WHEN** three tasks are ticked, one already carrying "errand", and the user picks "errand"
- **THEN** the two others gain "errand", the first keeps its labels unchanged, and the picker stays open

#### Scenario: Remove a common label
- **WHEN** every ticked task carries "waiting" and the user picks the checked "waiting"
- **THEN** "waiting" is removed from each ticked task and their other labels are kept

#### Scenario: Picked before the picker has read the tasks
- **WHEN** two ticked tasks both carry "errand" and the user opens the label picker and picks "errand" before its checked marks appear
- **THEN** "errand" is removed from both tasks

#### Scenario: Checks appear in an open picker
- **WHEN** two ticked tasks both carry "errand" and the user presses `L` before the menu has read them
- **THEN** "errand" becomes checked in the open picker as soon as the tasks are read, and after the user picks it, it is removed from both and its check goes away in the same picker

### Requirement: Moves and assignments are reviewed first
Moving ticked tasks to a project or section and assigning them SHALL first show the list of changes, one per task with old → new, shared destinations marked, every item checked; Enter applies the checked items as one batch and Escape discards. A move into another sharing scope SHALL be written as the copy-and-tombstone the single-task move uses. Assign SHALL be offered only when every ticked task is in one shared project. Applied changes converge like any edit.

#### Scenario: Move with review
- **WHEN** six Inbox tasks are ticked and the user chooses Move to → "Home", unticks one in the review and presses Enter
- **THEN** five tasks are in "Home", the sixth stays in the Inbox, and the summary reads "5 of 6 changes applied"

#### Scenario: Move into a shared project
- **WHEN** the user moves two personal tasks to a shared project
- **THEN** the review shows each as "copied into <project>" marked shared, and applying it copies each task into the shared project under a new id with the original in the Trash, in one batch, as the single-task move does

#### Scenario: Discard
- **WHEN** the review is shown and the user presses Escape
- **THEN** nothing is written and the selection is kept

### Requirement: Undo a bulk action in one step
After a bulk action a toast SHALL name it ("12 tasks completed"), counting the tasks it changed, with an Undo control for ten seconds; an action that changes nothing (every ticked task already had that priority, label or date) SHALL say "Nothing to change" with no Undo, never name a change it did not make; trashing a batch SHALL hold the offer for fifteen seconds and offer a "Show Trash" control as its second. The control, or `Ctrl`/`⌘`+`Z` outside a text field while the toast shows, SHALL restore the previous values as one new batch, offline-capable and convergent. Trashing more than twenty ticked tasks SHALL first ask the shared confirmation dialog naming the count; smaller sets SHALL trash at once. A field changed again since the action SHALL be skipped and the task named. Undo state SHALL be device-local (the last 20 batches), never synced or exported, and cleared at sign-out.

#### Scenario: Undo a cross-scope move
- **WHEN** the user moved two personal tasks into a shared project and activates Undo
- **THEN** the two copies go to the Trash and the two originals are restored, in one batch

#### Scenario: Undo a reschedule
- **WHEN** the user rescheduled eight tasks to tomorrow and activates Undo
- **THEN** each task has its previous due date (or none) on every device after sync, and each task's history shows the reschedule and the restore

#### Scenario: Field changed since
- **WHEN** after completing five tasks the user reopened one by hand, then presses `Ctrl+Z`
- **THEN** the four others are reopened, the hand-edited one is left alone and the toast names it

#### Scenario: Toast is keyboard reachable
- **WHEN** a bulk action's toast is shown and the user presses Tab
- **THEN** the Undo control receives focus and Enter undoes

#### Scenario: Large trash asks first
- **WHEN** the user ticks 30 tasks and presses Delete
- **THEN** the shared confirmation dialog names the count ("Move 30 tasks to the Trash?"), and the batch lands in the Trash only after confirming; ticking three tasks and pressing Delete trashes them at once

#### Scenario: The Trash offer holds longer
- **WHEN** the user trashes a batch of tasks
- **THEN** the offer holds Undo for fifteen seconds (instead of ten) with "Show Trash" as its second control, and activating it opens the Trash view

#### Scenario: A priority already set
- **WHEN** two ticked tasks already have no priority and the user removes the priority
- **THEN** the toast says "Nothing to change", has no Undo, and nothing is written

#### Scenario: A priority changed
- **WHEN** the user sets priority 2 on two ticked tasks that had none
- **THEN** the toast says "Priority 2 set on 2 tasks · Undo", and Undo puts both back in one step

### Requirement: Discoverability
The `?` overlay and the keyboard guide SHALL list the selection keys and `.`, and the tasks guide SHALL explain selecting several tasks and undoing a bulk action.

#### Scenario: Listed in the shortcut help
- **WHEN** the user presses `?`
- **THEN** the "Tasks in a list" section lists `x` / Space, `Shift+↓` / `Shift+↑`, `Ctrl/⌘+A`, `.` and `Ctrl/⌘+Z`

### Requirement: Group actions are one batch
An action offered on a list group header for every task of the group (Today's Earlier group: Move all to today, Reschedule…) SHALL be written as one batch of operations exactly like the same action on a ticked selection: the change shows at once on every row of the group, is queued while offline, syncs as ordinary per-field operations, converges by last-writer-wins per task and field, follows the single-task rules for repeating tasks and subtasks, and reaches a task once. It SHALL offer the same Undo toast for ten seconds, naming the action ("4 tasks moved to today"), and `Ctrl`/`⌘`+`Z` outside a text field while the toast shows SHALL undo it; a field changed since the action is skipped and the task named. A group action SHALL NOT require a selection and SHALL leave any existing selection untouched. Read-only tasks in the group SHALL be left as they are and counted in the toast ("3 of 4 tasks moved to today").

#### Scenario: Group action without a selection
- **WHEN** two rows of a project are ticked and the user activates "Move all to today" on Today's Earlier group in another tab of the same device
- **THEN** the Earlier tasks move as one batch, the project's selection is unchanged, and the toast offers Undo

#### Scenario: Read-only task in the group
- **WHEN** Earlier holds three of the user's tasks and one task of a shared project the user can only view, and the user activates "Move all to today"
- **THEN** the three tasks are due today, the viewed task is unchanged and stays in Earlier, and the toast reads "3 of 4 tasks moved to today"

#### Scenario: Concurrent edit converges
- **WHEN** Reschedule… → Next week runs on five tasks while a phone retitles one of them offline, and both sync
- **THEN** every device shows that task due next week with the new title

### Requirement: The selection bar stays in sight
While tasks are ticked, the selection bar SHALL float over the bottom of the content and SHALL take no room in the list, so it appearing, changing or leaving never moves a row. Below 768 px it SHALL stand just above the tab bar and the bottom safe area, where the floating add button stands, and the add button SHALL step aside while the bar shows and return when it leaves. From 768 px it SHALL stand over the bottom of the content surface, and a toast in the bottom corner SHALL rise above it. The bar SHALL stay visible as the list scrolls, the content SHALL keep room under its last row so every row can be scrolled clear of the bar, and a row moved to with the keyboard SHALL be kept above the bar as well as below the header. This is presentation only and behaves the same offline.

#### Scenario: Ticking does not move the list
- **WHEN** a user on a 390 px phone ticks a task in Today and then taps the row that was under their finger before
- **THEN** every row is where it was before the tick, the bar shows above the tab bar, the add button is out of the way, and the tap lands on the row the user aimed at

#### Scenario: Ticking far down a long list
- **WHEN** the user scrolls to the end of a 40-task project and Shift+clicks a range of tasks there
- **THEN** the bar with the count, Actions and Clear shows over the bottom of the content without scrolling, and the last task can be scrolled above it

#### Scenario: Keyboard cursor under the bar
- **WHEN** tasks are ticked and the user moves down the list with the arrow keys
- **THEN** every selected row stays fully visible above the selection bar, never under it

#### Scenario: Clearing
- **WHEN** the user presses Escape with three tasks ticked
- **THEN** the bar leaves, no row moves, and on a phone the add button returns

### Requirement: One ticked task on touch
On a touch screen, the tap or hold on the row's grip that ticks a row SHALL give its haptic pulse only while the user's haptic feedback preference is on (`appearance-preferences` "Haptic feedback preference"). While exactly one task is ticked, the selection bar's Actions menu SHALL be that task's full actions menu: the items the row menu offers for one task, including Start tracking and Start focus where they apply. The row body's long press on a touch screen SHALL be the actions menu's gesture and SHALL NOT tick anything (action-menus). Selection stays device state and writes nothing.

#### Scenario: Haptics off
- **WHEN** the user turned haptic feedback off and taps a row's grip on an Android phone
- **THEN** the row is ticked and the selection bar appears, and the device does not vibrate

#### Scenario: Start focus from the phone bar
- **WHEN** a user on a phone taps a row's grip on "Write the report" and taps Actions in the selection bar
- **THEN** the menu lists Complete, Schedule…, Start tracking and Start focus at its top, and choosing Start focus opens the Focus screen on that task with a session running

#### Scenario: Two ticked tasks
- **WHEN** two rows are ticked on a phone and the user taps Actions
- **THEN** the menu offers the batch actions only, without Start tracking or Start focus

### Requirement: A tap ticks a row in Select mode
While "Select tasks" is on, a tap anywhere on a row (its title, its facts or the empty part of the row) SHALL tick or untick that row through the same path as Shift and Ctrl/⌘ clicks, and SHALL NOT open the task. The checkbox SHALL keep ticking its row, the disclosure control SHALL keep showing the details, and a drag or swipe SHALL keep its own meaning. With Select mode off a tap SHALL open the task as before, and on a fine pointer Select mode is not offered. Selection stays device state and is never synced.

#### Scenario: A tap on the title ticks it
- **WHEN** a user on a phone turns on "Select tasks" and taps a row's title
- **THEN** the row is ticked, the selection bar appears, and no task panel or page opens

#### Scenario: A tap on the bare row ticks it
- **WHEN** Select mode is on and the user taps the space beside a row's title, and taps the title of the same row again
- **THEN** the first tap ticks the row and the second unticks it, with nothing opened

#### Scenario: The checkbox and the details still work
- **WHEN** Select mode is on and the user taps a row's checkbox or its disclosure control
- **THEN** the checkbox ticks the row and the disclosure shows its details, as with Select mode off

#### Scenario: Off, a tap opens the task
- **WHEN** the user taps Done and then taps a row
- **THEN** the task opens as before

### Requirement: A bulk action that empties the selection closes the menu
When an action from the Actions menu takes every ticked task out of the list, the menu SHALL close and SHALL NOT turn into the menu of a single task. No task SHALL open in the side panel or the Inbox pane because of it: the panel follows the cursor only while the cursor's task is in the list.

#### Scenario: Removing a label page's label from all its tasks
- **WHEN** both tasks of a label page are ticked and the user removes that label from them through Actions → Labels
- **THEN** the page shows its empty state, no menu is open, and no task opens in the side panel

### Requirement: Selection on the Notes page
The selection of this capability SHALL also be available on the Notes page in List mode, for standalone notes the user may write, with the note actions of `notes-page` "Actions on ticked notes" instead of the task actions. The keys shared with task lists (`x`, Space, `Shift+↓`/`↑`, `Ctrl`/`⌘`+`A`, Escape, `.`, `Shift+L`, Delete, `Ctrl`/`⌘`+`Z` while the toast shows) SHALL mean the same there, and the keys the Notes page adds (`m`, `p` on ticked notes) SHALL be registered in its scope without a conflict. Selection SHALL stay device state and never be synced.

#### Scenario: Same keys
- **WHEN** a user who ticks tasks with `x` and opens the Actions menu with `.` does the same on the Notes page
- **THEN** standalone notes are ticked and the note Actions menu opens

#### Scenario: Registry has no conflict
- **WHEN** the shortcut registry test runs
- **THEN** `m` and `p` on the Notes page conflict with no other key of that scope or of the global scope

### Requirement: Move to a new project
The task menu's "Move to project" picker, for one task or for the ticked tasks, SHALL offer "Create “<name>”" while the typed text matches no project exactly. Choosing it SHALL create a top-level project with that name in the current workspace and move every task into it as one step with Undo, without a review, since the project is new and shared with nobody. Undo SHALL remove the project and put each task back where it was. It works offline and converges like a project create and a task move.

#### Scenario: A project that does not exist yet
- **WHEN** the user opens "Move to project" on two ticked Inbox tasks, types "Moving house" and chooses "Create “Moving house”"
- **THEN** the project "Moving house" exists, both tasks are in it, and the toast reads "Moved to Moving house" with Undo

#### Scenario: Undo
- **WHEN** the user chooses Undo on that toast
- **THEN** the project is gone and both tasks are back in the Inbox

#### Scenario: An existing name
- **WHEN** the typed text is exactly the name of a project
- **THEN** the picker offers that project and no "Create" choice

### Requirement: Remove origin from several tasks
The bulk menu SHALL offer "Remove origin" while two or more tasks are ticked, at least one of them has an origin and every one of them may be changed. Choosing it SHALL clear the origin of every ticked task that has one, as one step with Undo, and SHALL leave the other tasks unchanged. It works offline and converges like any edit of the origin field.

#### Scenario: Thousands of imported tasks
- **WHEN** the user ticks every task of a list imported from Todoist and chooses "Remove origin"
- **THEN** none of them has an origin any more, the toast names how many tasks changed, and Undo puts every origin back

#### Scenario: Not for one task
- **WHEN** one task is ticked
- **THEN** the bulk menu does not offer "Remove origin"; the task panel's header menu does
