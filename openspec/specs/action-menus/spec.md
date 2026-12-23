# action-menus Specification

## Purpose
Defines how contextual action menus (the "⋯" menus on views, labels, sections and projects) present their actions and behave, so every menu in the app is scannable, keyboard-operable and safe for destructive actions.

## Requirements

### Requirement: Every action menu uses the shared menu behaviour
The view, label, section and project menus SHALL each be a design-system menu, with its keyboard navigation, item anatomy and overlay behaviour, so a user who learns one menu can operate them all. Each menu item SHALL show an icon and a label of at most four words; no action menu SHALL contain a native select or a row of side-by-side buttons. The four menus SHALL share one order and one wording: Rename, Appearance…, Pin to sidebar; then Move up and Move down (Move left and Move right on a board); then the object's own items; then one closing group: Archive (a project) or Merge into… (a label), then Delete last in the danger colour. The same action SHALL have the same label and icon in each of them. Move up SHALL NOT be offered on the first row and Move down SHALL NOT be offered on the last; no item SHALL be shown disabled because the row is at an edge. Only deleting SHALL use the danger colour: Merge into… SHALL be in the normal colour. A group heading SHALL NOT stand over a single item. Rename SHALL show F2 and the moves Alt+↑ and Alt+↓ in every menu that belongs to a row where that key acts (a label's row, a section's heading, a project, label or note in the sidebar or Favourites), and no key in a menu where it does not (a page header's menu, a view's).

#### Scenario: View menu layout
- **WHEN** the user opens the menu of a saved view that is neither first nor last
- **THEN** the items appear in groups (Rename, Appearance…, Pin to sidebar; Move up and Move down; Start view on this device, Display mode, Make a routine; Delete view), each with an icon, and "Delete view" is last, separated and in the danger colour

#### Scenario: Disabled with reason
- **WHEN** the user opens the menu of the first section of a project
- **THEN** it offers Move down and no Move up: no item is shown disabled with a reason such as "Already first"

#### Scenario: The same words in every menu
- **WHEN** the user opens the menus of a project, a section, a label and a view in turn
- **THEN** each starts with Rename and Appearance…, with the same icons, and ends with its Delete in the danger colour

#### Scenario: Merge is not destructive
- **WHEN** the user opens the menu of a label while another label exists
- **THEN** "Merge into…" is shown in the normal colour, in one closing group with the red "Delete label…" under it

#### Scenario: Screen reader announcement
- **WHEN** a screen reader user opens a label menu
- **THEN** the panel is announced as a menu named after the label, and each item as a menu item with its checked or disabled state

### Requirement: Stateful items show their state
An action that toggles a state SHALL be a checkable item with a fixed label whose checked state reflects the current value, instead of a label that changes wording. Activating it SHALL toggle the state and SHALL keep the label unchanged. Pinning is the exception (menus-one-order): in the project, section, label and view menus it SHALL read "Pin to sidebar" while the object is not pinned and "Unpin from sidebar" while it is, always with the pin icon and never a check mark, the same in every menu of the object.

#### Scenario: Pin a view
- **WHEN** the user opens the menu of an unpinned view, sees "Pin to sidebar" with the pin icon and activates it
- **THEN** the view is pinned and the next time the menu opens the same place reads "Unpin from sidebar", with the same icon and no check mark

### Requirement: Discoverable menu triggers
A menu trigger SHALL be an icon button with an accessible name naming its object (for example "Menu for label errand"). It SHALL be visible on the active or selected row, while any control in its row has keyboard focus, while its menu is open, and at all times on devices without hover. Elsewhere it MAY appear only on hover.

#### Scenario: Touch device
- **WHEN** a user on a phone opens the labels overview
- **THEN** every label row shows its menu trigger without any hover and the trigger is at least 44×44 px

#### Scenario: Keyboard focus reveals
- **WHEN** a keyboard user tabs onto a label row in the sidebar on a desktop
- **THEN** that row's menu trigger becomes visible and is the next tab stop

### Requirement: Open the menu of the selected item from the keyboard
When a label, view or section row is focused or selected, pressing `.` or Shift+F10 or the context-menu key SHALL open that row's action menu, outside text fields. The shortcut SHALL be listed in the `?` keyboard help.

