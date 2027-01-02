# keyboard-shortcuts Specification

## Purpose
Defines how keyboard shortcuts are registered, scoped, resolved and shown to the user: one registry that drives the cheat sheet, the keyboard guide, tooltips and the palette, so shortcuts never conflict and are discovered where the action is.

## Requirements

### Requirement: One shortcut registry with scopes
Every keyboard shortcut SHALL be declared once in a registry entry with its keys, its action, a description, a section and a scope: `global`, `view` (one named view), `list` (a task list has focus or a row is selected), `panel` (the task panel), `board`, `calendar`, `editor` (notes or comment composer) or `vim`. Every entry whose keys include a sequence SHALL also have a short label of at most 24 characters, used where space is short (the sequence spotlight, the cheat sheet). One dispatcher SHALL resolve a key press to the innermost active scope. No shortcut SHALL be handled outside the dispatcher.

#### Scenario: Innermost scope wins
- **WHEN** the task panel has focus and the user presses `1`
- **THEN** the panel's priority action runs, not the list's, and only once

#### Scenario: Scope not active
- **WHEN** no task list is on screen and the user presses `c`
- **THEN** nothing happens and no error is logged

#### Scenario: Sequence without a short label
- **WHEN** a change adds `g Shift+T` without a label, or with a label longer than 24 characters
- **THEN** the registry test fails naming the entry

### Requirement: Conflicts fail the build
A unit test SHALL fail when two registry entries bind the same keys in the same scope, or in a scope and an ancestor scope without an explicit override, and SHALL name both entries. The same test SHALL fail when the keyboard guide or the cheat sheet would show a shortcut that is not in the registry.

#### Scenario: Duplicate binding
- **WHEN** a change registers `Shift+S` for "Skip occurrence" in the `list` scope while "Share project" holds `Shift+S` in the `view` scope of a project
- **THEN** the test fails naming both entries

### Requirement: Resolved conflicts
The registry SHALL resolve the conflicts of the previous flat list: `Shift+S` is Share project only (project view); Skip occurrence is `Shift+K` in the list and panel scopes; `s` is Schedule in a list, Save in the Filter view and `g s` for Settings; `.` opens the menu of the focused row, or the Actions menu when tasks are ticked; `a` adds a subtask in a list and a card in a board column.

#### Scenario: Skip an occurrence
- **WHEN** a recurring task is selected and the user presses `Shift+K`
- **THEN** the occurrence is skipped, and `Shift+S` in a project still opens Share

