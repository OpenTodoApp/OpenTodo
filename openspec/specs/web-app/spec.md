# web-app Specification

## Purpose
Defines the installable client: the views it offers, quick capture, keyboard navigation, the detail panel, settings and the small-screen layout.

## Requirements

### Requirement: Installable progressive web app
The client SHALL ship a web app manifest and a service worker that precaches the application shell, so it can be installed to a home screen and opened offline. API responses SHALL never be served from the service worker cache.

#### Scenario: Install and open offline
- **WHEN** the user installs the app, then opens it without network
- **THEN** the shell loads and shows locally stored tasks

### Requirement: Standard views
The client SHALL provide Inbox (the Inbox tasks of OpenSpec `project-organization`, "Inbox is the default container": open, without a project and not scheduled), Today (open tasks due today or earlier, with the tasks due before today grouped first under "Earlier"), Upcoming (open tasks due after today grouped by date), Completed (completed tasks newest first, grouped by the day they were completed), and one view per project (its open tasks). The Inbox list SHALL show only the Inbox's own tasks: no group or line for open scheduled tasks without a project follows them. The Inbox's empty state, Process the Inbox and its count read only those tasks, and an empty Inbox shows its full empty state with the Inbox zero illustration, whatever tasks without a project are scheduled. Scheduled tasks without a project stay reachable in Today and Upcoming by their dates and in the Filter view with the query `no project`. The list is derived from synced task fields, so every device shows the same Inbox once it has synced, and offline it shows what the device holds. When quick add in the Inbox creates a task that is scheduled (its line sets a date, a start or Someday), the client SHALL announce where it went (for example "Added to Friday") with a control that opens that view, instead of leaving the user to wonder why it did not appear. "Today" in these views is the user's logical today (OpenSpec `date-time-preferences`, "Logical today"): the calendar date, or the previous one while the local time is before the user's day start. Inbox, Today, Upcoming, Anytime and Someday SHALL leave out tasks assigned to someone else unless the account chose to show them (OpenSpec `task-assignment`, "Personal views hide tasks assigned to others"); a project's own list SHALL keep them.

The Earlier group of Today SHALL carry two actions in its header, visible at all times: **Move all to today**, which sets today as the due date of every task in the group keeping each task's time of day, and **Reschedule…**, which opens the date choices of the bulk Actions menu (today, tomorrow, next week, pick a date) and applies the choice to every task in the group. Both SHALL write one batch with the Undo toast of bulk actions, apply locally at once, work offline and converge per task and field. A task in the group because of a past deadline only SHALL get a due date and keep its deadline; a repeating task SHALL move its occurrence as a single date change does. The same two actions SHALL be command palette commands, "Move earlier tasks to today" and "Reschedule earlier tasks…", offered while Today's Earlier group is not empty, with no key of their own.

#### Scenario: Overdue grouping
- **WHEN** Today is opened and there are tasks due before today
- **THEN** they are listed under an "Earlier" heading above today's tasks (the group is named Earlier; "overdue" is not a word of the interface, see `task-list-presentation` "Words for tasks that are late")

#### Scenario: Move all to today
- **WHEN** Earlier holds a task due Monday at 09:30 and a task due Tuesday without a time, and the user activates "Move all to today"
- **THEN** both are due today, the first at 09:30, they join today's group at once, the Earlier group is gone, and a toast reads "2 tasks moved to today" with Undo

#### Scenario: Reschedule offline
- **WHEN** the device is offline and the user chooses Reschedule… → Tomorrow on an Earlier group of four tasks
- **THEN** the four tasks are due tomorrow at once, leave Today, are queued as one batch and reach the other devices after the next sync

#### Scenario: Undo
- **WHEN** the user moved three earlier tasks to today and activates Undo within ten seconds
- **THEN** each task has its previous due date again and is back in Earlier, as one batch

#### Scenario: Deadline-only task
- **WHEN** Earlier holds a task with no due date whose deadline was yesterday and the user activates "Move all to today"
- **THEN** the task is due today and its deadline is unchanged

#### Scenario: Palette command
- **WHEN** Earlier holds two tasks and the user opens the command palette and types "earlier"
- **THEN** "Move earlier tasks to today" and "Reschedule earlier tasks…" are offered, and neither is offered while Earlier is empty

#### Scenario: Upcoming grouping
- **WHEN** Upcoming is opened
- **THEN** tasks are grouped by due date with "Tomorrow" and weekday headings in ascending order

#### Scenario: Today after midnight with a day start
- **WHEN** the user's day start is `04:00`, it is 01:30 on Thursday, and tasks are due on Wednesday and on Thursday
- **THEN** Today lists Wednesday's tasks under "Today" and none under "Earlier", and Upcoming lists Thursday's under "Tomorrow"

#### Scenario: Where planned tasks went
- **WHEN** the Inbox holds two tasks and three tasks without a project are due later this week
- **THEN** the Inbox lists only its two tasks, with nothing after them for the three; Upcoming lists the three under their days, and Filter with `no project` lists all five

#### Scenario: Inbox zero with planned tasks
- **WHEN** every task without a project has a date, a start date or Someday
- **THEN** the Inbox shows its full empty state, "Inbox zero: every task has a place." with the Inbox zero illustration, and Process the Inbox is not offered

#### Scenario: The group remembers being opened
- **WHEN** a device had opened the former "Planned, no project" group, and the Inbox is opened there after this change
- **THEN** the Inbox lists only its own tasks, with no group after them, the same as on a device that never opened it

#### Scenario: Quick add with a date in the Inbox
- **WHEN** the user types `Call the bank friday` in the Inbox quick add and presses Enter
- **THEN** the task is created due Friday without a project, it is not listed in the Inbox, and an announcement reads "Added to Friday" with a control that opens Upcoming at Friday

#### Scenario: Someone else's task stays until hidden
- **WHEN** a shared project has a task due today assigned to another member
- **THEN** Today does not list it, and the project's own list does; once the viewer checks "Show tasks assigned to others", Today lists it too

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

### Requirement: Keyboard navigation
Every primary action SHALL be reachable from the keyboard: `q` quick add, `j`/`k` (or arrows) move, Enter opens, `F2` edits the selected task's title in place, `c` completes or reopens, `1`–`4` set priority, Delete deletes, `g` then `i`/`t`/`u`/`c`/`s` navigates, `g` then `p` opens Inbox triage, Escape closes the panel or clears the selection, `?` lists shortcuts, and `Ctrl`/`⌘`+`K` opens the palette. Shortcuts SHALL not fire while typing in a field, except `Ctrl`/`⌘`+`K` outside the notes editor.

#### Scenario: Navigate with g then t
- **WHEN** focus is not in a text field and the user presses `g` then `t`
- **THEN** the Today view opens

#### Scenario: Typing is not intercepted
- **WHEN** the user types the letter `c` into the quick-add field
- **THEN** no task is completed

#### Scenario: Process the Inbox with g then p
- **WHEN** focus is not in a text field and the user presses `g` then `p`
- **THEN** the Inbox triage mode opens, and the `?` overlay lists `g` then `p` under "Go to a view"

#### Scenario: Palette from a field
- **WHEN** focus is in the Filter view's query input and the user presses `Ctrl+K`
- **THEN** the palette opens and the query text is kept

#### Scenario: Cheat sheet lists the context
- **WHEN** the user presses `?` in a project list
- **THEN** the cheat sheet opens with the list shortcuts first, as specified in `keyboard-shortcuts`

#### Scenario: Rename in place from the keyboard
- **WHEN** a task is selected and the user presses `F2`, types a new title and presses Enter
- **THEN** the title is saved in the list without opening the panel

### Requirement: Keyboard navigation to the review and statistics
Outside text fields, `g` then `r` SHALL open the weekly Review and `g` then `Shift+S` SHALL open Statistics, like the other `g` navigation keys (OpenSpec change `stats-and-review`).

#### Scenario: Navigate to the review and the statistics
- **WHEN** focus is not in a text field and the user presses `g` then `r`, and later `g` then `Shift+S`
- **THEN** the Review screen opens, and then the Statistics screen

### Requirement: Shortcuts come from the registry
Every shortcut SHALL come from the registry in `keyboard-shortcuts`.

#### Scenario: One source for every binding
- **WHEN** a view handles a key as a shortcut
- **THEN** that binding is declared in the `keyboard-shortcuts` registry, and the cheat sheet lists it from there

### Requirement: Account screens
The client SHALL show the owner setup form on a fresh server, a sign-in form otherwise, a sign-up option only when the server allows it, and SHALL show server-side errors: translated by their code when the client knows the code (OpenSpec `localization`), else the server's message verbatim.

#### Scenario: Setup on fresh server
- **WHEN** the client loads against a server that reports setup required
- **THEN** the create-owner form is shown and no sign-in form

#### Scenario: Known error code in the user's language
- **WHEN** the language is German and sign-in fails with code `invalid_credentials`
- **THEN** the form shows the German message for that code

#### Scenario: Unknown error code
- **WHEN** the server answers with a code the client does not know
- **THEN** the form shows the server's message as received

### Requirement: Settings
A settings view SHALL show the signed-in account, let the user download the JSON export, create, list and revoke API tokens, and sign out. Signing out SHALL clear the local copy of the data on that device. The settings are grouped into sections with their own pages, as described by `settings-navigation`.

#### Scenario: Token shown once
- **WHEN** the user creates a token
- **THEN** the secret is displayed with a notice that it will not be shown again and the token appears in the list

#### Scenario: Sign out from the Account section
- **WHEN** the user opens Settings → Account, selects Sign out and confirms in the dialog
- **THEN** unsynced changes are uploaded when online, the local copy is cleared and the sign-in screen is shown

#### Scenario: Sign out cancelled
- **WHEN** the user selects Sign out and then chooses Cancel in the dialog
- **THEN** nothing is cleared and the Account section stays open with focus on the Sign out button

### Requirement: Responsive layout and themes
The layout SHALL work from 360 px wide phones to desktops. Below 768 px the sidebar SHALL be a drawer opened from the More tab, and a bottom tab bar SHALL offer Today, Inbox, Upcoming, Search and More, as specified in `app-shell`. It SHALL be light or dark according to the user's appearance mode, which follows the system light or dark preference by default.

#### Scenario: Phone layout
- **WHEN** the viewport is narrower than 768 px
- **THEN** the sidebar is hidden behind the More tab, the task list uses the full width, and the tab bar is visible above the bottom safe area

#### Scenario: Mode overrides the system
- **WHEN** the system prefers light and the user's appearance mode is `dark`
- **THEN** the app renders dark on phones and desktops alike

### Requirement: Render failure containment
A rendering error SHALL show a recoverable message with a reload action instead of a blank page, and SHALL not lose local data. An error in one screen, the task panel or an overlay (help, assistant, command palette, Vim layer, display screen) SHALL replace only that part with the message and a Reload button; the sidebar and the rest of the shell SHALL keep working, and navigating to another screen SHALL try again.

#### Scenario: Unexpected render error
- **WHEN** a component throws while rendering
- **THEN** the user sees an error message and a Reload button, and their data is intact after reloading

#### Scenario: One screen fails
- **WHEN** the code of one screen fails to load or render
- **THEN** that screen shows the message with Reload while the sidebar still navigates, and another screen opens normally

### Requirement: Vim keybindings are opt-in
The settings view SHALL offer a "Vim keybindings" switch that is off by default. The preference SHALL be stored on the device only, SHALL take effect immediately without a reload, SHALL be readable offline, and SHALL NOT be synced or sent to the server; signing out clears it with the rest of the local data. Because it is device-local there is nothing to converge between devices.

#### Scenario: Default is off
- **WHEN** a user signs in on a device for the first time
- **THEN** the switch is off and every shortcut behaves exactly as specified in "Keyboard navigation"

#### Scenario: Toggle takes effect at once
- **WHEN** the user turns the switch on and returns to a task view
- **THEN** the mode indicator appears and Normal-mode bindings work without reloading the page

#### Scenario: Preference survives offline reload
- **WHEN** the switch is on and the installed app is reopened without network
- **THEN** Vim keybindings are still enabled

### Requirement: Modes and mode indicator
With Vim keybindings enabled the client SHALL be in exactly one of three modes: Normal (default), Insert (while a text field has focus) and Command (while the command line is open). The current mode SHALL be shown persistently in the shell. Mode is interface state only; it touches no task or project data and has no offline or convergence implications.

#### Scenario: Focusing a field enters Insert
- **WHEN** the user presses `q` or clicks into the quick-add field
- **THEN** the indicator shows Insert and letter keys type into the field

#### Scenario: Escape returns to Normal
- **WHEN** the user is in Insert or Command mode and presses Escape
- **THEN** focus leaves the field or command line, the indicator shows Normal, and any text already typed into a task field is kept

### Requirement: Normal-mode motions and counts
In Normal mode the client SHALL support a count prefix for `j`, `k`, `J` and `K` (`J`/`K` move the selected task in manual order), `gg`/`G` to select the first/last task, `dd` to delete it, `x` to complete or reopen it, `o` to open quick add after it and `i` to open its detail panel in Insert mode. With tasks ticked (`bulk-actions`), `x` and `dd` SHALL act on the ticked tasks. Task actions SHALL be applied locally first as operations, so they work offline and converge.

#### Scenario: Count prefix
- **WHEN** a task is selected and the user types `3j`
- **THEN** the selection moves down three tasks, clamped at the last task