#### Scenario: Open by shortcut
- **WHEN** a label row in the labels overview has focus and the user presses `.`
- **THEN** that label's menu opens with focus on its first item

### Requirement: Picking a target inside a menu
An action that needs a target from a list (moving a project, merging a label) SHALL open the design-system smart picker within the same overlay, listing only valid targets and offering a way back to the menu. Invalid targets SHALL never be listed or accepted.

#### Scenario: Search a target
- **WHEN** the user chooses "Merge into…" on "Errand", types "err" and presses Enter on "errand"
- **THEN** the merge confirmation for "Errand" into "errand" is shown

#### Scenario: Back to the menu
- **WHEN** the target picker is open and the user presses Escape once
- **THEN** the picker closes back to the menu's items, and a second Escape closes the menu

### Requirement: Confirm destructive menu actions with their impact
Deleting a view, label, section or project, and merging labels, SHALL ask for confirmation in an in-app alert dialog that names the object, states the impact in numbers computed from local data, labels the confirm button with the action verb, and puts initial focus on Cancel. A tap outside SHALL NOT dismiss it; Escape and Cancel SHALL abort without any change.

#### Scenario: Delete a label with usages
- **WHEN** the user chooses "Delete" on the label "errand", which 12 non-deleted tasks carry
- **THEN** a dialog says "errand" will be removed from 12 tasks, the buttons read "Cancel" and "Delete label", and Cancel has focus

#### Scenario: Abort
- **WHEN** the confirmation is open and the user presses Escape
- **THEN** the dialog closes, no operation is queued and focus returns to the row's menu trigger

#### Scenario: Works offline
- **WHEN** the device is offline and the user confirms deleting a section
- **THEN** the impact count is computed from local data, the deletion applies locally at once and is uploaded when the network returns