### Requirement: Cheat sheet
`?` SHALL open a cheat sheet dialog that lists, first, the shortcuts of the scopes active right now, then "Everywhere" and "Go to", then the remaining sections, each as a titled group. Each shortcut SHALL be one row with its short label (or its description clamped to one line, with the full description in the row's accessible name and tooltip) and, aligned to the end of the row, its keys as separate keycaps: the chords of a sequence joined by "then", alternatives joined by "or", and a condition shown as muted text under the label, never inside a keycap. A keycap SHALL never wrap, and keys and text SHALL never overlap at any width from 360 px. Groups SHALL flow in one column below 768 px, two from 768 px and three from 1280 px. The sheet SHALL have a search field that stays visible while the list scrolls and filters by key, label or description, SHALL be at most 80 % of the viewport height with its own scroller, and SHALL render from the registry. After the shortcuts it SHALL list the quick add syntax, including a line for the `#` and `@` suggestions.

#### Scenario: Context first
- **WHEN** the user presses `?` while a board is shown
- **THEN** the first group is "Board", followed by "Tasks in a list", "Everywhere" and "Go to"

#### Scenario: Search the sheet
- **WHEN** the sheet is open and the user types "dead"
- **THEN** only the deadline shortcuts remain, across every group

#### Scenario: Fits the screen
- **WHEN** the sheet opens on a 1280×800 screen
- **THEN** its header, search field and close button are visible, its groups are in three columns, and its content scrolls inside the dialog

#### Scenario: Sequences and alternatives read as keys
- **WHEN** the sheet shows "Go to Today" and "Move the selection down"
- **THEN** the first row's keys read as the keycaps `g` then `t`, and the second's as `j` or `↓`, each keycap on one line

#### Scenario: Nothing overlaps on a phone
- **WHEN** the sheet is open at 360 px wide
- **THEN** every row's keycaps sit on its own lines without touching the label or the next row, and the layout check finds no overlapping boxes in the sheet

#### Scenario: Conditions outside the keys
- **WHEN** the sheet lists the shortcut that applies or discards proposed changes
- **THEN** its keycaps read `Enter` or `Esc`, and "proposed changes" is muted text under the label, not inside a keycap

#### Scenario: Suggestions are discoverable
- **WHEN** the user opens the cheat sheet and searches for `@`
- **THEN** a quick add row says that `#` or `@` followed by a few letters suggests projects or labels, that Enter or Tab picks, and that `#Home/Docs` picks a sub-project

### Requirement: Shortcut hints live in tooltips and menus
Shortcut hints SHALL be shown in the tooltip of the control that runs the action, beside the item in menus and the palette, and in the cheat sheet. No key badge SHALL be printed in the chrome (headers, inputs, subtitles, prompts) unless the "Show shortcut hints" preference is on. The guide text that names a key SHALL name the action first.

#### Scenario: Hover the Share action
- **WHEN** the user hovers or focuses the Share action of a project
- **THEN** its tooltip reads "Share project · Shift+S", and no key badge is printed next to the action

#### Scenario: Hints preference
- **WHEN** the user turns on "Show shortcut hints" in Settings → General → Keyboard
- **THEN** quick add shows its `q` badge again and section headers show their keys, on this device only

### Requirement: Registry drives the guide and the palette
The keyboard guide in the documentation and the shortcut column of the command palette SHALL be generated from the registry, grouped by section, so the three never disagree. The guide SHALL render keys with the same keycap rules as the cheat sheet (one keycap per chord, "then" and "or" between them, no wrapping inside a keycap), and the palette SHALL render a command's keys as keycaps at the right of its row with the same "then" between the steps of a sequence. The keys that work only inside the palette's Add mode (Shift+Enter to add and open, `↓` and `↑` to move over the field rows, Tab to edit the highlighted row) SHALL be registry entries local to the palette, listed in the cheat sheet and the guide.

#### Scenario: New shortcut
- **WHEN** a change adds a registry entry for "Toggle density" with `Shift+D`
- **THEN** the cheat sheet, the regenerated keyboard guide and the palette's "Toggle density" command all show `Shift+D` without further edits

#### Scenario: Guide keycaps
- **WHEN** the user opens Help → Keyboard shortcuts on a phone
- **THEN** `g then t` reads as two keycaps and no keycap is split across lines

#### Scenario: Palette keycaps
- **WHEN** the user types "today" in the command palette
- **THEN** "Go to Today" shows the keycaps `G` then `T` at the right of its row

#### Scenario: Add mode keys are listed
- **WHEN** the user opens the cheat sheet and searches for "add and open"
- **THEN** a row lists `Shift+Enter` for adding the task from the command bar's Add mode and opening it

### Requirement: Sequence spotlight
When the user presses the first key of a registered sequence outside a text field and no second key follows within 250 ms, the client SHALL open a small dialog in the centre of the screen. The dialog SHALL show the pressed key as a keycap followed by "+", the instruction "Press a key", and the sequences that can complete in the scopes active right now, each as its second key and its short label, grouped. For a sequence of three keys the dialog SHALL list its next key with the name of that step ("g Group by"), and after that key it SHALL show both pressed keys and the choices that can complete it. While the dialog is open, the pending sequence SHALL NOT expire. Pressing a listed key, or clicking a listed entry, SHALL run that shortcut, or continue the sequence for a step, and close the dialog once a shortcut runs. Esc, the dialog's close button, a click outside it, or a key that completes no sequence SHALL close it without running anything and return focus to where it was. A second key pressed within 250 ms SHALL run its shortcut without the dialog ever showing.

#### Scenario: Hesitating after g
- **WHEN** the user presses `g` on the Today view and waits half a second
- **THEN** a dialog in the centre of the screen shows "g +", "Press a key" and, among others, "t Today", "i Inbox" and "u Upcoming"

#### Scenario: Completing from the spotlight
- **WHEN** the spotlight for `g` is open and the user presses `u`, even three seconds after `g`
- **THEN** Upcoming opens and the spotlight closes

#### Scenario: Cancelling with Esc
- **WHEN** the spotlight is open over a list with the task panel open and the user presses Esc
- **THEN** the spotlight closes, the task panel stays open, nothing else runs, and focus returns to where it was before `g`

#### Scenario: Cancelling with the mouse
- **WHEN** the spotlight is open and the user clicks its close button or anywhere outside it
- **THEN** it closes and no shortcut runs

#### Scenario: Fluent typing never shows it
- **WHEN** the user types `g` and `t` 150 ms apart
- **THEN** Today opens and no spotlight is shown at any moment

#### Scenario: A key that completes nothing
- **WHEN** the spotlight for `g` is open and the user presses `z`, which completes no sequence
- **THEN** the spotlight closes and nothing else happens

#### Scenario: Only what is available
- **WHEN** the assistant is turned off on the server and the user hesitates after `g`
- **THEN** the spotlight does not list `k` (Ask)

#### Scenario: Vim's gg
- **WHEN** Vim keybindings are on and the user hesitates after `g` in a list
- **THEN** the spotlight lists "g First task" with the go-to entries, and pressing `g` selects the first task

#### Scenario: Not while typing
- **WHEN** focus is in the quick add field and the user types `g`
- **THEN** the letter is typed and no spotlight opens

#### Scenario: Three keys
- **WHEN** the user presses `r` in a project's list and waits
- **THEN** the spotlight lists "g Group by", "o Order by" and "r Reverse order"; after `g` it shows "r g +" and lists Section, None, Due date, Priority and Label, and not Project

### Requirement: Key sequences in tooltips
A tooltip that shows a shortcut SHALL show a key sequence as its steps joined by a translated "then" ("G then T"), each step as its own key badge in upper case, and a chord or single key as one badge. Every sidebar destination that has a `g` sequence SHALL name it in its tooltip ("Go to Today · G then T") with a fine pointer, read from the shortcut registry, so the tooltip and the registry can never disagree; the sequence is not printed in the row itself unless the user turned on shortcut hints.

#### Scenario: Hovering Upcoming
- **WHEN** the user rests the pointer on Upcoming in the sidebar on a desktop
- **THEN** a tooltip reads "Go to Upcoming · G then U", with G and U as key badges

#### Scenario: Registry change
- **WHEN** a contributor changes the shortcut of Go to Upcoming in the registry to `g w`
- **THEN** the tooltip reads "Go to Upcoming · G then W" without any other change

#### Scenario: A chord stays one key
- **WHEN** a tooltip shows the shortcut Ctrl+K
- **THEN** it shows one badge reading "Ctrl+K", without "then"

### Requirement: Group and order keys
In a project's list (List layout), on a label's page, in a saved view, and on Today, Upcoming and the Inbox, the client SHALL offer key sequences that change the list's Display options: `r g` followed by `s` (Section), `j` (Project), `n` (None), `d` (Due date), `e` (Deadline), `p` (Priority), `l` (Label) or `t` (Time of day) SHALL set Group by; `r o` followed by `m` (Manual order), `p` (Priority), `d` (Due date), `c` (Created), `l` (Deadline) or `t` (Title) SHALL set Order by; `r r` SHALL switch the direction between ascending and descending. A sequence SHALL work only where the page's panel offers that choice and SHALL do nothing elsewhere, including the New view page and a project's board, timeline and calendar layouts: `r g` does nothing on Upcoming, `r g t` works only on Today, and `r o m` does nothing on Today and Upcoming. The keys SHALL write the same setting as the panel, through the same operations, so the change works offline, reaches the user's other devices with sync and converges by last-writer-wins per field. After each sequence the client SHALL show a notice with the setting now in effect, in the panel's words, in a live region read by screen readers. The keys SHALL NOT fire while a text field has focus, SHALL NOT fire while single-key shortcuts are turned off, and SHALL keep working with Vim keybindings on. The `?` sheet and the keyboard guide SHALL list them under "Group and order", generated from the registry.

#### Scenario: Group a project by priority
- **WHEN** the user presses `r`, `g`, `p` in the list of the project "Home"
- **THEN** the list is grouped by priority, the notice reads "Group by: Priority", and the project's stored grouping is Priority, as if chosen in the panel

#### Scenario: Order, then reverse
- **WHEN** the user presses `r o p` and then `r r` in a saved view, before the list has redrawn
- **THEN** the view is ordered by priority, descending, with priority 1 first, and the notice reads "Order by: Priority · Descending (p1 first)"

#### Scenario: A choice the page does not offer
- **WHEN** the user presses `r g s` on a label's page
- **THEN** nothing changes and nothing is announced, and `r g j` groups the page by project

#### Scenario: Offline
- **WHEN** the device is offline and the user presses `r g d` in a project
- **THEN** the list is grouped by due date at once, the change is queued, and the user's other devices show the same grouping after they sync

#### Scenario: While typing
- **WHEN** focus is in the quick add field and the user types `rgp`
- **THEN** the letters are typed and the grouping is unchanged

#### Scenario: With Vim keybindings
- **WHEN** Vim keybindings are on and the user presses `r o d` in a project
- **THEN** the list is ordered by due date, and no quick add opens and nothing is deleted

#### Scenario: Elsewhere
- **WHEN** the user presses `r g p` on the New view page or on a project's board
- **THEN** nothing happens

#### Scenario: Today
- **WHEN** the user presses `r g p` on Today and then `r g t`
- **THEN** Today is grouped by priority with the notice "Group by: Priority", then back by time of day with the notice "Group by: Time of day"

#### Scenario: Upcoming has no grouping
- **WHEN** the user presses `r g p` on Upcoming
- **THEN** nothing happens, and `r o p` orders each day by priority

#### Scenario: Group by deadline
- **WHEN** the user presses `r g e` on Today, in a project, on a label's page, in a saved view or in the Inbox
- **THEN** the list is grouped by deadline and the notice reads "Group by: Deadline"; on Upcoming nothing happens

### Requirement: Single-key shortcuts can be turned off
The client SHALL offer a per-device switch "Single-key shortcuts" in Settings → General → Keyboard, on by default. While it is off, no shortcut whose first key is a single letter, number, punctuation or symbol character pressed without Ctrl, Alt or ⌘ SHALL run, including the sequences that start with one (`g` then a key); shortcuts with Ctrl, Alt or ⌘ and the named keys (arrows, Enter, Escape, Tab, Delete, the function keys, Space) SHALL keep working, and typing in a text field is unaffected either way (WCAG 2.2 2.1.4 Character Key Shortcuts).

#### Scenario: Speech input does not run commands
- **WHEN** a person who uses speech input turns Single-key shortcuts off and says "quick" while the Today list has focus
- **THEN** no quick add opens and nothing else runs, and Ctrl+K still opens search

#### Scenario: On by default
- **WHEN** a new device opens the app
- **THEN** pressing `q` opens the quick add

### Requirement: Go keys choose the sidebar space
The go sequences SHALL show the sidebar space of the screen they open (`app-shell` "Sidebar spaces"): `g e` SHALL open Notes and show the Notes space, `g` then `Shift+H` SHALL open Habits and show the Habits space, and every `g` sequence that opens a task screen (Inbox, Today, Upcoming, the calendar, a method view, Labels, Views, All projects and the others) SHALL show the Tasks space; `g s`, `g ?` and the other sequences that open a neutral screen SHALL keep the space as it was. No key SHALL be added or moved for the spaces: `g n` stays Go to Anytime and `g h` stays Go to Updates. The `?` sheet and the keyboard guide SHALL describe `g e` as opening Notes with the Notes sidebar and `g` then `Shift+H` as opening Habits with the Habits sidebar, generated from the registry. The space is device state, so the keys work offline and nothing is sent or converged.

#### Scenario: Into notes and back
- **WHEN** the user in Today presses `g e`, then `g t`
- **THEN** Notes opens with the Notes space in the sidebar, then Today opens with the Tasks space

#### Scenario: Into habits
- **WHEN** the user in Today presses `g` then `Shift+H`
- **THEN** Habits opens with the Habits space in the sidebar

#### Scenario: Settings in between
- **WHEN** the user in the Notes space presses `g s`
- **THEN** Settings opens and the sidebar still shows the Notes space

#### Scenario: Anytime keeps its key
- **WHEN** the user presses `g n`
- **THEN** Anytime opens with the Tasks space, as before this change

### Requirement: Daily note keys
The shortcut registry SHALL register `g j` (`go.dailyNote`, global scope) opening today's daily note while the user's Daily notes setting is on, and `[` and `]` in the daily-note scope opening the previous and next day while no text field has focus. The registry's conflict check SHALL cover them, the keyboard guide SHALL list them, and `g j` SHALL do nothing while the setting is off.

#### Scenario: Listed in the guide
- **WHEN** the keyboard guide is generated with `make docs`
- **THEN** it lists `g j` under Go and `[` and `]` under Notes, and the conflict test passes

#### Scenario: In a text field
- **WHEN** the caret is in a daily note's text and the user types `[`
- **THEN** the character is typed and no other day opens

### Requirement: Registered shortcuts across keyboard layouts

The web shortcut dispatcher SHALL resolve an eligible binding by the typed character first. If no typed binding claims the press, it SHALL accept the physical KeyA–KeyZ position for a non-Latin letter or the physical Digit1–Digit9 position for a printable non-digit. A symbol with a typed binding SHALL take precedence over a positional fallback. This rule SHALL apply to each sequence step, respect text entry, composition and the single-key shortcut setting, and pass the matched digit to numeric actions. Matching SHALL work offline and resulting task changes SHALL converge through existing operations.

#### Scenario: Latin layout letter
- **WHEN** a US or French AZERTY keyboard types `a` on an eligible task row
- **THEN** Add subtask opens regardless of the physical key position

#### Scenario: Greek letter and modified shortcuts
- **WHEN** the Greek layout types `α` from KeyA on an eligible row or `κ` from Ctrl+KeyK
- **THEN** Add subtask or Search opens respectively

#### Scenario: Russian sequence
- **WHEN** the Russian layout types `п` then `е` from KeyG and KeyT
- **THEN** the app navigates to Today

#### Scenario: French AZERTY number row
- **WHEN** French AZERTY types `&` from Digit1 on an eligible task and no typed binding claims the key
- **THEN** the task's priority is set to 1

#### Scenario: Typed symbol has precedence
- **WHEN** a key produces a symbol with an eligible binding
- **THEN** the symbol binding runs even when the physical position could trigger another binding

#### Scenario: Text entry and disabled single-key shortcuts
- **WHEN** a bare key eligible for fallback is pressed during text entry, composition or AltGraph input, or with single-key shortcuts disabled
- **THEN** the bare fallback shortcut does not run

### Requirement: Keyboard hints only where a key can be pressed
The app SHALL show shortcut key badges and lines that only name keys (such as the tooltip's "· G then T") only on a device where a key can be pressed. A device counts as such when it has a fine pointer or a pointer that hovers (a mouse, a trackpad, a hovering pen: every computer, and a phone or tablet with one attached), or once the page has received a key press that an on-screen keyboard cannot make: a key pressed outside a text field, a chord with Ctrl, Alt or Meta, or Tab or Escape. On any other device (a phone or tablet used by touch alone) no badge and no keys-only line SHALL be shown, in menus, sheets, buttons, tooltips, the command palette, fields and prompts, whatever the "Show shortcut hints" preference says.

A hidden hint SHALL leave no empty gap, no separator and no "then" or "or" behind. The change SHALL apply without a reload when a pointer is attached or the first such key is pressed, and SHALL last until the page is closed or reloaded; nothing is stored, so it needs no network, changes no task data and syncs nothing.

The cheat sheet and the keyboard guide in Help are reference and SHALL list their keys on every device. A key named inside a sentence that says something else too SHALL stay, so the sentence stays whole. A control's shortcut SHALL stay exposed to assistive technology (`aria-keyshortcuts` and the accessible description) on every device.

#### Scenario: A task's menu on a phone
- **WHEN** the user opens a task's actions sheet on a phone with nothing attached
- **THEN** Complete, Labels and Move to trash show no key badge, and each label runs to the edge of its row

#### Scenario: The same menu on a computer
- **WHEN** the user opens a task's menu on a computer
- **THEN** Complete shows `c`, Labels `Shift+L` and Move to trash `Delete / Backspace`, as before

#### Scenario: A picker's hint line
- **WHEN** the label picker opens on a phone or on a computer
- **THEN** no line naming Enter or Esc is shown under it, and the dialog has no empty line in its place

#### Scenario: A search field
- **WHEN** the user opens Settings on a phone with nothing attached
- **THEN** the search field shows no `/`

#### Scenario: A keyboard without a pointer
- **WHEN** the user of a tablet with a keyboard case and no trackpad presses `j` in a list or Tab in a dialog
- **THEN** the badges and hint lines appear at once and stay until the app is closed or reloaded

#### Scenario: Typing on the on-screen keyboard
- **WHEN** the user types a title and taps Enter on the phone's on-screen keyboard
- **THEN** no badge or hint line appears

#### Scenario: A mouse or trackpad attached
- **WHEN** the user attaches a keyboard with a trackpad to a tablet while a menu is open
- **THEN** the menu shows its key badges without a reload

#### Scenario: A touch laptop
- **WHEN** the app runs on a laptop with a touch screen
- **THEN** badges and hint lines are shown, whichever input the user last used

#### Scenario: The cheat sheet on a phone
- **WHEN** the user opens the keyboard shortcuts sheet on a phone with nothing attached
- **THEN** every row lists its keys

#### Scenario: A screen reader with a keyboard
- **WHEN** a screen reader user moves to Complete in a task's menu on a tablet before pressing any key the app can see
- **THEN** the item still announces its shortcut `c`

#### Scenario: Offline
- **WHEN** the device is offline
- **THEN** hints are hidden and shown by the same rules, since nothing is fetched or stored

### Requirement: Keys of features that are off
A shortcut that opens or starts a feature the current workspace has off (`workspaces` "Workspace features") SHALL do nothing: the `g` keys of Notes, today's note, the Calendar views, Habits, Focus, Review, the Daily check, Close the day and Statistics, and `y` (Start or Stop tracking) with Time tracking off. The registry and the cheat sheet SHALL stay unchanged, so no key is reassigned and no conflict can appear.

#### Scenario: g f with Focus off
- **WHEN** the current workspace has Focus off and the user presses `g` then `f`
- **THEN** the page does not change

#### Scenario: y with Time tracking off
- **WHEN** the current workspace has Time tracking off and the user presses `y` on a selected task
- **THEN** no entry starts

### Requirement: Keys in a text field wait for the input method
While an input method is composing in a text field of the web app, Enter, Escape, Tab, the arrow keys, Home and End SHALL belong to the input method: neither the field nor anything around it SHALL save, cancel, close, pick or move focus or a highlight on them. Once composition has ended they SHALL act as already specified. This SHALL hold in every interface language and offline, and it SHALL store nothing of its own.

#### Scenario: Renaming while composing
- **WHEN** an input method is composing in a project or section name being renamed and the user presses Enter or Escape
- **THEN** the name is neither saved nor discarded, the field stays open with what was being composed, and Escape after composition still discards the rename

#### Scenario: A suggestion list while composing
- **WHEN** an input method is composing in a picker's search field and the user presses ↓ or Enter
- **THEN** the highlight does not move and nothing is picked, and Enter after composition picks the highlighted option

#### Scenario: A form or panel around the field
- **WHEN** an input method is composing in a field inside a form, editor or panel that closes on Escape or applies on Enter, and the user presses one of them
- **THEN** the form, editor or panel stays open and nothing is applied, and the same key after composition acts as before

#### Scenario: A composing key reported as key code 229
- **WHEN** the browser reports a composing Escape as key code 229 without marking it as composing
- **THEN** it counts as composing: no overlay closes, no shortcut runs and the field keeps its text

#### Scenario: The inline title editor while composing
- **WHEN** an input method is composing in a task's inline title editor and the user presses Escape or Shift+Enter
- **THEN** the editor stays open, the title is not changed and no task page opens

### Requirement: Keys are not printed as instructions
A screen SHALL NOT print a sentence, footer or badge whose purpose is to teach keys: no line under a calendar grid (Month, Plan, Quarter, Year), above the timeline's grid, at the top of the Daily check or at the foot of a picker dialog (labels, assignee), no prefix sentence in the command palette and no keycap inside a button such as the Inbox's Process. A shortcut SHALL be discoverable where the interface guide's rule 5 puts it: a control's tooltip, its menu item, the palette's command rows, the cheat sheet, the keyboard guide in Help and the sequence spotlight, or as a badge in the chrome only while "Show shortcut hints" is on. The keys themselves are unchanged. Nothing here touches data, so it is the same offline and on every device.

#### Scenario: Month on a computer
- **WHEN** the user opens Month at 1280 px with a mouse
- **THEN** nothing is printed under the grid, and `?` lists the arrows, `j`, `k` and `q` for the calendar

#### Scenario: A picker dialog
- **WHEN** the user presses `L` on a task in a list with a mouse attached
- **THEN** the Labels dialog shows the picker and no line naming Enter or Esc

#### Scenario: Process the Inbox
- **WHEN** the Inbox has tasks to sort at 1280 px
- **THEN** the Process button reads "Process" with its icon and no `P` keycap, and its tooltip names the key

#### Scenario: Daily check
- **WHEN** the user opens the Daily check at 390 px or 1280 px
- **THEN** no sentence about `f`, `c` or Enter is printed above the groups

### Requirement: One key for the quick add popup
`Shift+Q` SHALL open the command bar in Add mode on every screen outside a text field and an open dialog, including list screens that have their own quick add, where `q` keeps focusing that quick add. The task SHALL take the screen's defaults as in "Add mode". A screen that binds `Shift+Q` itself (the Notes page's note from a template) SHALL keep it. The key SHALL be listed under Everywhere in Help → Keyboard shortcuts.

#### Scenario: From Today
- **WHEN** the user is on Today, outside a text field, and presses `Shift+Q`
- **THEN** the command bar opens in Add mode with focus in its field, and a task added there is due today

#### Scenario: Notes keep their key
- **WHEN** the user presses `Shift+Q` on the Notes page
- **THEN** a new note from a template starts, as before

### Requirement: Date and project keys in a task list
In a task list or board, `t` SHALL open the date dialog of the actions menu ("Date for N tasks") and `Shift+M` SHALL open the actions menu at Move to project, each for the ticked tasks, else for the selected task. The writes SHALL be the menu's own ops with Undo, applied offline at once and converging like any date or project change. Scopes that bind `t` (timeline, calendar views) SHALL keep it.

#### Scenario: Date for the selected task
- **WHEN** a task is selected in a list, nothing is ticked, and the user presses `t`, types `fri` and presses Enter
- **THEN** the task is due next Friday, and Undo puts the old date back

#### Scenario: Move the ticked tasks
- **WHEN** three tasks are ticked and the user presses `Shift+M`
- **THEN** the actions menu for the three tasks opens at Move to project, and picking a project moves all three

#### Scenario: The timeline keeps its key
- **WHEN** a project shows as a timeline and the user presses `t`
- **THEN** the timeline goes back to today and no date dialog opens

### Requirement: Go to the start view
The shortcut registry SHALL register `g` then `Shift+V` (`go.start`, global scope, Go section) opening this device's start view, resolved as a launch resolves it and as choosing the Tasks space opens it: a built-in screen, a saved view, a project, a display, the last list used under Last used, Today under All workspaces when the start view is not one it combines, and the Inbox when the start view was deleted. The command palette SHALL offer "Go to start view" with the same keys. The registry's conflict check SHALL cover the key, and the `?` sheet and the keyboard guide SHALL list it. The start view is device state, so the key works offline and nothing is sent or converged.

#### Scenario: Back to a saved view
- **WHEN** the start view is the saved view "Soon" and the user, in a project, presses `g` then `Shift+V`
- **THEN** the saved view "Soon" opens with the Tasks space in the sidebar

#### Scenario: Built-in start view
- **WHEN** the start view is Today and the user, in Settings, presses `g` then `Shift+V`
- **THEN** Today opens

#### Scenario: From the palette
- **WHEN** the user types "start view" in the command palette
- **THEN** "Go to start view" is offered with the keys `g` `Shift+V`

### Requirement: q opens the quick add panel where there is no list
On a computer (a window at least 48 rem wide), `q` outside a text field on a page that has no list of its own SHALL open the quick add panel (`web-app` "Quick add panel"), and the calendar's `q` SHALL open it with the focused day; on a list page `q` SHALL keep focusing the list's row. In Settings, and in a narrower window, `q` SHALL open the command bar in Add mode as before. The key SHALL stay registered once, with no new conflict.

#### Scenario: On the calendar
- **WHEN** the person is on the calendar's day view for Friday and presses `q`
- **THEN** the panel opens with focus in its row, and a task added there is due Friday

#### Scenario: In Settings
- **WHEN** the person presses `q` in Settings
- **THEN** the command bar opens in Add mode, as before

### Requirement: The list's keys on a task page
On a task page, with focus on the page and not in a field, the keys that act on a list's selected task SHALL act on the open task: F2 SHALL put the caret in its title with the text selected, c SHALL complete or reopen it, t SHALL open its date, d its deadline, e its estimate and b its Blocked by picker. A key that would change a task the person may not edit SHALL do nothing. Each key SHALL be listed in the shortcut help and the keyboard guide.

#### Scenario: Estimate from the keyboard
- **WHEN** a task page is open and the person presses e
- **THEN** the estimate opens for typing, as e does on the selected row of a list

#### Scenario: Rename from the keyboard
- **WHEN** a task page is open and the person presses F2
- **THEN** the title is focused with its text selected, and Enter saves it

### Requirement: Reaching a section heading from the keyboard
In a list with sections, Shift+U SHALL move focus to the heading of the selected task's section, where . opens the section's menu, F2 renames it and Alt+↑ / Alt+↓ move it. With no selected task, or a task outside a section, the key SHALL do nothing.

#### Scenario: Open a section's menu without the mouse
- **WHEN** a task in the section Planning is selected and the person presses Shift+U, then .
- **THEN** the menu of Planning opens

### Requirement: Won't do key
In a task list, `w` SHALL close the selected task, or the ticked tasks, as Won't do, as the Won't do action of the row menu and the bulk actions does, with the same toast and Undo; on a task page `w` SHALL do the same for the task. On a task already closed as Won't do, `w` SHALL reopen it. It SHALL do nothing on a task completed as done, on a task the person cannot edit and on a contextual row. The key SHALL be listed in the cheat sheet, shown beside Won't do in the row menu and the task menu, and it SHALL be off with the other single keys when single-key shortcuts are turned off.

#### Scenario: One task
- **WHEN** the user selects the open task "Repaint the fence" in a list and presses w
- **THEN** the task leaves the list and a toast "1 task marked Won't do" offers Undo

#### Scenario: Ticked tasks
- **WHEN** three tasks are ticked and the user presses w
- **THEN** all three are closed as Won't do in one batch with one Undo

#### Scenario: Reopen
- **WHEN** the user selects a Won't do task in Completed and presses w
- **THEN** the task is open again

#### Scenario: Single keys off
- **WHEN** single-key shortcuts are turned off and the user presses w on a selected task
- **THEN** nothing happens