#### Scenario: Delete with dd offline
- **WHEN** the device is offline and the user presses `d` twice with a task selected
- **THEN** the task is deleted immediately, the deletion is uploaded on the next sync, and other devices converge on the tombstone

#### Scenario: Incomplete sequence times out
- **WHEN** the user presses `d` once and nothing within one second
- **THEN** no task is deleted and the pending key is discarded

#### Scenario: Count before G or gg
- **WHEN** the user types `4G` or `4gg`
- **THEN** the fourth task of the list is selected

#### Scenario: Move the selected task with J
- **WHEN** a task is selected in a project list or the Inbox and the user types `2J`
- **THEN** the task moves down two places, recorded as position operations like Alt+Down

#### Scenario: a keeps its default meaning
- **WHEN** a task is selected and the user presses `a`
- **THEN** the inline subtask field opens as without Vim keybindings, which is Insert mode

#### Scenario: x with several tasks ticked
- **WHEN** Vim keybindings are on, the user ticks three tasks with Space and presses `x`
- **THEN** the three tasks are completed as one batch and a toast offers Undo

#### Scenario: Extend the selection in Vim mode
- **WHEN** Vim keybindings are on and the user presses Space on a row, then `Shift+↓`
- **THEN** that row and the next are ticked, while `J` still moves the cursor task down one place

### Requirement: Command line
In Normal mode `:` SHALL open a one-line command input with completion over `inbox`, `today`, `upcoming`, `completed`, `settings`, `project <name>` (prefix match), `new <title>`, `triage` (the Inbox triage mode, OpenSpec `inbox-triage`), `q` (close panel or clear selection), `sync` and `help`. Enter runs the command, Escape cancels, and an unknown command SHALL show a message without side effects.

#### Scenario: Navigate by command
- **WHEN** the user types `:tod` and accepts the completion with Enter
- **THEN** the Today view opens and the indicator returns to Normal

#### Scenario: Unknown command
- **WHEN** the user runs `:frobnicate`
- **THEN** a message "Unknown command: frobnicate" is shown and nothing else changes

#### Scenario: Triage by command
- **WHEN** the user runs `:triage`
- **THEN** the Inbox triage mode opens and the indicator returns to Normal

### Requirement: Commands write through the local-first path
Commands that write data SHALL use the same local-first path as the equivalent interface action, so they work offline and converge like any edit.

#### Scenario: Create task by command while offline
- **WHEN** the device is offline, the user is in a project view and runs `:new Buy milk`
- **THEN** the task appears in that project immediately and syncs later like any quick-add entry

### Requirement: Existing shortcuts keep working
Enabling Vim keybindings SHALL NOT remove or change any shortcut specified in "Keyboard navigation": `q`, `j`/`k`, arrows, Enter, `c`, `1`–`4`, Delete, `g` + `i`/`t`/`u`/`c`/`s`, Escape and `?` SHALL behave as before in Normal mode. The `g` prefix SHALL serve both the existing targets and `gg`, and Vim bindings SHALL never fire while typing in a field.

#### Scenario: g prefix is shared
- **WHEN** the user presses `g` then `t`, and later `g` then `g`
- **THEN** the first opens Today and the second selects the first task

#### Scenario: Typing is not intercepted
- **WHEN** the user types `dd` into the quick-add field in Insert mode
- **THEN** the letters appear in the field and no task is deleted

### Requirement: Discoverable Vim help
When Vim keybindings are enabled the `?` overlay SHALL include a Vim section listing every added motion and command with a one-line description, and `:help` SHALL open the same overlay. When disabled the section SHALL be absent so the default help stays short.

#### Scenario: Help with Vim on
- **WHEN** Vim keybindings are on and the user presses `?`
- **THEN** the overlay lists the Normal-mode motions, counts and the command line alongside the default shortcuts

#### Scenario: Help with Vim off
- **WHEN** Vim keybindings are off and the user presses `?`
- **THEN** the overlay shows only the default shortcuts and a hint that Vim keybindings can be enabled in Settings

### Requirement: Overlays fit every screen
Every menu, popover, picker, dialog and toast SHALL be fully inside the viewport from 360 px wide up, with its close control visible and usable. Below 640 px menus, popovers and pickers SHALL open as bottom sheets across the screen width with a drag handle, at most 90 percent of the viewport height, closing on a drag down on the handle as well as on their close control and a tap outside; from 640 px up they SHALL open next to their trigger, shifted or flipped to stay inside the viewport. A dialog taller than the screen SHALL become a full-screen sheet with a pinned header and close button. A toast SHALL never cover the focused control (it sits above the tab bar on a phone and moves up while a sheet is open).

#### Scenario: Notifications on a phone
- **WHEN** a user on a 390 px wide screen taps the bell
- **THEN** the notifications open as a bottom sheet across the screen with a drag handle, every entry is fully visible and the sheet closes with its close button, a drag down on the handle or a tap outside

#### Scenario: Menu near the edge on a tablet
- **WHEN** a menu's trigger sits near the left edge of a 768 px screen
- **THEN** the menu opens shifted so that it is entirely on screen

#### Scenario: Long dialog
- **WHEN** a dialog's content is taller than the screen
- **THEN** it opens full screen, its content scrolls and its close button stays visible at the top

#### Scenario: Toast above the tab bar
- **WHEN** the user completes a task on a phone and the Undo toast appears
- **THEN** the toast sits above the tab bar and covers no row, and Undo is at least 48 px tall

### Requirement: Consistent overlay behaviour
All overlays SHALL close with Escape and, except destructive confirmations, with a tap outside; move focus into themselves when opened and back to their trigger when closed; keep the page behind from scrolling while open; respect device safe areas; and expose their role and label to assistive technology.

#### Scenario: Escape and focus
- **WHEN** a keyboard user opens a menu and presses Escape
- **THEN** the menu closes and focus returns to the button that opened it

#### Scenario: Background stays put
- **WHEN** a user scrolls inside an open bottom sheet
- **THEN** only the sheet scrolls and the page behind it does not move

### Requirement: Phone layout rules
From 360 px wide up no screen SHALL scroll horizontally, in every interface language, except designated regions (board columns, week grid, wide tables) that scroll inside themselves. On touch screens interactive controls SHALL be at least 48×48 px, or at least 44×44 px with 8 px of space to the next control, and controls shown on hover SHALL always be visible. Long words and URLs SHALL wrap, layouts SHALL follow the visible viewport height and safe areas, and the on-screen keyboard SHALL not hide the focused field, inside a sheet included. A fixed control SHALL NOT cover content: a list reserves the room a floating control needs under its last row.

#### Scenario: Narrow phone
- **WHEN** any screen is shown 360 px wide
- **THEN** the page has no horizontal scrollbar and nothing is cut off at the edges

#### Scenario: Narrow phone in German
- **WHEN** the interface language is German or French and Today, a project, Settings and the drawer are shown 360 px wide
- **THEN** no page scrolls sideways and no control is clipped, with the longer labels wrapped or truncated with their full name in the accessible name

#### Scenario: Row menu on a touch screen
- **WHEN** a touch-screen user looks at the sidebar views or labels
- **THEN** their menu buttons are visible without hovering and at least 48 px in both directions

#### Scenario: Long URL in a comment
- **WHEN** a comment contains a 120-character URL
- **THEN** it wraps inside the comment and the page does not scroll sideways

#### Scenario: Keyboard over a sheet
- **WHEN** the user focuses the comment composer at the bottom of the task sheet on a phone
- **THEN** the sheet scrolls so the composer stays above the keyboard and the sticky header stays visible

### Requirement: Automated layout check
CI SHALL open every screen and every overlay at 360, 390 and 768 px wide, in light and dark themes, in Chromium and in WebKit, and SHALL fail when a page scrolls horizontally outside designated regions, an overlay or its close control is outside the viewport or not clickable, an overlay does not close with Escape and its close button, or a touch target is smaller than 44×44 px.

#### Scenario: A new popover overflows
- **WHEN** a change adds a popover that opens past the screen edge at 390 px
- **THEN** the layout job fails and names the screen, overlay, viewport and engine, with a screenshot

#### Scenario: Safari-only bug
- **WHEN** an overlay works in Chromium but cannot be closed in WebKit
- **THEN** the layout job fails for WebKit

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

### Requirement: Subtask path
The header of a subtask, on the task page and in the docked panel, SHALL show the path from its project through every parent to the task. Each part except the task itself SHALL open that part. The path SHALL be a navigation region named "Task path", and the task SHALL be its current item. A task with one parent SHALL show that parent as its own crumb. A task with more than one parent SHALL keep the project, the nearest parent and the task on one line and put every parent between them in one menu anchored to that line, including below 640 px, where the menu SHALL NOT become a sheet. The chain SHALL stop at a missing or deleted parent and SHALL still show a completed parent. Pressing `u` SHALL open the nearest parent from the task page, and from the docked panel while focus is inside it, and SHALL do nothing to the path while a text field has focus. A task with no parent SHALL keep the header it has without this path.

#### Scenario: Three levels
- **WHEN** the user opens the subtask "Ask finance", whose parent is "Gather numbers", whose parent is "Draft the budget", in the project "Work"
- **THEN** the header reads Work, then a control for the parents in between, then Gather numbers, then Ask finance, and Draft the budget is not a crumb of its own

#### Scenario: The parents in between
- **WHEN** the user opens that control
- **THEN** a menu anchored to it lists Draft the budget, choosing it opens that task, and the page behind is not covered by a sheet

#### Scenario: One parent
- **WHEN** the user opens a subtask whose only parent is "Draft the budget"
- **THEN** the header reads the project, Draft the budget and the subtask, with no control for parents in between

#### Scenario: Up to the parent
- **WHEN** the user presses `u` on that subtask, outside a text field
- **THEN** the parent task opens

#### Scenario: The panel
- **WHEN** the same subtask is open in the docked panel
- **THEN** the path is the first line of the panel, and `u` while focus is inside the panel opens the nearest parent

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

### Requirement: Ask screen
The app SHALL offer an Ask screen, reachable from the sidebar and with the keyboard sequence `g` then `k`, showing the Ask composer and the full skill list. When the assistant is not available to the user, the screen SHALL explain why (not enabled on this server, or not available for encrypted accounts) and SHALL NOT appear in the sidebar for members.

#### Scenario: Keyboard
- **WHEN** a user with the assistant available presses `g` then `k`
- **THEN** the Ask screen opens with focus in the composer

#### Scenario: Encrypted account
- **WHEN** a user whose account uses end-to-end encryption opens the Ask screen by its address
- **THEN** it explains that the assistant cannot read encrypted tasks and shows no composer

### Requirement: Completed logbook
The Completed view SHALL list completed tasks newest first, grouped by the logical day of completion ("Today", "Yesterday", then weekday and date, with the year outside the current year), each group with its count in the group bar's pill, as in every list. It SHALL render the newest 100 and offer a keyboard-reachable "Show more" that renders the next 100, with no fixed cap. It SHALL be computed from local data, work offline and follow synced completions and reopenings.

Its display options SHALL offer Group by Day (the default), Day, then project, Week, Month, Project or None; an Order of Newest (the default) or Oldest first, which applies in every grouping; Show on rows with the same properties as every list, which the rows SHALL follow as they do on other lists; and the projects it is narrowed to, chosen with the Combobox with the Inbox among them; with none chosen it SHALL list every completion. Grouped by project, each project SHALL be one group, and the tasks without a project one group headed "No project" (a completed task is not in the Inbox, OpenSpec `project-organization` "Move to the Inbox"), in the order of its first completion in the chosen order, with its rows in that order. Grouped by week, each week SHALL start on the person's first day of the week and be headed "This week", "Last week", then "Week of" its first day; grouped by month, "This month", "Last month", then the month, with the year outside the current year; both by the logical day of completion. Grouped by None, the listed completions SHALL be one group without a heading. Grouped by Day, then project, each day SHALL be headed as by Day and hold one block per project (tasks without a project as "No project"), in the order of its first completion that day, each block headed by the project and drawn with the project’s colour on its inline-start edge; a native list, with one heading level, SHALL name the day in its first block’s heading. When the completions come from two or more projects, a row of chips, one per project and "No project", SHALL sit above the first group: each turns its project off or on as a toggle button, writing the same narrowing as the project list of the display options, every project on being no narrowing. A search field, opened from a Search button in the page header beside the display options, with only the project chips between the header and the first group, SHALL narrow the listed completions to those with every word of the search in the title or the notes, ignoring case and accents. Narrowing and search SHALL apply before the paging. The options SHALL be kept on the device, never synced; the search SHALL not be kept when the view is left. In this view a completed row SHALL show its check and a muted title without a strikethrough; other lists SHALL keep the strikethrough.

#### Scenario: Grouped by day
- **WHEN** the user completed two tasks today, one yesterday and one on Monday 2026-10-12, and today is Friday 2026-10-16
- **THEN** Completed shows "Today" with two tasks, "Yesterday" with one, then a heading for Monday 12 October with one

#### Scenario: Older history is reachable
- **WHEN** the user has 250 completed tasks and opens Completed
- **THEN** the newest 100 are listed with "Show more" naming 150 more, and pressing it twice lists all 250

#### Scenario: Offline and synced
- **WHEN** the device is offline, the user completes a task, and later another device's completion syncs in
- **THEN** each appears under its completion day without a reload, and reopening a task removes it from its group