### Requirement: Open a task's action menu with a right-click
A right-click on a task row (a list row, a board card, or a row of the filter, saved-view and method lists) SHALL open that row's actions menu — the same menu the keyboard opens, with the same items, pickers, review step and Undo — positioned at the pointer, and SHALL suppress the browser's own context menu over the row. The menu's target SHALL be every ticked task when the right-clicked row is ticked, otherwise only the right-clicked row's task, in list order, and a right-click SHALL NOT change the current selection. (The keyboard's own menu differs by design: `.` acts on the whole ticked selection wherever the cursor is.) The browser's menu SHALL be left alone over a link, a text field or editable text inside the row, and over a non-collapsed selection of the row's text, so native actions — open in a new tab, copy link address, paste, spellcheck, copy — keep working there. A `contextmenu` raised by touch SHALL be suppressed but SHALL NOT open the menu: the touch hold owns that gesture, so one press never both ticks a row and opens its menu. While a row drag is lifted, the right-click SHALL do nothing and the drag SHALL proceed. On a viewport below 640 px the menu SHALL appear as the standard bottom sheet, ignoring the pointer position. When the menu closes with the focus nowhere in particular (Escape, the keyboard), focus SHALL return to the row it was opened from.

#### Scenario: Right-click a single task
- **WHEN** the user right-clicks an unticked row in Today
- **THEN** the Actions menu opens next to the pointer with "Actions for 1 task", the browser menu does not appear, and the row's selection state is unchanged

#### Scenario: Right-click a ticked row acts on the selection
- **WHEN** three rows are ticked and the user right-clicks one of them
- **THEN** the menu opens for all three tasks ("Actions for 3 tasks"), in list order, exactly as the Selection bar's menu would

#### Scenario: Right-click a row outside the selection
- **WHEN** two rows are ticked and the user right-clicks a third, unticked row
- **THEN** the menu opens for that row's task only, and the two ticked rows stay ticked

#### Scenario: A link keeps the browser's menu
- **WHEN** the user right-clicks the origin chip (an external link) inside a row
- **THEN** no app menu opens and the browser's own menu appears, offering "Open link in new tab" and "Copy link address"

#### Scenario: The inline title editor keeps the browser's menu
- **WHEN** the user right-clicks inside a row whose title is being edited in place
- **THEN** no app menu opens and the field's native menu (paste, spelling suggestions) appears

#### Scenario: Selected text can still be copied with a right-click
- **WHEN** the user selects part of a row's title and right-clicks the selection
- **THEN** no app menu opens and the browser's menu offers "Copy"

#### Scenario: A touch long press never doubles up
- **WHEN** Chrome on Android raises `contextmenu` during a long press on a row
- **THEN** the browser menu is suppressed, no app menu opens from that event, and the long press's own owner decides what happens — the row's actions menu through the hold, never a browser menu

#### Scenario: A lifted drag wins
- **WHEN** the user long-presses a row to drag it and the context gesture fires before release
- **THEN** no menu opens and the drop completes on release as it does today

#### Scenario: Escape closes without residue
- **WHEN** the right-click menu is open and the user presses Escape
- **THEN** the menu closes, focus returns to the row's open button, and the next right-click opens it again at the new pointer position

### Requirement: Open a task's action menu with a touch hold
Holding a task row still for the hold interval (350 ms) SHALL arm the gesture — the row shows held feedback while the hold counts — and releasing without moving SHALL open the same actions menu at the finger: the same items, pickers, review step and Undo, and the same ticked-selection rule as the right-click, without changing the current selection. This SHALL hold for every pointer, a coarse one (a phone or a tablet used as one) included: since selection moved to the row's grip (bulk-actions), the row body's long press is the menu's gesture and nothing else, so one press means one thing on every list of every device. Moving before the hold completes SHALL be a scroll and SHALL NOT open anything; moving after it SHALL end the hold as the drag itself, with no menu. The gesture SHALL work on every row that answers a right-click, a press shorter than the hold SHALL keep the row's ordinary tap behaviour, and the browser's own context menu SHALL NOT appear over the row.

#### Scenario: Hold still and lift — the menu opens at the finger
- **WHEN** the user presses a row in a list on a touch screen, holds still past the hold interval and lifts without moving
- **THEN** the row's actions menu opens anchored where the finger was, acting on the ticked selection when the row is ticked and on the row's task otherwise, and the row's held feedback is cleared

#### Scenario: Hold and then move drags instead
- **WHEN** the user presses a row, holds past the interval and then moves the finger
- **THEN** the drag lifts with its usual feedback, no menu opens, and releasing completes the drop as it does today

#### Scenario: A move before the hold is a scroll
- **WHEN** the user presses a row and moves further than the drag threshold before the hold interval elapses
- **THEN** the hold ends without feedback and without a menu, and the page scrolls under the finger

#### Scenario: A short press is still a tap
- **WHEN** the user taps a row and releases before the hold interval elapses
- **THEN** the row behaves exactly as it does today (the tap opens or selects it), with no menu

#### Scenario: On a phone the long press ticks, never opens a menu
- **WHEN** a user on a phone holds a row's grip still past the hold interval and lifts
- **THEN** no menu opens — the long press's owner ticks the row (bulk-actions), and it is the grip, not the row body, that selects

#### Scenario: On a phone the row's hold opens the menu, not a tick
- **WHEN** a user on a phone holds a row of a saved view still past the hold interval and lifts
- **THEN** the row's actions menu opens at the finger (as the bottom sheet every other menu uses there), the row is not ticked, and the row's grip — not the row body — is what selects

### Requirement: Long lists of choices fold into a submenu
An action menu MAY show related choices as one submenu item labelled with an ellipsis. Activating it SHALL replace the menu's items with the choices in the same panel, still a menu with the same keyboard model, with focus on the first choice. Its first item, Escape or a tap outside SHALL go back, with focus on the submenu item; a choice SHALL act and close the menu. The task Actions menu SHALL show Priority and Date as submenus; the command palette SHALL still list each choice.

#### Scenario: Set a priority from the right-click menu
- **WHEN** the user right-clicks a task row, chooses "Priority…" and then "Priority 1"
- **THEN** the menu shows Priority 1 to 4 with their keys in place of its items, and choosing one sets the priority, closes the menu and offers Undo

#### Scenario: Go back from a submenu
- **WHEN** the Date submenu of the Actions menu is open and the user presses Escape
- **THEN** the menu's items come back with focus on "Date…", and a second Escape closes the menu

#### Scenario: The menu fits a laptop screen
- **WHEN** the user right-clicks a task row in the middle of a 1280 × 720 window
- **THEN** the whole Actions menu is visible at once, without scrolling

### Requirement: Start focus from a task's menu
When the task Actions menu targets exactly one open task the user can edit, it SHALL offer "Start focus", in the same group as Start tracking. This applies however the menu is opened: `.`, the row's More button, a right-click, a touch hold, or the selection bar with one task ticked. The item starts focus as `focus-mode` "Visible ways into Focus" describes. It SHALL NOT be offered for several tasks, a completed or trashed task, or a viewer's task. The command palette SHALL list it for the selected task.

#### Scenario: From the keyboard
- **WHEN** the cursor is on "Write the report" and the user presses `.` and chooses "Start focus"
- **THEN** the Focus screen opens on "Write the report" with a session running

#### Scenario: Several tasks
- **WHEN** three rows are ticked and the user opens the Actions menu
- **THEN** "Start focus" is not listed

#### Scenario: From the palette
- **WHEN** a task is selected and the user types "focus" in Search and commands
- **THEN** "Start focus" is listed for that task and choosing it does the same as the menu item

#### Scenario: From a touch hold
- **WHEN** a user on a phone holds a row still past the hold interval and chooses "Start focus" in the menu that opens
- **THEN** the Focus screen opens on that task with a session running

### Requirement: A task's menu opens complete
A task's actions menu (right-click, touch hold, a row's More button, the keyboard and the Selection bar) SHALL first be shown with every item it holds for its tasks, so it is placed once: no item SHALL appear after the first paint because a read the items depend on was still running, and the panel SHALL NOT move after it is shown unless its anchor or the viewport changes.

