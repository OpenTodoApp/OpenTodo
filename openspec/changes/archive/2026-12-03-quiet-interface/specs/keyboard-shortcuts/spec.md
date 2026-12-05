# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