#### Scenario: Completed after midnight with a day start
- **WHEN** the user's day start is `04:00` and a task was completed at 01:30 on Thursday 15 October
- **THEN** Completed lists it under Wednesday 14 October, and under "Today" while Wednesday is still the logical today

#### Scenario: A weekly review of two projects
- **WHEN** the user groups Completed by Project and chooses Work and the Inbox
- **THEN** it lists a Work group and a "No project" group, the one with the newest completion first, and no task of another project

#### Scenario: Search
- **WHEN** the user presses the header's Search button and types "cafe invoice" in its field
- **THEN** only completions with both words in the title or the notes are listed, a "Café invoice" among them, the Search button stays marked while the field holds text, and clearing the field lists every completion again

#### Scenario: The count of a day
- **WHEN** the user completed two tasks today
- **THEN** the Today bar shows "2" in its count pill after the label, and a screen reader hears "2 completed tasks"

#### Scenario: Readable done marker
- **WHEN** the user opens Completed
- **THEN** each row shows its check and a muted title without a strikethrough, while a project showing its completed tasks still strikes them through

#### Scenario: Kept on the device
- **WHEN** the user chooses Group by Project on one device and opens Completed on another
- **THEN** the other device shows its own choice, by day unless chosen there, and the first keeps Project after a reload, offline included

#### Scenario: A monthly review
- **WHEN** the user completed tasks on 2 and 14 October and on 30 September, today is 16 October 2026, and the user groups Completed by Month with Order Oldest
- **THEN** Completed shows "Last month" with the 30 September task, then "This month" with the 2 October task before the 14 October one

#### Scenario: Grouped by week
- **WHEN** the user's week starts on Monday, today is Friday 16 October 2026, and tasks were completed on Monday 12 October and on Sunday 11 October
- **THEN** grouped by Week, Completed shows "This week" with the first and "Last week" with the second

#### Scenario: Show on rows
- **WHEN** the user turns Project off in Completed's Show on rows
- **THEN** no completed row shows its project, the display button is marked, and other lists keep their own Show on rows

#### Scenario: Day, then project
- **WHEN** Completed is grouped by Day, then project, and today Ada completed two Work tasks and one Upkeep task
- **THEN** "Today" heads a Work block with a blue edge and its two tasks, then an Upkeep block with a green edge

#### Scenario: Turn a project off from its chip
- **WHEN** Ada taps the Work chip above the list
- **THEN** the Work tasks leave the list, the chip reads as not pressed, and the display options' project list shows the others chosen

### Requirement: Screens read local data through the data layer

Screens in `web/src/app` SHALL read the device's local data only through the data layer in `web/src/lib`, never by opening the local database themselves; the lint run of `make check` SHALL fail on an import of the database module (other than the sign-out and storage-persistence calls) or a use of the database object in a screen, except in tests, test kits, stories and files explicitly allow-listed while another change moves them. Widely read lists (projects, labels, memberships, saved views, preferences, field definitions) SHALL come from one shared live read each, so every screen shows the same rows. Reads stay local: they work offline, and a change from another device appears on every open screen after sync without a reload.

#### Scenario: A screen opens the database

- **WHEN** a screen file in `web/src/app` imports the database object or reads a table directly
- **THEN** the lint run fails and points to the data layer

#### Scenario: A synced change reaches every screen

- **GIVEN** the sidebar, the command palette and a project header are open
- **WHEN** a project is renamed on another device and this device syncs, or the device is offline and the rename is made here
- **THEN** all three show the new name without a reload

### Requirement: One visibility rule for projects

Every screen SHALL apply the same rule to which projects it reads: projects in the Trash (deleted) SHALL be left out everywhere except the Trash, history and statistics; archived projects SHALL be included in the lists screens hand to pickers, quick add and saved views, which leave archived projects out themselves as their own requirements say, and SHALL be left out of browsing lists such as the sidebar tree. The quick add sheet SHALL treat projects exactly as the quick add line of the task views does. The rule is applied to local data, so it holds offline, and an archive, restore or deletion synced from another device moves the project in or out of every list on the next render.

#### Scenario: Archived project in quick add

- **GIVEN** a project "Old" is archived
- **WHEN** the user types `#Old` in the quick add sheet or in a view's quick add line
- **THEN** both treat it the same way, and neither files the task into the archived project

#### Scenario: Archived project in the sidebar and in a picker

- **GIVEN** a task in an archived project
- **WHEN** the sidebar and the task's project picker are shown
- **THEN** the sidebar tree does not list the archived project, and the picker lists it first, marked "archived", as the task's current project

#### Scenario: Deleted project

- **WHEN** a project is moved to the Trash on another device and this device syncs
- **THEN** it disappears from every list except the Trash, where it can be restored

### Requirement: Date-dependent views follow the clock
Today, Upcoming, Anytime, the Logbook headings, the habit streaks and the sidebar counts SHALL move to the new day within a minute of the user's day start (local midnight by default; and on a change of time zone or of the day start preference) while the app stays open, without a reload or a data change. This is local: it works offline, and no operation is written.

#### Scenario: Midnight with the app open
- **WHEN** the app shows Today at 23:58 and a task is due tomorrow
- **THEN** shortly after midnight the task is listed in Today and the sidebar's Today count includes it

#### Scenario: Day start with the app open
- **WHEN** the user's day start is `04:00`, the app shows Today at 03:58 on Thursday and a task is due on Thursday
- **THEN** at midnight nothing moves, and shortly after 04:00 the task is listed in Today and the sidebar's Today count includes it

#### Scenario: Preference synced in while open
- **WHEN** the app shows Today at 01:30 and the day start changes from `00:00` to `04:00` on another device, which syncs
- **THEN** Today re-groups to the previous day's tasks without a reload

### Requirement: Editing shortcuts respect the role
Every list shortcut that changes a task (including skip occurrence, this occurrence only, schedule in the Day view and edit estimate) SHALL do nothing for a task in a project where the user is a viewer, so no local change is made that the server would refuse. Shortcuts that only move the selection or open a task keep working.

#### Scenario: Viewer presses skip
- **WHEN** a viewer selects a recurring task of a shared project and presses Shift+K, Shift+O, s or e
- **THEN** the task is unchanged on the device, no copy is created, the Day view does not open and the panel does not open on the estimate

### Requirement: List actions report failures
An action started from the task list (a bulk key, park, duplicate, this occurrence only, adding a subtask, completing from the panel) that fails SHALL show its message as a toast instead of failing silently.

#### Scenario: Refused duplicate
- **WHEN** duplicating the selected task fails
- **THEN** a toast shows the reason and the list is unchanged

### Requirement: Recovery after a server upgrade
An open tab SHALL recover when the server moves to a new release: when a lazily loaded part of the app is gone, it SHALL reload once on its own (and show a "Reload to update" prompt if the part is still missing right after); when a new service worker takes control, or a newer tab upgrades the local database, it SHALL show a "Reload to update" prompt, and a tab whose database was upgraded elsewhere SHALL close its connection. Offline, the precached release keeps working; local data is untouched.

#### Scenario: Old chunk after an upgrade
- **WHEN** the server was upgraded and an open tab opens a screen whose code chunk no longer exists
- **THEN** the tab reloads into the new release

#### Scenario: New service worker
- **WHEN** a new release's service worker takes control of an open tab
- **THEN** the tab shows "A new version of OpenTodo is ready." with a "Reload to update" button

### Requirement: Missing files are not the app page
The server SHALL answer a request for a missing file under `assets/`, or for any path with a file extension, with 404, and SHALL keep answering extension-less paths with the app page.

#### Scenario: Old chunk requested
- **WHEN** a tab of the previous release requests `/assets/TaskDetail-<old hash>.js`
- **THEN** the server answers 404, not the app page

#### Scenario: Client route
- **WHEN** the browser navigates to `/project/<id>`
- **THEN** the server answers with the app page

### Requirement: Failed actions are shown
When a change the user makes is refused or fails to save (for example making a task its own subtask, a move the target does not allow, or a local database error), the client SHALL show the reason as a toast in the user's language instead of dropping it, and SHALL log promise rejections nobody handled. A refused change is not written, so nothing has to converge.

#### Scenario: Refused subtask
- **WHEN** the user indents a task under a task in another project, or drops a task onto itself
- **THEN** a toast shows the translated reason and the task is unchanged

### Requirement: Title draft survives remote changes
While the user is typing a new title in the task panel, a title change from another device SHALL not replace the text being typed; leaving the field SHALL save the draft as the user's edit, which converges by the normal last-writer-wins rule. An untouched title SHALL follow remote changes.

#### Scenario: Remote rename while typing
- **WHEN** the user is typing a new title and another device renames the task
- **THEN** the field keeps the user's text, and leaving it saves that text

### Requirement: Local data is kept by the browser
After sign-in the client SHALL ask the browser to keep its storage persistent, so the local copy is not evicted under storage pressure or after weeks without a visit; a refusal SHALL change nothing else.

#### Scenario: Persistent storage
- **WHEN** the user signs in on a browser that supports persistent storage
- **THEN** the app requests it once, and works the same whatever the answer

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

### Requirement: Facet editors are popovers
Activating a part SHALL open its editor as a popover anchored to the part from 640 px and as a bottom sheet below, with the facet's name and icon as its title and a footer offering Clear (when the part has a value) and Close. The panel's content SHALL not move while a popover is open. Close, Escape or a committed single-value edit SHALL close the popover and return focus to the part; Clear SHALL remove the value and close it.

#### Scenario: Clear from the footer
- **WHEN** the user opens the deadline part and chooses Clear
- **THEN** the deadline is removed, the popover closes, the When line no longer reads a deadline, and no "×" control is rendered on any line

#### Scenario: Layout stays
- **WHEN** the user opens the Do on part on a 1280×800 screen
- **THEN** the subtasks and the tabs keep their position in the panel while the popover is open

#### Scenario: Phone sheet
- **WHEN** the user taps the labels part on a 390 px wide screen
- **THEN** the labels editor opens as a bottom sheet with the facet's title and Close, and closing it returns to the panel scrolled where it was

### Requirement: When popover shows one segment
The When popover SHALL offer the segments Do on, Start, Deadline, Repeat and Reminders in a segmented control and show one at a time, starting on the segment of the part that opened it (Do on when opened from the Add menu or a shortcut that names no part). The Do on segment SHALL hold the date, the time of day row (a part of the day or a time) and, with a time, its zone.

#### Scenario: Open on the clicked part
- **WHEN** the user activates the "2 reminders" part
- **THEN** the When popover opens on its Reminders segment with the first reminder control focused, and switching to Deadline shows only the deadline field

#### Scenario: Shortcut from the list
- **WHEN** a task is selected in a list and the user presses the deadline shortcut
- **THEN** the panel opens with the When popover on its Deadline segment and the date field focused

### Requirement: Add menu grouped by facet
The Add control SHALL list the properties that have no value under the headings Where, When, How and Who, each with its shortcut, omitting a heading with nothing under it and leaving out a field the person's layout hides, and SHALL end with **Customise fields…**, which opens Settings → Appearance → Layout at Fields. Picking an entry SHALL add the part to its facet line with its editor open and focused; closing the editor without a value SHALL remove the part again and focus the Add control.

#### Scenario: Add an estimate
- **WHEN** the user opens Add, picks Estimate under How, types `1h30` and presses Enter
- **THEN** the How line reads "Priority · 1 h 30", Priority in the faint tone of an unset part, and focus is on the new part

#### Scenario: Cancel leaves no trace
- **WHEN** the user picks Deadline from Add and presses Escape without a date
- **THEN** the When line is unchanged and focus is on the Add control

#### Scenario: Hidden field
- **WHEN** the person's layout hides Estimate and they open Add on a task without an estimate
- **THEN** Estimate is not offered, and the menu ends with Customise fields…

### Requirement: Facet keyboard operation
Each part SHALL be in the tab order; Enter or Space SHALL open its editor; `1` to `4` SHALL keep setting the priority while focus is in the panel outside a text field. Viewers' parts SHALL not be focusable as controls.

#### Scenario: Move between parts
- **WHEN** the user tabs to the first part of the When line and presses Tab, then Enter
- **THEN** focus moves to the next part of the same line and its editor opens; Escape closes it with focus back on that part

### Requirement: Popover triggers toggle
Activating the control that opened an anchored popover (a facet part, a picker trigger, a menu button) while that popover is open SHALL close it in one step, and it SHALL NOT reopen. Activating it while closed SHALL open it. A click on the trigger SHALL never count as a click outside the popover.

#### Scenario: Second click closes
- **WHEN** the When popover was opened from the Do on part and the user clicks the Do on part again
- **THEN** the popover closes, stays closed, and focus is on the Do on part

#### Scenario: No flicker
- **WHEN** the user clicks the Do on part ten times in a row
- **THEN** the popover is open after every odd click and closed after every even click, and is never closed and reopened within one click

#### Scenario: Keyboard toggle
- **WHEN** focus is on a facet part whose popover is open and the user presses Enter on the part
- **THEN** the popover closes and focus stays on the part

