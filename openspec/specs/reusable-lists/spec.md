# reusable-lists Specification

## Purpose
Lets a project be a reusable list, such as groceries or packing: adding an item already on it reopens that item instead of duplicating it, ticked items stay in its Completed group on every device, duplicates two devices added converge on one item, and new items can be sorted into aisle sections. Defines the title matching the web client and the server share and the reuse flag of the task API.

## Requirements

### Requirement: Reusable list mode
A project SHALL be markable as a reusable list through its synced `reusable` field, from a "Reusable list" switch in the "Reusable list…" step of the project menu (named for what it sets, menus-one-order) (an anchored step of the menu, never a modal dialog), off by default. Editors, admins and the owner of a shared project SHALL be able to change it; viewers SHALL see the mode and SHALL NOT change it. The mode SHALL be written as an ordinary project operation, applied locally first so it works offline, and SHALL converge by last-writer-wins on every member's devices. Turning it off SHALL write nothing to the project's tasks.

#### Scenario: Turn on offline
- **WHEN** the owner of "Groceries" turns on Reusable list while offline
- **THEN** the list switches to the reusable presentation at once, and every member's devices show it after the owner's device and theirs sync

#### Scenario: Concurrent changes
- **WHEN** one member turns the mode on and another, offline, renames the project, and both sync
- **THEN** every device shows the renamed project in reusable mode

#### Scenario: Viewer
- **WHEN** a viewer opens the "Reusable list…" step of a reusable shared project's menu
- **THEN** the switch is shown on and disabled, and no operation can be queued

### Requirement: Adding an existing item reopens it
In a reusable list, adding a task from quick add whose name (its title without a quantity, "Quantities on list items") normalizes equal to that of a live top-level task of the project SHALL NOT create a task. Normalization SHALL ignore case, accents, surrounding white space, repeated white space and one trailing full stop, and SHALL be identical in the web client and the server, pinned by shared test vectors. A completed match SHALL be reopened in place, keeping its section, notes and labels, with the add's parsed tokens and quantity applied to it; an open match SHALL be scrolled into view and left unchanged unless the add brings a different quantity. A toast SHALL say which happened and offer Add anyway, which creates the task as an ordinary add. Matching SHALL run on the device's local data, so it works offline. Undo SHALL restore the previous completion.

#### Scenario: Milk comes back
- **WHEN** "Milk" is ticked off in the Dairy section of a reusable list and the user adds "milk " from quick add
- **THEN** the ticked Milk is reopened in Dairy, no new task exists, and the toast reads "Milk is back on the list"

#### Scenario: Already on the list
- **WHEN** "Bread" is open and the user adds "Bread"
- **THEN** nothing is written, the Bread row flashes once, and the toast reads "Bread is already on the list"

#### Scenario: Add anyway
- **WHEN** the user chooses Add anyway on that toast
- **THEN** a second, new Bread task is created as an ordinary add

#### Scenario: Accents and case
- **WHEN** "Café" is ticked off and the user adds "CAFE"
- **THEN** Café is reopened

#### Scenario: Subtasks never match
- **WHEN** the project has a subtask "Milk" under "Breakfast" and the user adds "Milk"
- **THEN** a new top-level task is created

#### Scenario: Same vectors on both sides
- **WHEN** the shared normalization vectors are evaluated by the web client and by the server
- **THEN** both produce the same normalized title and the same chosen match for every vector

### Requirement: Ticked items stay in a reusable list
A reusable list SHALL end with a completed group headed "Completed" with its count, like any project's, on every device, whatever the device's "Show completed tasks" preference, in the list's Order by like any project's Completed group (`task-list-presentation` "Completed group in a project"), most recently completed first under manual order, closed by default with its open state remembered per device. Unticking an item in the group SHALL reopen it. The Project menu SHALL NOT offer "Show completed tasks" in a reusable list, and the line "n completed tasks hidden" SHALL NOT appear there.

#### Scenario: Partner's phone
- **WHEN** Alice ticks off Eggs in the shared reusable "Groceries" and Bob, who never changed any display preference, opens it after sync
- **THEN** Bob's list ends with "Completed 1" holding Eggs

### Requirement: Duplicate items converge
When a device that may edit a reusable list holds two or more live, open, top-level tasks of that project whose titles normalize equal, and none of them has notes, subtasks, comments, attachments, reminders, time entries or a recurrence rule, the device SHALL tombstone all of them except the one with the smallest id, as ordinary deletions shown in the activity log as a merged duplicate and restorable from the Trash. Because every device chooses the same survivor, devices SHALL converge on one item without coordination. A task that carries any of those things SHALL never be tombstoned this way. Viewers' devices SHALL NOT perform it.