#### Scenario: Right-click shows the whole menu at once
- **WHEN** the user right-clicks an open task in the Inbox on a 1280 px screen
- **THEN** the menu's first paint already holds Add to focus, Start tracking and Start focus above Complete, and it stays where it first appeared

### Requirement: A menu step outlives the menu that opened it
When an item of a task's Actions menu leads to a further step after the menu closes (the review of a move or an assignment, the date of "Pick a date…"), that step SHALL appear however the menu was opened: a right-click, a touch hold, the row's More button, `.` or the selection bar. Closing the menu SHALL NOT discard the step, and applying it SHALL write the change as from any other way in.

#### Scenario: Move a task to another project from the right-click menu
- **WHEN** the user right-clicks a task in "Project 4", chooses "Move to project", picks "Project8" and applies the review
- **THEN** the menu closes, the review of the move appears, and after Apply the task is in "Project8" and leaves the "Project 4" list

### Requirement: Date for tasks shows its calendar at once
The step that "Pick a date…" opens, from a task's Actions menu or from Today's Earlier Reschedule, SHALL be titled "Date for N tasks" and SHALL show the date field, with keyboard focus where there is a keyboard, and, under it, the month calendar of the row's "Do on" editor, without a further click. A typed date and a picked day SHALL each set the date of every task in the step. When every task has the same date, today or later, the field SHALL show it and the calendar SHALL open on its month with that day selected; otherwise, a shared past date included, the field SHALL be empty and the calendar SHALL open on the current month with nothing selected. Today SHALL be marked whenever its month is shown. Picking the date the tasks already have SHALL close the step without a change. Typed text SHALL be applied by Enter or when focus leaves both the field and the calendar; moving focus into the calendar SHALL keep the step open, and a day clicked after typing SHALL be the date applied. The calendar SHALL be operable by keyboard (arrows by day and week, Page Up and Page Down by month, Enter picks) and each day SHALL be named by its full date. On a device without a keyboard the field SHALL wait for a tap, so the on-screen keyboard does not cover the calendar. The step SHALL fit a 360 px screen. It works offline; the date is written as by any other way in, so it converges as before.

#### Scenario: One task with a date
- **WHEN** the user right-clicks a task due 21 October, chooses Date and "Pick a date…"
- **THEN** "Date for 1 task" shows the focused field reading 21 October and, under it, October with the 21st selected