### Requirement: Do on segment
The Do on segment of the When popover SHALL show, in order:
1. One date field. Its placeholder SHALL be an example of what it accepts in the interface language (in English "tomorrow 3pm, next fri"). It SHALL show the chosen date in words in the user's date format, accept typed dates, relative words and a date with a time, and preview what it understood (the date and, when typed, the time) before it is committed.
2. Quick choices on one line (Today, Tomorrow, This weekend, Next week), each naming the date it means in its accessible name and tooltip.
3. A month calendar that is visible without opening anything.
4. One time of day row: Any time, Morning, Afternoon, Evening and Time while day parts are on, and Any time, Evening and Time while they are off. The row is enabled only when the task has a do date.
5. Only while Time is chosen, one line holding the time field with suggested times and, at the line's end, the zone behaviour as quiet text ("Floating", or the city of a fixed zone) that opens the zone choices.

The row SHALL select Time when the task has a due time, else the task's part, else Any time. A task holding both a part and a time SHALL show the part selected and the time line. Within this row a part and a time SHALL be exclusive:
- choosing a time SHALL write the time together with the Any time pairing;
- choosing a part SHALL write that part's pairing together with the date without a time or zone;
- choosing Any time SHALL write the Any time pairing and remove the time.

Each choice SHALL be one batch of field operations with Undo, applied at once offline and converging by per-field last-writer-wins. The word for the part SHALL be "Evening", never "This Evening". The segment SHALL NOT contain a clear button of its own (Clear is in the popover's footer), a "No date" choice, an "Add time" or "Remove time" control, or a zone shown as a button-styled value or on a line of its own. Without a time it SHALL show nothing about time zones.

#### Scenario: Pick tomorrow in one click
- **WHEN** the user opens the Do on part of an undated task and chooses Tomorrow
- **THEN** the task is due tomorrow, and the When line reads "Tomorrow"

#### Scenario: Typed date with a preview
- **WHEN** the user types `fri` into the date field
- **THEN** a line under the field reads the next Friday's date in words before Enter is pressed, and Enter sets it

#### Scenario: Typed date and time
- **WHEN** the user types `tomorrow 3pm` into the date field of an evening task and presses Enter
- **THEN** the task is due tomorrow at 15:00, its part is Any time, the row shows Time selected with "15:00", and one Undo restores the earlier date and Evening

#### Scenario: Placeholder teaches the field
- **WHEN** the user opens the Do on segment of an undated task in English
- **THEN** the date field's placeholder reads "tomorrow 3pm, next fri"

#### Scenario: Dates in words
- **WHEN** the user's date format is day-month and the task is due 2026-10-22
- **THEN** the date field reads "Thu 22 Oct" and no field shows `10/22/2026`

#### Scenario: Evening on a later day
- **WHEN** a task is due next Tuesday and the user chooses Evening in the time of day row
- **THEN** the row reads "Evening", the task's `evening` is true and its `day_part` null, and nothing in the segment reads "This Evening"

#### Scenario: Adding a time
- **WHEN** the user chooses Time in the row of a Morning task and then the suggestion 09:00
- **THEN** the task is due at 09:00, its part is Any time, and the line under the row reads "09:00" with "Floating" at its end

#### Scenario: A part replaces the time
- **WHEN** a task due tomorrow at 19:30 is open and the user chooses Afternoon
- **THEN** the task is due tomorrow without a time, its part is Afternoon, the time line is gone, and Undo restores 19:30

#### Scenario: No zone without a time
- **WHEN** the task is due on a date with no time
- **THEN** the segment shows no zone and no hint about time zones

#### Scenario: Both stored
- **WHEN** a task synced from an older client is Evening and due at 08:00
- **THEN** the row shows Evening selected and the time line with "08:00", and nothing is written until the user chooses

#### Scenario: Day parts off
- **WHEN** day parts are off and the user opens the Do on segment of a dated task
- **THEN** the row offers Any time, Evening and Time

#### Scenario: No date yet
- **WHEN** the task has no do date
- **THEN** the time of day row is shown disabled, and picking a date in the calendar enables it without moving the segment's content

### Requirement: Keyboard navigation to Focus
Outside text fields, `g` then `Shift+F` SHALL open the Focus screen (OpenSpec change `focus-mode`), like the other `g` navigation keys, and the `?` cheat sheet SHALL list it under "Go to a view". On the Focus screen itself Space, Enter, Esc, `b` and `n` SHALL be the view's own keys and SHALL not run any list or panel shortcut.

#### Scenario: Navigate to Focus
- **WHEN** focus is not in a text field and the user presses `g` then `Shift+F`
- **THEN** the Focus screen opens on the first task of today's focus, or on its task picker when there is none

#### Scenario: No list keys on the Focus screen
- **WHEN** the Focus screen is shown and the user presses `c` or `j`
- **THEN** nothing happens, because the screen hosts no task list

### Requirement: App icons
The installed app's icons SHALL be the colour variant of the brand mark: the SVG favicon, the 192 and 512 px manifest icons, a 512 px maskable icon and the Apple touch icon, all generated from the one brand source and served under the same paths as today so that installed apps and bookmarks update their icon on the next load without a manifest path change. The sign-in, setup, reset, invitation and email screens SHALL show the mono mark beside the wordmark instead of an image of the icon. The precached shell SHALL include the new icon files, so an installed app shows its icon offline.

#### Scenario: Installed icon updates
- **WHEN** a person who installed the app before this version opens it after the update
- **THEN** the home screen or dock icon shows the brand mark on the slate square after the browser's next icon refresh, and the app's manifest lists the same icon paths as before

#### Scenario: Sign-in shows the mark
- **WHEN** a visitor opens the sign-in screen in light and in dark
- **THEN** the card starts with the mono mark at 32 px and the wordmark, and no raster icon is requested for the screen

#### Scenario: Offline icon
- **WHEN** the installed app is opened without network
- **THEN** the shell and its icons load from the precache and the browser shows the brand mark in the title bar

### Requirement: Overlay motion
Each overlay kind SHALL enter and leave with a fixed motion: a dialog from 640 px up fades and scales up slightly within the emphasis duration and leaves in about three quarters of it; a phone sheet slides up within the emphasis duration and slides down in about three quarters of it; the task panel slides in from its edge within the emphasis duration when opened from closed and slides out in about three quarters of it, and switching the task it shows SHALL NOT replay the slide; a toast slides up within the emphasis duration and fades out; menus, popovers, tooltips and the command palette fade in within the interface duration and close at once. A bottom sheet closed by a drag, a menu's sheet included, SHALL leave from where the finger left it, sliding down and fading in about three quarters of the emphasis duration, and SHALL NOT jump back to its place first. Entrances SHALL use the spring ease-out; an overlay SHALL accept input from its first frame; focus SHALL move as "Consistent overlay behaviour" requires regardless of motion. Under reduced motion every overlay fades only; under no motion it appears and disappears at once.

#### Scenario: Dialog on a desktop
- **WHEN** the user opens the share dialog at 1280 px
- **THEN** the dialog fades in and scales from slightly smaller to its size within 250 ms and its first field has focus before the animation ends

#### Scenario: Panel switches tasks without replaying
- **WHEN** the task panel is open on one task and the user presses the open key on another row
- **THEN** the panel's content changes with no slide

#### Scenario: Menu closes at once
- **WHEN** the user picks an item in a row menu
- **THEN** the menu disappears with no exit animation and the action's effect is visible immediately

#### Scenario: Reduced motion
- **WHEN** reduced motion is requested and the user opens a phone sheet
- **THEN** the sheet fades in with no slide and closes with a fade

#### Scenario: A sheet dragged away
- **WHEN** the user drags a menu's sheet 140 px down on a phone and lets go
- **THEN** the sheet slides on down and fades from where it was released

### Requirement: Interface audit tour
The repository SHALL provide one command that opens every entry of the screen inventory on the built web app with a seeded account at 360, 768 and 1280 px wide, in light and dark, in English and German, saves a screenshot of each, measures the interface budget (rows of chrome above a list's first item, task properties visible by default, primary sidebar destinations, vertical scroll regions), WCAG 2.2 AA violations, each audited interface rule (OpenSpec `design-system` "Audited interface rules"), the time from navigation to the first task row rendered from the local copy while the server is unreachable, and story coverage of the core screens, and writes a JSON report and an HTML contact sheet. The tour SHALL change nothing in the app or the repository, SHALL run in CI as a non-blocking job that uploads the report at least nightly on the default branch and on demand on any branch, without delaying the checks of a pull request or the image publishing of a push, and SHALL have a strict mode that fails on budget, overflow, story-coverage and reduced-motion violations once the maintainer turns it on. Under reduced motion the tour SHALL watch every overlay of the inventory as it opens, at 1280 px with a mouse and at 360 px as a touch device, completing a task in Today, and dragging a card to the next board column, a task to the next day of the Plan and a block down an hour in the Week, from before the action until it settles, so a movement that ends before a snapshot is still reported. Each violation SHALL name the screen, the width, the theme, the language, the rule and the element.

#### Scenario: Full tour on a code change
- **WHEN** a change under `web/src` is merged and the nightly run starts on the default branch
- **THEN** the audit job uploads a report with one screenshot per inventory entry, width, theme and language, and a ranked list of violations, without failing anything

#### Scenario: Tour on demand for a pull request
- **WHEN** a contributor starts the audit workflow on a pull request's branch
- **THEN** it uploads the same report for that branch, and the pull request's checks neither wait for it nor fail on it

#### Scenario: Strict mode on a budget violation
- **WHEN** strict mode is on and a screen renders three rows of chrome above its first task at 1280 px
- **THEN** the audit fails naming the screen, the width and the rule

#### Scenario: Server unreachable on a second visit
- **WHEN** the tour loads the Inbox a second time with the server stopped
- **THEN** the report records the time to the first task row rendered from the local copy, and the screen is captured as it is shown offline

#### Scenario: Story coverage in the report
- **WHEN** a core screen has no story
- **THEN** the report lists it under story coverage, and strict mode fails on it

#### Scenario: Tour on a developer's machine
- **WHEN** a contributor runs the audit command with a Chromium on disk
- **THEN** the report and the contact sheet are written to a directory the command names, and the command exits non-zero only in strict mode

#### Scenario: A sheet slides under reduced motion
- **WHEN** a change gives the phone task sheet a 120 ms slide without a reduced-motion rule and the tour runs
- **THEN** the report lists a movement under reduced motion for the task panel at 360 px naming the sheet and `transform`, and strict mode fails on it

#### Scenario: A drag placeholder moves
- **WHEN** the board's drop placeholder grows its height while a card is dragged under reduced motion
- **THEN** the report lists a movement for the board drag naming the placeholder and `height`

#### Scenario: A push to main does not wait for the audit
- **WHEN** a pull request is merged and CI runs for the push to `main`
- **THEN** the push run does not run the audit and publishes the image once its other checks passed, and the next nightly audit covers `main`

### Requirement: Day page briefing

Today and Upcoming SHALL show a briefing under the title: a bold lead sentence, then at most one more sentence. The briefing SHALL be computed on the device from the local rows: the tasks of projects that are not archived, the in-app notification cache, the close of the day, the calendar grid's day length and the logical today. It SHALL need no network and no model, SHALL work offline, and SHALL follow changes from other devices as they sync and the clock as the day rolls over, like the list under it. Two devices with the same rows and the same day length SHALL show the same briefing. The briefing writes nothing.

On Today with tasks in the list, the briefing SHALL name at most three things that stand out, in this order:
- **Late:**
  - the overdue tasks Today lists, leaving out blocked tasks;
  - one late task is named with how many days late it is, counted from its due date, or from a passed deadline when that is older;
  - more than one is a count;
  - in the danger tone.
- **Load:**
  - when the estimates of Today's tasks (late ones included) exceed the day length, today's planned time against the day length;
  - otherwise, the first of the next seven days whose estimates reach the day length, by weekday;
  - in the warning tone.
- **Replies:**
  - unread notifications of a mention or a reply on a task page;
  - one is named by who answered and about which task, using the device's own copy of the title when the notification carries none;
  - more than one is a count.

The lead SHALL say how many things matter today, and the facts SHALL follow as one sentence. With nothing to name, the briefing SHALL say that nothing stands out, how many tasks are planned and, when there are estimates, the planned time.

When Today's list is empty, the lead SHALL be "All done for today." if the day was closed or a task was completed on the logical today, and otherwise that nothing is planned for today. It SHALL be followed by tomorrow: how many tasks Upcoming lists for tomorrow and the first of them by due time then priority, with its time; or that nothing is planned for tomorrow yet.

On Upcoming the lead SHALL say how many tasks the next seven days hold. When there are any, it SHALL be followed by:
- every one of those days that is already full, or that every day still has room;
- and tomorrow as above.

The parts of the briefing SHALL lead to what they name. A task the briefing names (one late task, the task a reply is about, tomorrow's first task) SHALL open that task's page, returning to the page it was opened from. A count of late tasks SHALL tick exactly those tasks in Today's list, as bulk selection does, and scroll to the first; from any other page it SHALL open Today first. The ticks SHALL be an ordinary selection: the selection bar SHALL offer its actions and Escape SHALL clear it. A full day SHALL open Upcoming scrolled to that day; where the briefing names several full days, each day's name SHALL be its own link to that day, inside the one sentence the language's list pattern and plural build, while a single full day links its whole clause. Replies that are not about one named task SHALL open the notifications. Each part SHALL keep its tone, SHALL be reachable with the keyboard, SHALL be underlined on hover and keyboard focus, and SHALL have an accessible name that says where it leads. Following a part writes nothing.

The day page's menu on Today and Upcoming SHALL offer to hide the briefing and, once hidden, to show it again, and Settings → General SHALL offer the same choice as a "Show the briefing" switch. The choice SHALL be a synced preference of the account (`user_prefs.briefing`, "hidden" or shown): it SHALL work offline, reach the account's other devices with sync and converge by last-writer-wins; an empty or unknown value SHALL read as shown. With the briefing hidden the day head SHALL keep its title and date. The Daily check SHALL keep its opening sentence either way.

#### Scenario: Three things
- **WHEN** "Renew the passport" was due two days ago, Monday's estimates fill the eight-hour day, and Mia's unread mention is about "Boiler"
- **THEN** Today's briefing reads "Three things matter today. Renew the passport is 2 days late, Monday is already full, and Mia answered about Boiler."
- **AND** the late part is in the danger tone, the full day in the warning tone, and the titles are shown as written

#### Scenario: A calm day
- **WHEN** Today lists two tasks for today with 45 minutes estimated, nothing is late, no later day is full and no reply is unread
- **THEN** the briefing reads "Nothing stands out today. 2 tasks are planned, about 45m in all."

#### Scenario: Today past the day length
- **WHEN** today's tasks hold nine hours of estimates and the day length is eight hours
- **THEN** the briefing names today's nine hours against the eight-hour day instead of a later full day

#### Scenario: Blocked late task
- **WHEN** the only late task waits for an open blocker
- **THEN** the briefing names nothing late

#### Scenario: All done
- **WHEN** the user completed the last task of Today, and tomorrow holds four tasks, the first "Standup" at 09:30
- **THEN** the briefing reads "All done for today. Tomorrow starts with 4 tasks; the first is Standup at 9:30 AM." in the user's time format

#### Scenario: A clear day
- **WHEN** nothing was due today and nothing was completed today
- **THEN** the briefing starts "Nothing is planned for today." and goes on with tomorrow

#### Scenario: Upcoming
- **WHEN** the next seven days hold six tasks, Friday and Monday are full and tomorrow holds one task, "Groceries"
- **THEN** Upcoming's briefing reads "6 tasks in the next seven days. Friday and Monday are already full. Tomorrow starts with one task; the first is Groceries."

#### Scenario: Offline and after sync
- **WHEN** the device is offline and another device completed the late task earlier
- **THEN** the briefing still names it until the completion syncs, and drops it as soon as it arrives, without a reload

#### Scenario: Reply read
- **WHEN** the user opens the task the unread reply was about
- **THEN** the reply leaves the briefing

#### Scenario: Open the late tasks
- **WHEN** Today's briefing reads "Two things matter today. 2 tasks are late and Mia answered about Boiler." and the user activates "2 tasks are late"
- **THEN** exactly those two tasks are ticked in Today's list, the first is scrolled into view, the selection bar offers its actions, and nothing was changed

#### Scenario: The late tasks stay a selection
- **WHEN** the user activates "2 tasks are late" and then presses Escape
- **THEN** the selection bar showed "2 selected" with its actions, and Escape clears both ticks and the bar

#### Scenario: Open a named task
- **WHEN** the user activates "Renew the passport" in the briefing and then presses Escape
- **THEN** the task's page opens, and Escape returns to Today

#### Scenario: Open a full day
- **WHEN** the user activates "Monday is already full" on Today
- **THEN** Upcoming opens scrolled to Monday's group

#### Scenario: Open one of several full days
- **WHEN** Upcoming's briefing reads "Friday and Monday are already full." and the user activates "Monday"
- **THEN** Upcoming scrolls to Monday's group; "Friday" and "Monday" are separate links named "Friday, open in Upcoming" and "Monday, open in Upcoming"

#### Scenario: Several full days in another language
- **WHEN** the interface is in Italian and Friday and Monday are full
- **THEN** the clause reads "Venerdì e lunedì sono già al completo" with "Venerdì" and "lunedì" as the two links

#### Scenario: Open the replies
- **WHEN** the briefing says "3 replies are waiting" and the user activates it on a phone
- **THEN** the drawer opens with the notifications list open

#### Scenario: Keyboard
- **WHEN** the user tabs into the briefing
- **THEN** each part is a stop in reading order, underlined while focused, and announced with where it leads

#### Scenario: Hide the briefing
- **WHEN** the user chooses "Hide briefing" in Today's menu while offline
- **THEN** Today shows its title and date without the sentence, Upcoming does too, and after sync the user's other devices hide it as well

#### Scenario: Show it again
- **WHEN** the briefing is hidden and the user chooses "Show briefing" in Upcoming's menu
- **THEN** the sentence is back on Today and Upcoming

#### Scenario: Daily check while hidden
- **WHEN** the briefing is hidden and the user opens the Daily check
- **THEN** the Daily check still opens with Today's briefing

#### Scenario: The switch in Settings
- **WHEN** the user turns off "Show the briefing" in Settings → General while offline
- **THEN** Today and Upcoming show their title and date without the sentence, the day pages' menu offers "Show briefing", and after sync the user's other devices hide it as well

### Requirement: Task page
A task opened from a list SHALL remember that list: its address, its name, its tasks in display order and its scroll position. The page SHALL show the task's place in that list as "n / m" with controls for the next and previous task, and `j` and `k` SHALL open the next and previous task in place, so Escape still returns in one step. Opening any other task from the page (a subtask, the parent, a related task) SHALL add a history entry, so the browser's Back or the back gesture returns to the task it was opened from; Escape and Close SHALL still return to the list in one step, without leaving an extra entry. Escape (outside a text field and outside an overlay), Close and the phone's Back SHALL return to that list with the task selected and the list scrolled where it was. A task opened from outside a list (a reminder, a notification, the command palette) SHALL return to the task's own list (its project, or the Inbox); a task opened from its address alone (a link) SHALL show no place in a list and SHALL return to the task's own list with the task selected. A reloaded task page SHALL show no place in a list and SHALL still return to the list the task was opened from. A task opened from a list a native shell draws SHALL return to that list in the same way. Addresses of the form `?task=<id>` SHALL keep working and open the task's page over the page in the address.

#### Scenario: Step through a list
- **WHEN** the user opens the second of three tasks in a project and presses `j`
- **THEN** the third task's page shows "3 / 3", the next control is disabled, and a further `j` does nothing

#### Scenario: Back from a subtask's page
- **WHEN** the user opens a task from the Inbox, opens one of its subtasks from the page and uses the browser's Back
- **THEN** the parent task's page shows; Escape there, or on the subtask's page instead, returns to the Inbox in one step

#### Scenario: Back to the same spot
- **WHEN** the user scrolled Upcoming down, opened a task, stepped to the next one with `j` and pressed Escape
- **THEN** Upcoming shows at the same scroll position with the task last shown selected, and the browser's history holds no extra entry

#### Scenario: Opened from a link
- **WHEN** the user opens `/task/<id>` of a task in the Inbox from a bookmark and chooses Close
- **THEN** the Inbox opens with that task selected

#### Scenario: Older link
- **WHEN** the user opens `/upcoming?task=<id>`
- **THEN** the task's page opens, and Escape returns to Upcoming

#### Scenario: Opened from a native list
- **WHEN** the user opens a task of the project "Home" from the app's native Today and taps Back
- **THEN** Today shows, not the project

#### Scenario: Reloaded in the background
- **WHEN** the user opens a task from Today, the phone reloads the page while the app is in the background, and the user taps Back
- **THEN** Today shows

### Requirement: A timed due with an estimate reads as its block
Where the task page, the task panel's facet line and the phone's facts card show a task's due (the Do row), a due with a time and an estimate SHALL read as the block the calendar draws: the day, the start time and the end time ("Today 12:00–13:30"), in the user's time format, followed by the zone's city when the time is fixed to a zone. The end SHALL stay on the due's day (23:59 at the latest), as on the calendar. A due with a time and no estimate SHALL read as the day and the time only; a due without a time, as the day only. The Start row stays the date from which the task is available and is not the block's start.

#### Scenario: Placed on the calendar
- **WHEN** the user drags a task with a 90-minute estimate to today at 12:00 in the Week and opens the task from its project
- **THEN** the Do row reads "Today 12:00–13:30", and the Start row is unchanged

#### Scenario: No estimate
- **WHEN** a task is due tomorrow at 15:00 with no estimate
- **THEN** the Do row reads "Tomorrow 15:00"

#### Scenario: Fixed to a zone
- **WHEN** a task is due tomorrow at 15:00 fixed to New York with a one-hour estimate, for a viewer in New York
- **THEN** the Do row reads "Tomorrow 15:00–16:00 New York"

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

### Requirement: The panel slot stays in place while it fills
When the open panel shows "No task selected" and a task is chosen, the panel SHALL stay on screen at its width at every moment until the task shows, so the list beside it never widens and narrows again. Showing that task SHALL NOT replay the panel's slide-in, which belongs to opening from closed. This holds after going to another list, on a first selection, and while the task is still being read from the device. It changes no data, so it needs no network.

#### Scenario: First task after changing projects
- **WHEN** a user with the side panel opens "Home", goes to the project "Work" so the panel reads "No task selected", and clicks the title of "Order the tiles"
- **THEN** the panel is on screen at its width in every frame until "Order the tiles" shows in it, the list's width never changes, and the panel does not fade or slide in

#### Scenario: Opening from closed still slides in
- **WHEN** the side panel is closed and the user presses Enter on a selected task
- **THEN** the panel opens with that task and slides in from its edge, as "Overlay motion" describes

#### Scenario: A task that does not exist
- **WHEN** the panel reads "No task selected" and a link to a task that was deleted is opened
- **THEN** the empty pane stays in place and no task panel appears

### Requirement: Task panel notes in full
In the docked panel the notes SHALL be shown in full at rest, with no clamp, fade or "Show all" control, as on the task page. Long notes SHALL grow inside the panel's one scrolling body and SHALL NOT get a scroll region of their own, so the screen keeps its scroll-region budget. Opening another task SHALL show its notes in full too; nothing about the notes is remembered per task.

#### Scenario: Long note in the panel
- **WHEN** the user opens a task whose notes are forty lines long on a 1280×800 screen
- **THEN** the facet lines are in view at the top of the panel body, the whole note follows the attachments without a "Show all" control, and scrolling the panel body reaches the end of the note and then the tabs

#### Scenario: No extra scroll region
- **WHEN** the project screen shows the list with the panel open on a task with a two-hundred-line note
- **THEN** the screen has at most three vertical scroll regions (the sidebar, the list and the panel body) and the note itself does not scroll

#### Scenario: Next task
- **WHEN** the user reads a long note in the panel and presses `j`
- **THEN** the next task's facet lines are at the top of the panel body and its note is shown in full

### Requirement: The keyboard cursor stays in sight
When the keyboard moves the selection in a task list (project lists, the standard views, saved views, the New view page), the selected row SHALL be scrolled fully into view below everything pinned at the top of the list, such as the sticky page header or a group header, and above the bottom edge, scrolling only as far as that needs. Moving to the first row SHALL scroll the list to its very top.

#### Scenario: Moving up a long list
- **WHEN** the user moves to the last of 40 tasks with the down arrow and then back up with the up arrow
- **THEN** every selected row is fully visible below the page header, never behind it

#### Scenario: Back at the first task
- **WHEN** the user reaches the first task with the up arrow
- **THEN** the list is scrolled to the top and the page header and quick add show again

### Requirement: Copy buttons work without https
Every Copy button SHALL put its text on the clipboard whether the app is opened over https, on localhost or over plain http at another address, using the Clipboard API where the browser offers it and the browser's copy command otherwise. A button SHALL confirm the copy only once the text is on the clipboard; when the browser refuses both ways, it SHALL say so and suggest copying by hand where the text is shown.

#### Scenario: MCP address over plain http
- **WHEN** the owner opens Settings → Integrations → AI assistants (MCP) at `http://192.168.1.10:8080` and clicks Copy URL
- **THEN** pasting gives `http://192.168.1.10:8080/mcp` and the button reads "Copied"

#### Scenario: Recovery key is not reported copied when it was not
- **WHEN** the browser refuses every way of copying and the user clicks Copy on the encryption recovery key
- **THEN** the panel does not mark the key as copied

### Requirement: Static startup colours match the default appearance
Before the app applies a synced appearance, the static `theme-color` metas and the web app manifest SHALL use the default OpenTodo bars: the emerald light bar `#047857` for the light scheme and the dark canvas `#0d0e10` for the dark scheme. The light fallback in `public/appearance.js` SHALL use `#047857`, and the manifest's splash `background_color` SHALL be the dark canvas `#0d0e10`, because a manifest has one splash colour and a bright flash on a phone in dark mode is worse than a dark splash before a light app. A test SHALL read `index.html`, `public/appearance.js` and `vite.config.ts` and fail when a static value drifts from the default appearance.

#### Scenario: Android status bar before and after load
- **WHEN** someone with the default emerald appearance opens the installed app in light mode on an Android phone
- **THEN** the status bar is `#047857` from the first frame and keeps that colour after the app applies the synced appearance

#### Scenario: Splash of the installed app
- **WHEN** the installed app starts on a phone, in either scheme
- **THEN** the manifest's splash background is the dark canvas `#0d0e10`

### Requirement: Back closes the open overlay on a touch device
On a device with a coarse pointer, outside WebKit (Safari and the other iOS browsers, which have no system Back of this kind), the system Back SHALL close the topmost open overlay (a dialog, a menu, a popover, a sheet, the command palette, the assistant panel, a help panel or the phone drawer) and SHALL leave the page underneath on its address, instead of navigating behind the overlay. Each open overlay SHALL own one history entry at the address it was opened from, numbered by its place in the overlay stack; a second Back SHALL then navigate as it would with no overlay open. Back SHALL close the overlays one at a time, the topmost first, and overlays that close together (a dialog and the dialog over it, or a single action that closes two) SHALL remove their entries together so no marker remains. Closing an overlay with its own control, Escape or a tap outside SHALL remove its entry as well, so a later Back navigates and never reopens a stale marker. A navigation made while an overlay is open SHALL take the overlay's entry, so Back returns to the page the overlay was opened from. With a fine pointer the browser's Back SHALL keep navigating and SHALL NOT be used to close overlays. The entries are device interface state: they are never written to the server or synced.

#### Scenario: Back closes a dialog
- **WHEN** a user on a phone opens a dialog from a list and presses the system Back
- **THEN** the dialog closes, no task behind it opens, and the list keeps its address, scroll position and focus

#### Scenario: Two overlays close one at a time
- **WHEN** a dialog is open over a list and a second dialog opens over it, and the user presses Back twice
- **THEN** the second dialog closes on the first Back, the first closes on the second, and the list stays shown

#### Scenario: A closed overlay leaves no entry
- **WHEN** the user closes a sheet with its close button and then presses Back
- **THEN** Back navigates to the previous page and does not reopen the sheet

#### Scenario: The phone drawer closes on Back
- **WHEN** the user opens the phone drawer on a 390 px phone and presses the system Back
- **THEN** the drawer closes and the page it was opened from stays on screen

#### Scenario: A destination chosen in the drawer keeps the page behind it
- **WHEN** the user opens the drawer from Today, taps a project and then presses Back
- **THEN** the project opens with no marker left over, and Back returns to Today

#### Scenario: A mouse keeps the browser's Back
- **WHEN** a user with a mouse or trackpad opens a dialog and presses the browser's Back
- **THEN** the browser navigates and the dialog is not what closed

### Requirement: Task panel proportions
In the docked task panel and on the task page:
- The task's checkbox SHALL be centred on the first line of its title, whether the title takes one line or more, and SHALL share its left edge with the facet lines' icons below it.
- The panel's title SHALL be set in the title step (16 px), smaller than the page's title.
- Facet lines, section headings and subtask rows SHALL use the 32 px row step of the panel (44 px on a coarse pointer).
- No element of the panel's head SHALL be wider than the panel's content column.

This is presentation only and the same offline.

#### Scenario: Two-line title
- **WHEN** the docked panel shows a task whose title wraps to two lines
- **THEN** the checkbox is centred on the first line, and its left edge lines up with the When line's icon

#### Scenario: Touch
- **WHEN** the task page is shown on a tablet without a fine pointer
- **THEN** every facet line and subtask row is at least 44 px tall

### Requirement: Quiet subtask checklist
The Subtasks section of the task panel and the task page SHALL be a heading followed by a checklist:
- The heading SHALL carry the section's weight: "Subtasks" at the label size in medium weight, the count "2 of 5" and the progress bar.
- Each subtask SHALL be a quiet checklist row: a 16 px checkbox and the title in the default tone at the body size, with no border, no background and no icon of its own.
- A completed subtask SHALL read in the faint tone with its strike. Completed subtasks SHALL fold into one line after the checklist, "2 completed" and Show, so the open ones stay together (GitHub issue #3805); Show lists them in their places and the line then reads Hide completed. A subtask ticked while the section is shown SHALL stay in view until the task is shown again. The count in the heading SHALL stay as it is. Nothing of this is stored or synced. In an expanded row the same applies.
- The row's actions SHALL appear on hover or focus within it, always on a coarse pointer.
- The add field SHALL be the last row, reading "Add a subtask" in the faint tone until focused.

Ticking and editing write through the usual task operations, offline included, converging by per-field last-writer-wins.

#### Scenario: Heading and items
- **WHEN** a task has five subtasks, two done
- **THEN** the section shows "Subtasks", "2 of 5" and the progress bar in its heading, then the three open ones as checklist rows without borders and the line "2 completed" with Show, which shows the two done ones in the faint tone with their strike

#### Scenario: Tick offline
- **WHEN** the device is offline and the user ticks a subtask in the panel
- **THEN** the row is shown done at once, the heading reads "3 of 5", and the change syncs on reconnect

#### Scenario: A subtask ticked stays in view
- **WHEN** a task has five subtasks, two done and folded, and the user ticks a third
- **THEN** the third stays in its place, done, and the line still reads "2 completed" until the task is shown again

### Requirement: Compact estimate editor
The estimate editor SHALL be one field and one row of four presets:
- The field accepts typed durations (`45`, `1h30`, `90m`), and ↑ and ↓ change the value by 15 minutes.
- The presets are 15m, 30m, 1h and 2h, in the interface face as quiet segments, the chosen one selected.
- Clear is in the editor's footer, as in the other facet editors.

Choosing or typing a value SHALL write the estimate in minutes as one operation with Undo, offline included, converging by last-writer-wins. A value outside the estimate's range SHALL be refused with a message and leave the task unchanged.

#### Scenario: Preset
- **WHEN** the user opens the Estimate part and chooses 30m
- **THEN** the How line reads "30 min" and the editor shows 30m selected

#### Scenario: Arrow keys
- **WHEN** the field holds `1h` and the user presses ↑ twice
- **THEN** the field reads `1h 30m` and Enter writes 90 minutes

### Requirement: A note for an engine too old for the app
Before the app's code runs, the page SHALL check for the CSS the interface needs (oklch and color-mix colours, container queries: Chrome and Android System WebView 111, Safari 16.4, Firefox 128). When it is missing, the page SHALL show a note instead of the app, in the browser's language when it is a shipped language and in English otherwise, naming the minimum versions and the engine version it found, and saying that on Android a browser with its own engine works where the system WebView cannot be updated. A current engine SHALL see no change.

#### Scenario: An old Android WebView
- **WHEN** the Android app opens a server on a phone whose system WebView reports Chrome 83 and the language is Chinese
- **THEN** the screen shows the note in Chinese with the minimum versions and "Chrome 83.0.4103.106", not a blank page

#### Scenario: A current browser
- **WHEN** a browser with the needed CSS opens the app
- **THEN** no note is shown and the app starts as before

### Requirement: Task page controls on touch do not overlap
On a coarse pointer the controls at the top of a task's page (Back and the menu in the phone bar, the completion circle, the title) and its conversation tabs (Comments, Activity, History, Time) SHALL each take taps in an area of at least 44 by 44 CSS pixels, and no two of these areas SHALL overlap by more than 4 CSS pixels on both axes. A tap SHALL act on the control whose area it is in. The completion circle's area SHALL begin where the page begins under the bar, at the top of the title's first line, and reach down beside the title; the circle itself SHALL stay centred on the title's first line, and neither it nor the title SHALL move. The comment field pinned to the bottom of the page MAY lie under the tab row while its own place is further down the page; scrolling to the end of the page SHALL bring it to its place under the conversation, with the tabs clear of it. With a fine pointer nothing SHALL change. This is presentation only: completing, going back and switching tabs write what they wrote before, so it is the same offline.

#### Scenario: Circle under the bar
- **WHEN** a task's page is shown at 360 px on a touch screen, scrolled to its top, and the user taps the bottom edge of Back, then the top edge of the completion circle's area
- **THEN** the first tap returns to the list and completes nothing, and the second completes the task and the page stays

#### Scenario: Circle on the first line
- **WHEN** a task whose title takes two lines is shown at 360 px on a touch screen
- **THEN** the circle is centred on the title's first line, and its area is 44 px tall from the top of that line

#### Scenario: Tabs near the bottom
- **WHEN** a task with no comments is shown at 360 px on a touch screen and the tabs sit just above the pinned comment field
- **THEN** a tap on each of Comments, Activity, History and Time selects that tab, and after scrolling to the end of the page the comment field is below the tabs with none of it under them

#### Scenario: A mouse is unchanged
- **WHEN** the same page is shown at 1280 px with a mouse
- **THEN** the completion control is 24 px, centred on the title's first line, as before

### Requirement: A bottom sheet is dragged away
Every bottom sheet (a menu, popover or picker below 640 px, and a dialog shown as a bottom sheet) SHALL follow a finger that moves down from its handle or its header, and from its body while no content between the finger and the sheet is scrolled away from its top; a drag that starts on scrolled content, in a text field or on an element with a drag of its own SHALL scroll or act as it does without the sheet, and a drag that starts sideways or upward SHALL NOT move the sheet. The sheet SHALL never move above its resting place. Released more than 80 px below where the drag began, or released in a downward flick, the sheet SHALL close; released earlier it SHALL return to its place with the spring ease within the emphasis duration. A dialog shown as a bottom sheet SHALL show the same drag handle as a menu sheet. A dialog that does not close on a tap outside SHALL NOT close on a drag, SHALL NOT move and SHALL show no handle, so one rule decides both. Under reduced motion and under no motion the sheet SHALL NOT move with the finger: it closes when released past the same distance or flick and otherwise stays. Closing by a drag SHALL be the same close as the close control: focus returns to the trigger, the page behind stays where it was and, on a touch device, the overlay's history entry is removed, so a later Back navigates. The close control, Escape, a tap outside and Back SHALL keep working, and a dialog that fills the phone's screen SHALL NOT be dragged. The gesture is device interface state: it writes no data, works offline and syncs nothing.

#### Scenario: The bulk actions sheet follows the finger
- **WHEN** a user on a 360 px phone opens the bulk actions and drags its handle 140 px down
- **THEN** the sheet moves down with the finger, and on release it closes and focus is back on the button that opened it

#### Scenario: A short drag springs back
- **WHEN** the user drags a sheet's header 40 px down slowly and lifts the finger
- **THEN** the sheet returns to its place and stays open

#### Scenario: A flick closes
- **WHEN** the user flicks a sheet's handle 60 px down
- **THEN** the sheet closes

#### Scenario: Scrolled content scrolls
- **WHEN** the notifications sheet is scrolled down and the user drags down on its list
- **THEN** the list scrolls back toward its top and the sheet does not move; a drag on its header still moves the sheet

#### Scenario: A dialog sheet
- **WHEN** the start guide is open on a phone and the user drags its header past 80 px and lets go
- **THEN** it closes exactly as its close button closes it

#### Scenario: A sheet that ignores a tap outside
- **WHEN** a dialog that ignores a tap outside is shown as a bottom sheet and the user drags its header 200 px down
- **THEN** it has no handle, does not move and stays open

#### Scenario: Reduced motion
- **WHEN** reduced motion is requested and the user drags a sheet's handle 120 px down and lets go
- **THEN** the sheet does not move during the drag and closes on release; after a 40 px drag it stays

#### Scenario: Back after a drag
- **WHEN** the user drags a sheet away on an Android phone and then presses Back
- **THEN** Back navigates to the previous page and does not reopen the sheet

#### Scenario: A full-screen dialog
- **WHEN** a dialog fills the phone's screen and the user drags its title bar down
- **THEN** it does not move and stays open

### Requirement: A sheet keeps the on-screen keyboard down until a field is asked for
On a device without a keyboard, an overlay (a sheet, a popover, a dialog) SHALL NOT focus a text field as it opens unless typing is what the overlay is for. A device counts as without a keyboard by the definition of "Keyboard hints only where a key can be pressed": it has no fine pointer and no pointer that hovers, and the page has received no hardware key press. On such a device:

- a picker whose content is a list or a calendar (the When sheet, the label, assignee, project, section, parent task, time zone and icon pickers, the keyboard cheat sheet) SHALL open with its choices visible and its search or date field unfocused;
- a dialog whose first control is a text field that did not ask for focus SHALL open with that field unfocused;
- an overlay for typing (quick add, the command bar, a comment, a rename or a name prompt, a confirmation or sign-in field) SHALL focus its field as it opens;
- focus SHALL still move into the overlay (to a control that is not a text field, or to the overlay itself, which carries its role and name), so assistive technology announces it and Escape and Back close it; from the overlay itself the next Tab stop SHALL be the field that would have been focused;
- a tap on the field SHALL focus it, and switching a segment inside the When sheet SHALL NOT focus the new segment's date field;
- a picker that replaces a menu's items inside an open sheet SHALL leave focus inside the sheet.

With a fine or hovering pointer, or once a hardware key was pressed, every overlay SHALL focus what it focused before this requirement. Focus SHALL return to the trigger on close in every case. This is presentation only: it reads and writes no data, needs no network and behaves the same offline; nothing syncs.

#### Scenario: The When sheet on a phone
- **WHEN** the user taps a task's Do on part on a phone with nothing attached
- **THEN** the When sheet opens with the calendar in view, the date field is not focused, no on-screen keyboard appears, and focus is inside the sheet

#### Scenario: The label picker on a phone
- **WHEN** the user opens a task's Labels on a phone with nothing attached
- **THEN** the labels are listed, the field "Type to find or create a label…" is not focused, and focus is on the sheet

#### Scenario: Asking for the field
- **WHEN** the user taps the label picker's field on that phone
- **THEN** the field is focused and the on-screen keyboard comes up, with the sheet above it

#### Scenario: Tab from the sheet
- **WHEN** the label picker opened with focus on the sheet and the user presses Tab on a keyboard just attached
- **THEN** focus moves to the picker's field, not to the Close button

#### Scenario: A sheet for typing
- **WHEN** the user taps the add button on a phone with nothing attached
- **THEN** quick add opens with its field focused and the on-screen keyboard up

#### Scenario: A rename prompt
- **WHEN** the user chooses Rename in a project's menu on a phone with nothing attached
- **THEN** the prompt opens with the name field focused

#### Scenario: A computer
- **WHEN** the user opens the When popover or the label picker on a computer
- **THEN** the date field or the picker's field is focused, as before

#### Scenario: A tablet with a keyboard and no pointer
- **WHEN** the user of a tablet with a keyboard case presses `j` in a list and then opens the label picker
- **THEN** the picker's field is focused

#### Scenario: A picker inside a menu
- **WHEN** the user opens a project's menu on a phone with nothing attached and chooses the step that picks an icon
- **THEN** the icon grid is shown, its search field is not focused, and focus is inside the sheet

#### Scenario: Closing
- **WHEN** the user closes the When sheet on that phone
- **THEN** focus returns to the part that opened it

### Requirement: Scroll to the top on request from the shell
When the shell sends the scroll-to-top event, the page SHALL scroll its frontmost scroller to the top: an open sheet or panel when there is one, otherwise the page's main scroller, smoothly unless reduced motion is on. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: An open task panel
- **WHEN** the scroll-to-top event arrives while a task's panel is open over the list
- **THEN** the panel scrolls to its top and the list keeps its place

### Requirement: Page changes move with a direction
When a person opens a task's page, Settings, or a section or page of Settings, the new page SHALL slide in from the end edge; going back from one SHALL slide it out the same way. A change between two list views (the Inbox, Today, Upcoming, a project, a label, a place, a saved view, the Notes pages, Rules) SHALL change the page at once, without a transition, so the new list is never shown later for an animation. The sidebar, bottom bar and header chrome SHALL stay in place. From 1024 px wide, a change between the Settings home, a Settings section and a Settings sub-page SHALL apply at once, without sliding, because the Settings navigation pane stays on screen beside them; opening Settings from elsewhere and leaving it SHALL still slide, and below 1024 px, where each Settings level is its own page, every level SHALL slide as a pushed page. With reduced motion, the no-motion display setting, a focused text field, a hidden tab or a change made from the keyboard, the page SHALL change at once, so keys typed straight after a shortcut reach the new page. Navigation SHALL never wait for an animation to finish before it accepts the next input. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: Into a task and back
- **WHEN** a person on a phone opens a task page from the Inbox and then goes back
- **THEN** the task page slides in from the end edge and slides out the same way, and the bottom bar does not move

#### Scenario: Between list views
- **WHEN** a person taps a saved view, then a project, then goes back through the history to the saved view
- **THEN** each list replaces the last at once, with no transition

#### Scenario: Reduced motion
- **WHEN** the system asks for reduced motion
- **THEN** pages change at once

#### Scenario: Keys straight after a shortcut
- **WHEN** a person closes a task page with Escape and at once presses j and c
- **THEN** the list is back before the keys arrive, and they move to and complete a task in it

#### Scenario: Between Settings sections on a wide screen
- **WHEN** a person on a 1280 px wide screen with motion on is on `/settings/account` and chooses Appearance in the Settings pane, then a sub-page, then "Settings" in the breadcrumb
- **THEN** each page changes at once, and neither the pane nor the page slides sideways

#### Scenario: Between Settings levels on a phone
- **WHEN** a person on a 390 px wide screen with motion on opens Notifications from the Settings list
- **THEN** the Notifications page slides in from the end edge

### Requirement: The back swipe follows the finger
In the Android app on a phone the edge is the drawer's (`native-shells` "The drawer follows the finger in the Android app"), and this swipe SHALL NOT run. On any other touch device, a swipe from the start edge on a page with Back SHALL move the page with the finger and SHALL go back when released past a third of the width or with a flick, continuing from where the finger left it; otherwise the page SHALL return to its place. On a page without Back the swipe SHALL pull the menu open with the finger. With reduced motion the swipe SHALL act on release without following. From its first clearly sideways move to the right, the swipe SHALL hold the touch, so the browser neither scrolls nor pans the page under it nor cancels the touch, whatever is under the finger; a drift of a point or two and a move that goes up or down more than sideways before the swipe takes the touch SHALL be left to the scroll, and a move a lifted drag already holds SHALL be left to the drag. The swipe SHALL keep following when the page re-renders the element the touch started on. Once taken, a diagonal SHALL move the page sideways only, with the page's scroll position unchanged. A second finger, even one that only taps, or a touch the system cancels SHALL return the page to its place and do nothing. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: A short slow swipe
- **WHEN** a person drags a task page a fifth of the way across and lets go slowly
- **THEN** the page returns and the route stays

#### Scenario: A flick on a tablet
- **WHEN** a person flicks a task page from the edge on a 1024 px wide tablet
- **THEN** it goes back even though the finger moved less than a third of the width

#### Scenario: Back from a task page on an iPhone
- **WHEN** a person on an iPhone opens a task from Today and swipes right from the left edge of its page, over the notes, past a third of the width
- **THEN** the page follows the finger all the way and Today is shown again, as when they tap the back arrow

#### Scenario: A diagonal swipe
- **WHEN** a person swipes from the left edge of a task page sideways first and then down and to the right, and lets go past a third of the width
- **THEN** the page moves sideways only, does not scroll, and goes back

#### Scenario: A steep move from the edge
- **WHEN** a person's finger lands in the edge strip of a task page, drifts a point to the right, then moves up or down
- **THEN** the page scrolls and stays, and nothing follows the finger

#### Scenario: The system takes the touch
- **WHEN** a swipe back is under way and the system cancels the touch
- **THEN** the page returns to its place and the route stays

### Requirement: The focused field stays above the keyboard
When the on-screen keyboard opens or changes height, the focused field SHALL be scrolled inside its own scroller so that its bottom edge is at least 12 px above the keyboard, without scrolling the document behind a sheet or panel. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: The last field of a sheet
- **WHEN** a person taps the note field at the bottom of the task sheet on a phone
- **THEN** the sheet scrolls so the field sits above the keyboard and the page behind does not move

### Requirement: A part that failed to load offline recovers
When a lazily loaded part of the app fails to load because the device is offline, the part SHALL show the "could not be shown" message and SHALL render itself again, without a reload, once the device is back online. Other failures SHALL keep the message and the Reload button. It changes no data, so offline behaviour of local data and convergence are unaffected.

#### Scenario: Connection lost while a screen loads
- **WHEN** a person on a new device opens a project and the connection drops before its panels have loaded
- **THEN** the panels show the message, and once the connection is back they render without a reload

#### Scenario: Another error
- **WHEN** a part fails to render for another reason
- **THEN** it keeps the message and the Reload button

### Requirement: The web app is sent compressed
The server SHALL send a built script, style sheet, SVG or Markdown file of the web app compressed with gzip, with `Content-Encoding: gzip`, when the request accepts gzip and asks for the whole file, and SHALL send the file as it is to a client that does not accept gzip and for a Range request. Every answer for a file that has a compressed form SHALL carry `Vary: Accept-Encoding`. The decoded bytes SHALL be exactly the file the signed list names. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: A first install
- **WHEN** a browser that accepts gzip installs the app from a self-hosted server
- **THEN** the scripts and styles arrive gzip-encoded and decode to the files of the signed list

#### Scenario: A client without gzip
- **WHEN** a client asks for a script without accepting gzip, or asks for a byte range of it
- **THEN** it receives the file as it is, with no `Content-Encoding`

### Requirement: Panes follow the available width on tablets
The app SHALL choose its panes from the width it is given, not from the device type or orientation: below 600 px the phone layout; from 600 px the task panel as an overlay over the list, with the phone's navigation below 768 px and the sidebar from 768 px; from 900 px the list and the task panel side by side, the sidebar folding to its rail while the list would keep less than 25rem. Resizing the window, entering split view or turning the device SHALL keep the open task and the list's scroll position. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: An iPad in landscape
- **WHEN** a person opens a task on an iPad in landscape (1180 px wide)
- **THEN** the sidebar, the list and the task panel are side by side

#### Scenario: Split view
- **WHEN** the same iPad puts the app in a split view half 678 px wide
- **THEN** the task stays open as an overlay panel and the list keeps its place

### Requirement: Task facts: what is set, and Add
The task page SHALL show the properties the task has in a facts column of labelled rows, in up to four groups set apart by space and without headings, each row naming its property, in this order on every width: schedule (Do, Time sector, Start, Deadline, Reminder, Repeat), details (Priority, Estimate, Energy, Assignee, Blocked by, Blocks, Location), labels, and project (project, section, parent task, origin). A row SHALL read in the list row's words, and a value too long for its row SHALL end with an ellipsis. The project row SHALL show the task's project, or Inbox for a task in the Inbox; a task outside the Inbox without a project has none (`inbox-means-unplaced`), so Project is then offered in Add. The parent task SHALL be its row and the breadcrumb, not also a line under the title. A property without a value SHALL NOT be a row: the column SHALL end with one Add menu offering, grouped the same way, every property the task has no value for and that applies, then the attach choices (files, a link) while the task may be changed (Energy only with Energy levels on, Location only with Locations on, Time sector only with time sectors on, Assignee only when the account can assign, Section only when the project has sections; never Blocks or the origin, which follow from other tasks and the task's source). Picking a property in Add SHALL show its row, in a quiet tone with the action that sets it ("Set a deadline"), with its editor open; when that editor closes without a value the row SHALL leave again and focus SHALL return to Add. Activating a row SHALL open the same editor the facet part opens (see "Facet editors are popovers"), anchored to the row, and write the same operation. The list keys that open an editor (`d`, `Shift+N`, `b`, `e`) SHALL open the task page with that row shown and its editor open. With a stored task fields layout (see `appearance-preferences` "Task fields preference"), the facts SHALL read as one group in the person's order instead of four, every Always field that applies SHALL be a row while the person may change the task, in its quiet tone with its action while unset, and a Hidden field SHALL NOT be offered in Add while a value it has still shows; the list keys still reveal a Hidden field. Add SHALL end with **Customise fields…**, which opens Settings → Appearance → Layout at Fields. For a viewer every row SHALL be text, and there SHALL be no Add menu. Below 768 px the phone task page SHALL show the facts (see `phone-ui` "What a task could have, in one Add row").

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

#### Scenario: Fields always shown
- **WHEN** the person's layout has Start, Do, Deadline and Labels Always, in that order, every other field If set, and they open a task due today with a project on a 1280 px screen
- **THEN** the column reads Start (Set a start), Do (Today), Deadline (Set a deadline), Labels (Add labels), then the project, in one group, and Add does not offer Start, Deadline or Labels

#### Scenario: Customise from Add
- **WHEN** the person opens Add on a task page and chooses Customise fields…
- **THEN** Settings → Appearance → Layout opens with the Fields card in view

### Requirement: Stepping through a subtask's siblings
A subtask's task page that is not part of the list it was opened from SHALL show its place among its parent's subtasks ("1 / 3") and step to the previous and next of them with the up and down arrows and with k and j, in the order the parent lists them, each step replacing the page so Back returns to the parent. The arrow at either end SHALL be disabled. A subtask the list holds SHALL keep stepping through the list, and a subtask without siblings SHALL show no arrows.

#### Scenario: Through the siblings
- **WHEN** the user opens "Gather numbers" from the page of "Draft the budget", which has two subtasks, and presses j
- **THEN** the page shows "Check last year" at 2 / 2, and Back returns to "Draft the budget"

### Requirement: Duplicate in a task row's menu
The More actions menu of one task's row SHALL offer **Duplicate**, showing the Shift+D shortcut, to whoever may edit the task, after Edit and Open details. It SHALL run the same duplication as the task page's Duplicate and Shift+D: a copy with the task's open subtasks, written offline first as one undoable change. A menu for several selected tasks, and a viewer's menu, SHALL NOT offer it.

#### Scenario: From the row
- **WHEN** the user chooses Duplicate in the More actions menu of "Call the plumber"
- **THEN** a second "Call the plumber" appears in the list, with copies of its open subtasks

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens a task row's More actions menu
- **THEN** Duplicate is not offered

### Requirement: Task details in a dialog
For a user who chose the dialog (`appearance-preferences` "Task opening preference"), a task opened on a screen at least 1024 px wide, anywhere a task would otherwise open as its page, SHALL show in a centred dialog over the page instead, with the page dimmed and still in view behind it. A page that docks tasks beside its list itself (the Inbox's split, Process the Inbox) SHALL keep docking them. The dialog SHALL show the docked task as "Task panel layout" describes it: the checkbox, the title, the menu with Expand, Close, the facts, the custom fields, the subtasks, the attachments, the notes and the activity, with its body scrolling inside the dialog. Opening a subtask or the parent from it SHALL show that task in the same dialog. Escape (when no picker or menu inside it is open), a click outside the dialog and its Close SHALL close it, and focus SHALL return to the row or control that opened it. While it is open the page behind it SHALL NOT take focus or input. The task's address (`?task=`) SHALL be kept while it is open, as for a docked task. Below 1024 px the task SHALL open as before. The dialog's code SHALL load only when a task first opens in it.

#### Scenario: Open a task from a board
- **WHEN** a user who chose the dialog clicks a card on a project's board on a 1440 px wide screen
- **THEN** the task opens in a centred dialog with the board dimmed behind it, and the address stays on the board

#### Scenario: Close it
- **WHEN** the dialog is open and the user presses Escape or clicks outside it
- **THEN** it closes and focus is back on the task's row

#### Scenario: A picker inside it
- **WHEN** the When editor is open inside the dialog and the user presses Escape
- **THEN** the editor closes and the dialog stays open

#### Scenario: Narrow window
- **WHEN** a user who chose the dialog opens a task in a 900 px wide window or on a phone
- **THEN** the task opens as it would with "As a page"

### Requirement: Change when a task was completed
A completed task's facts SHALL show when it was completed, in the viewer's clock and date format: in the task panel as the last part of the When line ("completed Tue 12 Oct, 14:05"), on the task page and the phone's task page as a **Completed** fact. Activating it SHALL open its editor with a **Day** and a **Time** field holding the completion. Leaving a field or pressing Enter with another day or minute SHALL write the task's `completed_at` as one operation, locally first and offline included, and as one step of undo history; `completed_by` SHALL stay as it was. A day and time after the present SHALL be refused with "Choose a moment that has passed." and write nothing; Escape SHALL discard the draft. The change SHALL converge like any task field (last writer wins) and SHALL NOT move a recurring series. An open task SHALL show no completion fact, and a viewer of a shared project SHALL read it as text.

#### Scenario: Move a completion back a day
- **WHEN** the user opens a task completed on 12 October at 14:05, activates "completed Tue 12 Oct, 14:05", sets the Day to 10 October and presses Enter
- **THEN** the editor closes, the task's completion is 10 October at 14:05 on every device after sync, the person who completed it is unchanged, and Undo puts it back to 12 October

#### Scenario: A time still to come
- **WHEN** the user sets the Day of a completion to a date after today and presses Enter
- **THEN** "Choose a moment that has passed." is shown and nothing is written

#### Scenario: Open task
- **WHEN** the user opens a task that is not completed
- **THEN** its facts show no completion

### Requirement: A link that completes a task
Opening a task's address with `complete` (`/task/<id>?complete`, with any value or none) in the signed-in app SHALL show the task's page and, once the first sync has ended, ask **Complete task** with the task's title, offering Cancel and Complete. Complete SHALL complete the task as ticking its row does (a repeating task its current occurrence, with Undo); Cancel SHALL write nothing. `complete` SHALL be removed from the address as the app opens, so a reload asks nothing. A task the device does not have SHALL get "This task no longer exists." and Close alone; a task in a project the user only views SHALL get the read-only reason and Close alone; a task already done SHALL ask nothing. The link SHALL never complete a task without the answer, and a background run of a native shell SHALL neither ask nor complete from it. The completion SHALL be written locally first, work offline and sync and converge like any completion.

#### Scenario: A tag on the washing machine
- **WHEN** the user opens `/task/<id>?complete` for the open task "Empty the washing machine" and chooses Complete
- **THEN** the task is completed with an Undo, and the address is `/task/<id>`

#### Scenario: Cancel
- **WHEN** the user opens the same link and chooses Cancel
- **THEN** the task is still open and nothing is written

#### Scenario: A repeating chore
- **WHEN** the task repeats every week and the user completes it from the link
- **THEN** its current occurrence is completed and it moves to its next date

#### Scenario: Not signed in
- **WHEN** the link is opened in a browser without a session
- **THEN** the sign-in screen shows and nothing is asked or written

### Requirement: Deadline and Blocked by in a task row's menu
The actions menu of one task's row (right-click, the row's More actions and the touch hold) SHALL offer **Deadline…** and **Blocked by…**, showing the `d` and `b` shortcuts, to whoever may edit the task, wherever the menu offers Open details. Each SHALL open the task as Open details does and open that field's picker there, the same picker the task panel shows and that `d` and `b` open; the picker SHALL write as it does from the task panel, offline first, with its usual Undo and convergence. A menu for several selected tasks, and a viewer's menu, SHALL NOT offer them.

#### Scenario: A deadline from the Inbox
- **WHEN** the user right-clicks "Call the plumber" in the Inbox and chooses Deadline…
- **THEN** the task opens beside the list with its Deadline picker open, and a date chosen there is the task's deadline

#### Scenario: A blocker from the row's menu
- **WHEN** the user opens the More actions menu of "Paint the hall" and chooses Blocked by…
- **THEN** the task opens with its Blocked by picker open, listing the open tasks it can wait for

#### Scenario: Several tasks or a viewer
- **WHEN** three rows are ticked and the user right-clicks one of them, or a viewer of a shared project opens a row's menu
- **THEN** neither Deadline… nor Blocked by… is offered

### Requirement: The side panel follows the cursor after its paint

While the side panel shows the cursor's task, a cursor move SHALL be painted before the panel shows the new task, and a cursor that has moved on before then SHALL NOT show the tasks it passed in the panel. While the key that moves the cursor is held down (it repeats), the panel SHALL NOT follow; once the key is let go, it SHALL show the task the cursor stopped on.

#### Scenario: Holding j

- **WHEN** someone holds j in a list beside the side panel and lets go on the tenth task
- **THEN** each move is painted at once, the panel does not change while the key is held, and it shows the tenth task once j is let go

#### Scenario: One press

- **WHEN** someone presses j once beside the side panel
- **THEN** the moved cursor is painted first and the panel shows its task right after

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

### Requirement: Scheduling from the Inbox keeps the task in sight
When the user schedules an Inbox task (OpenSpec `project-organization`, "Inbox is the default container") while the Inbox is on screen, from its detail pane, a row's keys or a bulk action, the client SHALL keep the task's row in the Inbox list, dimmed and marked with where it went, until the user leaves the Inbox, reloads, or the task changes from another device. The detail pane SHALL keep showing it, so the user can still give it a project, labels or a deadline. A held row SHALL not be an Inbox task: the Inbox counts, the header's "to sort" meta, Process the Inbox and its queue SHALL ignore it, and the Inbox zero state SHALL appear only once neither an Inbox task nor a held row is listed. Undo of the scheduling SHALL end the hold and make the row an ordinary Inbox row again. The toast for that scheduling SHALL name where the task went ("Moved to Friday", "Moved to Today", "Moved to Someday", for several tasks "3 tasks moved to Friday") with a control that opens that view and with Undo. The hold is interface state of the device and SHALL never be synced or written; the scheduling itself SHALL be the same operation as anywhere else, applied locally first, working offline and converging per field by last-writer-wins.

#### Scenario: Scheduled from the detail pane
- **WHEN** the Inbox shows "Renew passport" and the user sets its do-on date to Friday in the detail pane
- **THEN** the row stays in place, dimmed with the chip "Friday", the pane still shows the task, the header reads one fewer to sort, and a toast reads "Moved to Friday" with Open and Undo

#### Scenario: Process it further before leaving
- **WHEN** the user then picks the project Home for that held task
- **THEN** the task is in Home due Friday, its row leaves the Inbox, and a toast reads "Moved to Home"

#### Scenario: Leaving ends the hold
- **WHEN** the user opens Today and comes back to the Inbox
- **THEN** "Renew passport" is not listed in the Inbox; Upcoming lists it on Friday

#### Scenario: Undo
- **WHEN** the user activates Undo on "Moved to Friday"
- **THEN** the task has no do-on date, its row is an ordinary Inbox row again and the header counts it

#### Scenario: Last task scheduled
- **WHEN** the Inbox holds one task and the user schedules it for today
- **THEN** the row stays held, the sidebar count reads zero, and the Inbox zero state appears when the user leaves the Inbox and comes back

#### Scenario: Changed on another device
- **WHEN** a row is held and another device changes that task, and the change syncs
- **THEN** the hold ends and the Inbox lists the task only if its synced fields make it an Inbox task

#### Scenario: Offline
- **WHEN** the device is offline and the user schedules two Inbox tasks
- **THEN** both rows are held and the toasts name their destinations at once, and both changes upload on the next successful sync

### Requirement: Note origin opens from the task
The origin part of a task whose origin is a `note`, in the task panel and on the phone's task page, SHALL open that note in the app, as the task row's note icon does: the note when it is on the device and not in the Trash, otherwise the message "This note is no longer here." It SHALL open no editor, needs no connection and changes nothing that syncs.

#### Scenario: Note origin opens the note
- **WHEN** the user activates the origin part of a task made from the note "Kitchen plan"
- **THEN** the note "Kitchen plan" opens in the app and no editor opens

#### Scenario: Note gone
- **WHEN** the user activates the origin part of a task whose note is in the Trash
- **THEN** the app says "This note is no longer here." and stays where it was

### Requirement: Suggestions under the add row

While a person types in a list's quick add on a computer, it SHALL offer at most three suggestions at the end of the line under the field, after a short pause in typing, each one a pill that a click or Tab applies and that is never applied on its own: a project and a label, when the line names none and the open tasks of this device whose titles share words with it point at one (a label only when two words or two tasks point at it); a day, when the line names none and most of the similar open tasks with a date fall on the same weekday (today's word when it is today); and, when the line has the words for it in the language of the app, "with {person}" to link the person and "waiting for {person}" to wait on them, both as chips that write nothing until the task is added. The words for "with" and "waiting for" SHALL be known in every language the quick add parser reads, and the app's language picks them; in another language the row offers neither. Waiting on someone outside People SHALL need a capitalised name. A suggestion SHALL leave the text as typed. Suggestions SHALL be announced politely and SHALL be computed on the device: no request leaves it. While the row has focus or text, the line under it SHALL keep its room, so the list under it does not move as chips and suggestions come and go; new chips SHALL NOT move the suggestions sideways, and the suggestions SHALL fade in only when they first appear, without motion when reduced motion is on.

#### Scenario: A project from similar tasks

- **WHEN** the person types "Book the workshop" and two open tasks of Work share those words
- **THEN** a "Work" pill shows at the end of the line under the field, and Tab sets the project

#### Scenario: Waiting for someone in Italian

- **WHEN** the app is in Italian and the person types "Preventivo, aspetto Marco"
- **THEN** a pill offers "In attesa di Marco Bianchi", and once taken the task is added waiting on Marco

#### Scenario: Nothing to suggest

- **WHEN** the line shares no words with any open task and names no day word or person
- **THEN** no pill shows

#### Scenario: The list stays still while typing

- **WHEN** the person types "Call the plumber tomorrow #Work" in Today's add row
- **THEN** the date and project chips appear under the field and the first row of the list does not move

### Requirement: The add row in use
A list's add row on a computer SHALL show the date and reminder buttons and one `⋯` button; the other tools (project, label, priority and the rest) SHALL be in a small card under `⋯`, each with its name. A tool whose field the line sets SHALL be drawn in the accent, and `⋯` SHALL be too when a tool in its card is set. The card SHALL close on Escape, on a press outside it and when a tool is chosen; Escape with the card closed SHALL behave as before. No button in sight SHALL move or appear while typing, except that the `+` SHALL become a Send button in the same place and size while the field has text; Enter SHALL still add. The words of a chip SHALL open that chip's field to change it, as its tool does. Until this device has added three tasks with at least one chip from a line row, the room under a focused, empty row SHALL show a quiet example of what the row understands; the count is device state and writes no op. When an added task lands in sight, its row SHALL be tinted for a moment (a still tint with reduced motion) and a toast "Task added" SHALL offer Undo, which deletes the task through an op; a task out of sight keeps the "Added to …" note. Everything here SHALL work offline, and an Undo converges like any delete.

#### Scenario: Send in place of +
- **WHEN** the person types "Call the plumber" in Today's row
- **THEN** the `+` becomes a filled Send button in the same place, no other button moves, and Enter or a click adds the task

#### Scenario: A tool in the card
- **WHEN** the person types "#Home" and opens `⋯`
- **THEN** `⋯` is in the accent, the card lists Project in the accent with its name, and Escape closes the card while the row keeps focus

#### Scenario: Editing a chip
- **WHEN** the person clicks the words of the "Tomorrow 10:00" chip
- **THEN** the date picker opens for that date, as the date button does

#### Scenario: Undo
- **WHEN** the person adds "Water the plants" in Today and it lands in sight
- **THEN** its row is tinted for a moment and "Task added · Undo" shows; Undo removes it

#### Scenario: The example goes away
- **WHEN** the person has added three tasks with chips on this device
- **THEN** the focused, empty row no longer shows the example

### Requirement: Quick add panel
On a computer, a page without a list of its own (the calendar, habits, people, notes and the others except Settings) SHALL offer the quick add in a small panel near the top of the page, opened by `q` (`keyboard-shortcuts`) and the sidebar's Add task. The panel SHALL hold the same row as a list's, with the same look, tools, chips and suggestions, and SHALL take the page's context: the calendar's day (or today) as the due date when the line names none, and the person of a person's page. It SHALL close on Escape, on a press outside it and on leaving the page, and SHALL stay open after an add with an empty field. Adding SHALL go through the same local-first path as the list's row, offline included, with the same "Added to …" note.

#### Scenario: On a person's page
- **WHEN** the person opens Mara's page, presses `q`, types "Send the photos" and presses Enter
- **THEN** a task "Send the photos" linked to Mara is added to the Inbox, and the panel stays open with an empty field

#### Scenario: Closing
- **WHEN** the panel is open and the person presses Escape with the row empty
- **THEN** the panel closes and focus returns to the page

#### Scenario: Offline
- **WHEN** the device is offline and a task is added from the panel
- **THEN** it is saved on the device and syncs when the connection returns