#### Scenario: Two phones add eggs offline
- **WHEN** Alice and Bob both add "Eggs" to the shared reusable list while offline, and both sync
- **THEN** after their next sync both devices show one Eggs, the other one is in the Trash, and the history records a merged duplicate

#### Scenario: Duplicate with a note
- **WHEN** one of two open "Eggs" items has the note "free range"
- **THEN** both stay on the list

### Requirement: Aisle sections
While a reusable list has "Sort into aisles" on, the user SHALL be offered to add the nine standard aisle sections (produce, bakery, dairy and eggs, meat and fish, frozen, pantry, drinks, household, personal care), named in the app's language and each carrying its fixed aisle key. A new item added from quick add without a section token SHALL be placed in the first live section of the project whose aisle key matches a word or a sequence of up to four words of its title (the longest wins) in the bundled vocabulary of the app's language, falling back to English. Without a matching section or word it SHALL go where quick add places it today. A reopened item SHALL NOT be moved. The vocabulary SHALL be bundled and evaluated on the device, with no network request.

#### Scenario: Yoghurt to Dairy
- **WHEN** a reusable list with aisle sections and an app in English receives the new item "Greek yoghurt"
- **THEN** the item is created in the section keyed `dairy`, even if it was renamed "Fridge"

#### Scenario: Other language, same list
- **WHEN** a member using the app in Italian adds "latte" to the same list
- **THEN** the item lands in the section keyed `dairy`, whatever its name

#### Scenario: Learned placement
- **WHEN** the user moves "Oat drink" from Drinks to Dairy, ticks it off and later adds "Oat drink" again
- **THEN** it is reopened in Dairy

#### Scenario: Unknown word
- **WHEN** the user adds "Birthday candles" and no vocabulary entry matches
- **THEN** the item is created in the current section or in "No section"

### Requirement: Reusing items through the API
`POST /api/v1/tasks` SHALL accept an optional boolean `reuse`. With `reuse: true` and a reusable target project, the server SHALL apply the same matching inside the creating transaction: a completed match SHALL be reopened through the op log, with the quantity rules of "Quantities on list items", and returned with status 200 and `"reused": "reopened"`, an open match SHALL be returned with status 200 and `"reused": "open"`, written only when the add brings a different quantity, and no match SHALL create the task with status 201. For an account with end-to-end encryption, or a ciphertext title, the server SHALL create the task with status 201 and `"reused": "unavailable"`. Without `reuse`, the route SHALL behave as before. The command-line client's `ot add` and the MCP task creation tool SHALL request reuse when the target project is reusable.

#### Scenario: Reopen through the API
- **WHEN** a client with a full token posts `{"title": "Milk", "project_id": "<groceries>", "reuse": true}` while Milk is ticked off there
- **THEN** the response is 200 with Milk and `"reused": "reopened"`, and every member's devices show Milk open after sync

#### Scenario: Unauthenticated
- **WHEN** the same request arrives without credentials
- **THEN** the response is 401 `unauthorized` and nothing changes

#### Scenario: Viewer
- **WHEN** a viewer of the shared list posts the same request
- **THEN** the response is 403 `forbidden` and Milk stays ticked off

#### Scenario: Encrypted account
- **WHEN** an account with end-to-end encryption posts a ciphertext title with `reuse: true`
- **THEN** a new task is created with status 201 and `"reused": "unavailable"`, and a device that later sees two qualifying duplicates collapses them

#### Scenario: A quantity through the API
- **WHEN** a client with a full token posts `{"title": "cream 6 dl", "project_id": "<groceries>", "reuse": true}` while "Cream 3 dl" is open there
- **THEN** the response is 200 with `"reused": "open"` and the title "Cream 6 dl", and the MCP `create_tasks` tool answers `already_on_list` with the same title for the same add

### Requirement: Ticked items are suggested while typing
In a reusable list's quick add (the list's line, a section's add row, and the phone's add sheet opened in the list), while the field has focus and no token suggestion is open, typing two or more characters SHALL list, by name without their quantity, the items an add would reopen whose name contains the name typed (without its tokens and its quantity), with the name matching of an add (case, accents and spaces at the ends ignored): one per name, the one "Adding an existing item reopens it" picks, none for a name with an open item and no occurrence records, the most recently ticked first, at most eight. No item SHALL be chosen until an arrow key moves into the list (hovering only highlights), so Enter SHALL still add what was typed. Enter on a chosen item, or a click, SHALL add the line with that item's exact name, followed or preceded by the typed quantity where it was typed, in place of the typed one, which reopens it as "Adding an existing item reopens it" says, with the line's tokens and notes applied, and clears the field; Esc SHALL close the list and keep the text, until the field is emptied. Open items, items of other projects and other projects' quick add SHALL get no suggestions. It SHALL work offline, from the device's own rows.