#### Scenario: Tasks with different dates
- **WHEN** three ticked tasks are due on three different days and the user chooses Date and "Pick a date…"
- **THEN** "Date for 3 tasks" shows an empty field and the current month with today marked and no day selected

#### Scenario: Pick a day straight away
- **WHEN** the dialog is open on October and the user clicks the 24th
- **THEN** the dialog closes and every task in it is due on 24 October, with Undo

#### Scenario: Type first
- **WHEN** the dialog opens and the user types "fri" and presses Enter
- **THEN** every task in it is due on the coming Friday

#### Scenario: Earlier's overdue tasks
- **WHEN** the user reschedules Today's Earlier group, whose tasks were all due 30 September, with "Pick a date…"
- **THEN** the field is empty and the calendar opens on the current month with today marked

#### Scenario: Type, then click a day
- **WHEN** the user types "fri" in the field and then clicks the 24th
- **THEN** the tasks are due on the 24th

#### Scenario: Keyboard into the calendar
- **WHEN** focus is in the field and the user presses Alt+Down, Down and Enter
- **THEN** focus moved to the selected day (or today), then a week later, and that day is the tasks' date

#### Scenario: On a phone
- **WHEN** the user reschedules Today's Earlier group with "Pick a date…" on a touch-only 360 px phone
- **THEN** the dialog shows the field and the whole month without a horizontal scroll, and the on-screen keyboard stays down until the field is tapped

### Requirement: Appearance in one step
A project's, a section's, a label's and a view's menu SHALL offer "Appearance…" to editors (a viewer of a shared project gets none), opening in the same overlay what the object has: a project's and a section's colours above their icon picker, a label's colours, a view's icon picker. Choosing a colour SHALL apply it at once and keep the step open while icons follow it; choosing an icon SHALL apply it and close the menu. "No colour" SHALL be offered only for a section. The colours SHALL be laid out in even rows. The command palette SHALL offer the same choice as one picker of the colours and icons that match. Each choice is the same single operation as before, applied locally first, so it works offline and converges per field.

#### Scenario: Recolour and icon a project
- **WHEN** the owner chooses Appearance… in the project menu, picks blue and then the briefcase
- **THEN** the project turns blue while the step stays open, the briefcase replaces its dot, the menu closes, and two project operations are queued, offline included

#### Scenario: A label's colour
- **WHEN** the user chooses Appearance… in the menu of "errand" and picks teal
- **THEN** every chip of "errand" turns teal at once, the menu closes, and one label operation is queued

#### Scenario: No dot row
- **WHEN** the owner opens the project menu at 1280 px
- **THEN** its first item is Rename, with no row of colours above it