#### Scenario: A few letters bring an item back
- **WHEN** "Milk" and "Oat milk" are ticked in Groceries, "Oat milk" last, and the person types "mil" in its quick add, presses ↓ and Enter
- **THEN** the list showed "Oat milk" then "Milk", "Oat milk" is reopened in its place with "Oat milk is back on the list" and Undo, and the field is empty

#### Scenario: Enter alone still adds
- **WHEN** the person types "mil" and presses Enter without moving into the list
- **THEN** a new item "mil" is added, as before

#### Scenario: An ordinary project
- **WHEN** the person types "mil" in the quick add of a project that is not a reusable list
- **THEN** no ticked items are suggested

#### Scenario: The phone's add sheet
- **WHEN** the person opens the add sheet with the floating add button in Groceries, types "mil", presses ↓ and Enter
- **THEN** the sheet listed "Oat milk" then "Milk", "Oat milk" is reopened, the field is empty and the sheet stays open; in the Inbox the sheet suggests nothing

#### Scenario: A typed quantity is kept
- **WHEN** "Milk 3 l" is ticked in Groceries and the person types "milk 2 l", moves to "Milk" and presses Enter
- **THEN** the list showed "Milk", and the item is reopened as "Milk 2 l"

### Requirement: A reusable list's add in the native frames

On a reusable list the web app SHALL tell a native frame that its add button is not a plain task add, so the + opens the web app's sheet, which suggests the list's ticked items.

#### Scenario: Adding milk again on Android

- **WHEN** native screens are on and someone taps + on a reusable list with "Milk" ticked and types "mil"
- **THEN** the sheet suggests "Milk"

### Requirement: Quantities on list items
In a reusable list, a number at the end of an item's title, else at its start, SHALL be the item's quantity: alone, followed by one of the units g, gr, kg, mg, l, lt, dl, cl, ml, oz, lb, lbs, pc, pcs, pz, pkt, pack, packs, st, stk, stück, x or × (any case, with or without a space), or after a multiplier x or ×. A number is digits without a leading zero, a decimal with `.` or `,`, or ½, ¼, ¾. The quantity SHALL be split off only when the name left has a letter and is not a unit alone; a number with any other word SHALL stay in the name. Items SHALL match on their names without the quantity. When an add matches an item, the item SHALL keep its name and take the typed quantity in the place it was typed; a completed item added without a quantity SHALL drop its own; an open item added without a quantity, or with the same one (ignoring case, spaces and `,` for `.`), SHALL stay unchanged. An open item's new quantity SHALL be one undoable edit with the toast "Changed to {title}". The quantity SHALL stay in the title, written through the op log like any edit, so it works offline and converges by the title's last-writer-wins. Duplicate collapse SHALL keep comparing whole titles. The rules SHALL be identical in the web client and the server, pinned by the shared vectors.

#### Scenario: Cream comes back with a new quantity
- **WHEN** "Cream 3 dl" is ticked in Groceries and the user adds "cream 6 dl"
- **THEN** the item is reopened as "Cream 6 dl", no new item exists, and the toast reads "Cream 6 dl is back on the list"

#### Scenario: Back without a quantity
- **WHEN** "Cream 3 dl" is ticked and the user adds "Cream"
- **THEN** the item is reopened as "Cream"

#### Scenario: An open item takes a different quantity
- **WHEN** "Milk 2 l" is open and the user adds "Milk 3 l" while offline
- **THEN** the item is retitled "Milk 3 l" with the toast "Changed to Milk 3 l" and Undo, which brings back "Milk 2 l"

#### Scenario: Not a unit
- **WHEN** "Pizza" is ticked and the user adds "Pizza 4 stagioni"
- **THEN** a new item "Pizza 4 stagioni" is created

#### Scenario: Before the name
- **WHEN** "Milk" is ticked and the user adds "2x milk"
- **THEN** the item is reopened as "2x Milk"

#### Scenario: Two quantities offline
- **WHEN** two members' devices hold open items "Cream 3 dl" and "Cream 6 dl" after both sync
- **THEN** both items stay on the list