### Requirement: A task's right-click menu in the calendar
A right-click on a task in the Day, Week, Month and Plan views of the calendar (a block on the grid, a row of a day's unscheduled lane, a span bar, a Month or Plan row, a task inside a slot) SHALL open that task's actions menu, the same menu a task row in a list opens with the same items, pickers and Undo, positioned at the pointer, and SHALL suppress the browser's own menu over the task. A done occurrence shown in the calendar SHALL get the same menu, whose first action reopens it. A skipped occurrence SHALL be drawn only while completed tasks are shown, marked Skipped and not struck through, and its menu's first action SHALL reopen it as an open occurrence on its date, no longer skipped, so a skip made by mistake can be taken back; Move to Trash on open occurrences, which skips them, SHALL say in its toast that they were skipped, with Undo, and SHALL NOT offer Show Trash. A projected occurrence SHALL keep its own occurrence menu, an empty place SHALL keep the calendar's add menu, and an event of a connected calendar SHALL keep the browser's menu. A `contextmenu` raised by touch over a task SHALL be suppressed but SHALL NOT open the menu, because the long press drags the task; while a drag is lifted, a right-click SHALL do nothing. The menu SHALL load on first use, outside the first load.

#### Scenario: Complete from the calendar
- **WHEN** the user right-clicks a date-only task in Wednesday's lane in Week and chooses Complete
- **THEN** the task is completed, with Undo, without opening it

#### Scenario: A skipped occurrence
- **WHEN** completed tasks are shown and an occurrence of a repeating task was skipped
- **THEN** the calendar draws it marked Skipped, not struck through, and its menu offers Reopen, which brings it back as an open task on that date

#### Scenario: Trash a moved occurrence
- **WHEN** completed tasks are shown and the user right-clicks the 9:00 block of a daily task's occurrence moved to that time, and chooses Move to Trash
- **THEN** the occurrence is skipped and drawn as Skipped, not struck through like a done task, and the toast says "1 occurrence skipped" with Undo

#### Scenario: A projection keeps its menu
- **WHEN** the user right-clicks a projected future occurrence
- **THEN** the occurrence menu opens (Open, Complete this occurrence, Skip this occurrence, Move to…), not the task's actions menu

### Requirement: Delete a focused section heading from the keyboard
When a section heading is focused by someone who may edit the section, pressing Delete or Backspace outside a text field SHALL open the same confirmation as the heading menu's "Delete section…", naming the section and the open tasks that move to "No section", with focus on Cancel; it SHALL NOT move the selected task to the Trash. Confirming SHALL delete the section as the menu does, with Undo; Cancel and Escape SHALL change nothing. A viewer's heading SHALL answer neither key. The menu's "Delete section…" SHALL show the key, and the shortcut SHALL be listed in the `?` keyboard help. The deletion is the existing local write, so it works offline and converges like a deletion from the menu.

#### Scenario: Delete asks first
- **WHEN** the heading of "Doing", which has 2 open tasks, has focus and the user presses Delete
- **THEN** the "Delete section “Doing”?" confirmation opens and says its 2 open tasks move to "No section", and nothing is deleted yet

#### Scenario: Confirm and undo
- **WHEN** the user confirms with "Delete section" and then chooses Undo in the toast
- **THEN** the section is deleted, its tasks are under "No section", and Undo brings the section back with its tasks

#### Scenario: A viewer
- **WHEN** a viewer of a shared project presses Delete on a section heading
- **THEN** nothing happens

### Requirement: Task menus offer only what applies
A task's row menu and its "…" menu on the panel and the page SHALL NOT offer an item of a feature that is switched off for the task's workspace: Start tracking, Stop tracking and Time entries without Time tracking, and Focus on this task without Focus. Assign SHALL NOT be offered in the row menu when none of the tasks is in a shared project; when some are and they are not all in one shared project, it SHALL stay disabled with its reason. For one parked task the person may edit, the row menu SHALL offer **Bring back from Someday**, with the `N` shortcut shown, which clears the start in one step with Undo. In the When editor's Start choices, picking Someday while the task is parked SHALL bring it back the same way. `N` and the command palette's "Bring back … from Someday" SHALL write the same step with Undo. These are local writes, applied at once and offline, that sync and converge per field like any edit of the start.

#### Scenario: Time tracking off
- **WHEN** Time tracking is off and the person opens a task's "…" menu
- **THEN** neither Start tracking nor Time entries is in it

#### Scenario: Nothing shared
- **WHEN** a person with no shared project right-clicks a task
- **THEN** the menu has no Assign item

#### Scenario: One click back from Someday
- **WHEN** the person opens the row menu of a parked task and chooses Bring back from Someday
- **THEN** the task leaves Someday, and the toast offers Undo, which parks it again

### Requirement: Copy tasks as text
A task's row menu, for one task or a selection, SHALL offer **Copy as text**, which puts the tasks on the clipboard as plain text: one line per task, `- ` before its title, in the order of the selection, each task's open subtasks under it indented by two spaces per level, a ticked subtask whose ancestor is also ticked listed once under it, and "Untitled" for an empty title. A toast SHALL say that the task, or how many tasks, were copied. It SHALL read the tasks on the device, so it works offline, and SHALL write nothing, so there is nothing to sync or converge. Where the browser offers no Clipboard API (plain http), the older copy command SHALL be used, as other Copy buttons do.

#### Scenario: Copy a task with its subtasks
- **WHEN** the user right-clicks "Prepare the presentation", which has the open subtasks "Collect the figures" and "Write the summary", and chooses Copy as text
- **THEN** the clipboard holds three lines, the subtasks indented under it, and the toast says "Copied"
