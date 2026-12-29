# open-loops Specification

## Purpose
Open Loops is OpenTodo's own task method, inspired by GTD. It defines the method's vocabulary, the per-user choice of how prominent the method is in the app (not at all, as a companion, or as the home screen), the Loop home, the references from screens to the method's documentation, the context-label convention and the starter setup.

## Requirements

### Requirement: One method vocabulary
The product SHALL define the Open Loops vocabulary once, with a stable id per term:
- five moves: `catch`, `clarify`, `place`, `do`, `review`
- seven principles
- seven Places: `inbox`, `next`, `waiting`, `scheduled`, `later`, `someday`, `projects`
- three Rhythms: `daily`, `weekly`, `monthly`
- three Horizons: `step`, `project`, `area`

Each term SHALL have a name and a one-sentence description in every shipped language. The app, the in-app Help and the site bundle SHALL show the same name for the same id. Ids SHALL be added but never renamed or reused. The method's name SHALL appear untranslated as a product name.

#### Scenario: Same words everywhere
- **WHEN** the interface language is German and the user opens the Loop home, then the Help page for Clarify
- **THEN** the tile and the Help page title show the same German name for the move `clarify`

#### Scenario: A missing translation
- **WHEN** a term has no translation in the interface language
- **THEN** the English name is shown and the i18n check fails the build

### Requirement: How you work preference
Each user SHALL have a "How you work" preference with the values, each shown with its label:
- `lists` (Simple lists)
- `companion` (Lists with method hints)
- `first` (Full Open Loops method)

It SHALL be stored as an additive field of the user's personal preferences, written as an operation and synced to every device of that user only. It SHALL be editable offline, take effect at once on the editing device, and converge by last-writer-wins. A missing, empty or unknown value SHALL read as `lists`, and the client SHALL keep the stored value unchanged. The preference SHALL be included in the JSON export. Changing it SHALL never write an operation on a task, project, label or view. It SHALL NOT change the sidebar's primary destinations, which are the same in every mode (`app-shell` "Sidebar structure").

#### Scenario: Existing account after upgrade
- **WHEN** a user who had the app before this change opens it
- **THEN** the preference reads `lists`, the start view and screens are exactly as before, and no operation is written

#### Scenario: Change on one device
- **WHEN** the user picks Full Open Loops method on the laptop while the phone is offline, and the phone later syncs
- **THEN** both devices show the method's hints, the phone without a reload, and the sidebar is unchanged

#### Scenario: Concurrent choices
- **WHEN** device A picks `companion` and device B picks `first`, both offline, and both sync
- **THEN** every device ends with the value written with the greater timestamp

#### Scenario: Unknown value from a newer client
- **WHEN** a device receives the value `coach`
- **THEN** it behaves as `lists` and writes no operation

#### Scenario: Switching back loses nothing
- **WHEN** a user in `first` mode switches to `lists`
- **THEN** every task, project, label and view is unchanged, and Anytime's next actions and Waiting stay reachable from Anytime, the Views page, the palette and their shortcuts

#### Scenario: Labels changed, values kept
- **WHEN** a user who chose "Companion" before this change opens Settings → How you work
- **THEN** "Lists with method hints" is selected, the stored value is still `companion`, and no operation was written

### Requirement: Choosing how you work in Settings
Settings → Account (the You group) SHALL offer "How you work" as three choices. Each choice SHALL have a one-sentence description in plain words and a "What is Open Loops?" link that opens the method overview in the Help panel. Choosing a method mode SHALL change no start view. Below the choices the section SHALL offer "Show the start guide again", which opens the start guide of the `first-run` capability at its first step on this device; it writes nothing until a step of the guide writes, and closing the guide leaves the preference as it was.

#### Scenario: Pick Open Loops first
- **WHEN** the user picks Full Open Loops method
- **THEN** the preference is written, no offer to change the start view is shown, and the device's start view is unchanged

#### Scenario: Learn before choosing
- **WHEN** the user activates "What is Open Loops?" in Settings
- **THEN** the method overview opens in the Help panel beside Settings, and closing it returns to the unchanged choice

#### Scenario: Start guide again
- **WHEN** a user in `companion` mode activates "Show the start guide again" and closes the guide on its first step
- **THEN** the preference still reads `companion`, no operation was written, and Settings is as it was

### Requirement: References to the method
In `companion` and `first` modes, every screen that serves a move SHALL name that move as a link beside its page title (on phones, in the subtitle line of the page bar), with the method's name in its text alternative:

| Screen | Move |
| --- | --- |
| Inbox | Catch |
| Inbox triage | Clarify |
| Next | Do |
| Waiting | Place |
| Someday | Place |
| Weekly review, Daily check, Monthly look | Review |
| Loop home | the method's overview |

The link SHALL open the method page for that move in the Help panel beside the screen, without leaving it. It SHALL add no row and no action to the page header. In `lists` mode no screen SHALL show it.

#### Scenario: Companion user on the Inbox
- **WHEN** a user in `companion` mode opens the Inbox
- **THEN** beside the title it reads "Catch · Open Loops", and activating it opens the Catch page in the Help panel while the Inbox stays as it was

#### Scenario: Lists only
- **WHEN** a user in `lists` mode opens the Inbox or the weekly review
- **THEN** no method link is shown and the page header is exactly as before this change

#### Scenario: Offline
- **WHEN** the installed app is offline and the user activates the Clarify link in triage
- **THEN** the Clarify page opens from the in-app Help

### Requirement: Context labels
A label whose name starts with `@` SHALL be a context. The Next view and the Loop home SHALL group by context. A task with no context SHALL be grouped under "Anywhere", and a task with several contexts SHALL be listed under each. Contexts SHALL remain ordinary labels in every other respect. With end-to-end encryption, the grouping SHALL be computed from the names decrypted on the device.

#### Scenario: Two contexts
- **WHEN** a next action has the labels `@calls` and `@errands`
- **THEN** it is listed under both groups in Next, and completing it removes it from both

#### Scenario: Not a context
- **WHEN** a label is named `urgent`
- **THEN** it does not create a group in Next

### Requirement: Starter setup
When the user chooses Open Loops (`companion` or `first`) at first run or in Settings, and the user has no context label, the app SHALL offer to create the context labels `@home`, `@computer`, `@calls` and `@errands`, with names in the interface language. They SHALL be created as ordinary label operations, offline-capable, and SHALL skip any label of the same name that already exists. Declining SHALL create nothing. No state about the offer SHALL be stored: it is shown only at the moment of choosing.

#### Scenario: Accept the starter labels
- **WHEN** a user without labels picks Companion and accepts the starter labels while offline
- **THEN** the four labels exist on this device at once and on the user's other devices after the next sync

#### Scenario: A label of the same name exists
- **WHEN** the user has a label `home` without `@` and accepts the starter labels
- **THEN** the four `@` labels are created and `home` is unchanged

#### Scenario: Contexts already exist
- **WHEN** the user already has a label `@office` and picks Open Loops first
- **THEN** no starter offer is shown

### Requirement: Place facts and actions
The Place move SHALL list, in two groups each headed with its count, the working projects without a next action ("Without a next action") and the stalled projects that are not in the first group ("Stalled"). Each row SHALL show the project as a link, one line of facts computed on the device from the local rows, and its actions.

Facts of a project without a next action, in this order, each only when it applies:
- what it holds: "n in Someday", "n waiting", or "Empty";
- the last completion in the project: "Nothing done since <day and month>", or "Nothing done yet" when none was ever completed and it has open tasks;
- "n open", the open top-level tasks;
- "n from earlier", the open tasks whose do-on date is before the user's local date.

Facts of a stalled project SHALL lead with why it is stalled: "No progress in n weeks", counted from its last completion or, when none, from the creation of its oldest open task; then "n open" and "n from earlier".

Actions:
- a project without a next action: its field to add or choose a next action (choose-next-action);
- a stalled project with a next action: that task's title and "Do today", which plans it for the user's local date as one edit with Undo;
- every row: a menu with "Doesn't need a next action" and "Put in maintenance" (both for those who may change the project's fields; each one edit with Undo, after which the project leaves the list) and "Open project".

Everything SHALL work offline and follow remote changes live.

#### Scenario: Why Family is stalled
- **WHEN** "Family" has a next action "Plan the trip", 4 open tasks, one planned for last Monday, and nothing completed since 3 October, and today is 1 December
- **THEN** Place lists "Family" under "Stalled" with "No progress in 8 weeks · 4 open · 1 from earlier", "Plan the trip" and "Do today"

#### Scenario: Do today
- **WHEN** the user activates "Do today" on "Family"
- **THEN** "Plan the trip" is planned for today, a toast offers Undo, and it shows in Today

#### Scenario: A project that needs no next step
- **WHEN** the owner chooses "Doesn't need a next action" on "Family" in Place
- **THEN** "Family" leaves Place, Place's count follows, and a toast offers Undo

#### Scenario: Without a next action
- **WHEN** "Learn Italian" has two Someday tasks and nothing completed yet
- **THEN** Place lists it under "Without a next action" with "2 in Someday · Nothing done yet · 2 open" and its field

### Requirement: Next-action choices are readable and discoverable
A next-action field (Place, and quick add opened from the weekly review's project walk) SHALL list the project's open tasks when the empty field gets focus, with none chosen, so choosing an existing task needs no undiscovered key. ↓ SHALL move into the list, Enter alone SHALL still add what was typed, and Esc SHALL close the list and keep the text. Each listed task's title SHALL wrap whole in its row instead of cutting to one line, so tasks with similar beginnings can be told apart. It SHALL work offline, from the device's own rows, and write nothing until a task is chosen or added, through the operation log as before.

#### Scenario: Focus lists the choices
- **WHEN** the user focuses the empty next-action field of a project with open tasks, on a computer or a touch screen
- **THEN** the open tasks are listed with none chosen, and pressing Enter after typing a new step still adds it as a new task

#### Scenario: A long title is readable
- **WHEN** a listed task's title is longer than the list is wide
- **THEN** the title wraps onto as many lines as it takes and is readable in full in its row

### Requirement: Choosing a next action among a project's open tasks
The next-action field of Place on the Loop home, and quick add opened from the weekly review's project walk (`q` or "Add a next action"), SHALL offer the project's open top-level tasks that are neither the current next action, nor blocked, nor assigned to someone else.

- **Listing:** while the field has focus, typing two or more characters SHALL list those whose name contains what was typed (case, accents and spaces at the ends ignored), in the project's list order, at most eight. ↓ in a field with fewer characters SHALL list them all, up to eight; on a touch screen, focusing the empty field SHALL list them with none chosen. Each row SHALL say what choosing it changes: "Someday" or "Starts <date>" for the start it leaves, and the name of the section it moves into ("No section" for none).
- **Choosing:** no task SHALL be chosen until an arrow key moves into the list (hovering only highlights), so Enter SHALL still add what was typed as a new task. Enter on a chosen task, or a click, SHALL make it the next action instead of adding a task, in one edit: it leaves Someday or a later start, and only when the current next action comes before it in the project's list, it moves just above that task, into that task's section. Esc SHALL close the list and keep the text.
- **Undo:** the edit SHALL be one undoable step, shown as "Next action for <project>" with Undo, which puts back the task's start, position and section.
- **Accessibility:** while it offers tasks, the field SHALL be a combobox with `aria-haspopup="listbox"` and `aria-expanded` saying whether the list is open; the listbox is named "Open tasks", the chosen option is the active descendant, and a polite live region announces the number of matches as the user types.

It SHALL work offline, from the device's own rows, and converge as any task edit does, field by field.

#### Scenario: Choose a Someday task in Place
- **WHEN** Place lists "Kitchen renovation", whose tasks "Call the tiler" and "Choose tiles" are in Someday, and the user types "call" into its field, presses ↓ and Enter
- **THEN** the list showed "Call the tiler" with "Someday", the task leaves Someday and becomes the project's next action without moving, no task is created, the project leaves Place, and "Next action for Kitchen renovation" offers Undo

#### Scenario: Undo
- **WHEN** the user activates Undo on that toast
- **THEN** "Call the tiler" is in Someday again at its old place, and Kitchen renovation is back in Place

#### Scenario: Enter alone still adds
- **WHEN** the user types "Call" into the same field and presses Enter without moving into the list
- **THEN** a new task "Call" is created in the project as its next action, and "Call the tiler" stays in Someday

#### Scenario: Choose another next action in the project walk
- **WHEN** the card for Garage shows the next action "Measure wall", and the user presses `q`, types "shelf", presses ↓ and Enter on "Buy shelf brackets", a task of Garage's section "Shopping" listed after it
- **THEN** the row said "No section", the dialog closes, "Buy shelf brackets" moves just above "Measure wall" with no section, the card shows it as the next action, and Next lists it

#### Scenario: Sequential project
- **WHEN** Garage is sequential, "Measure wall" is its next action and "Buy shelf brackets" waits in sequence after it, and the user chooses "Buy shelf brackets"
- **THEN** it moves just above "Measure wall" and is the next action, and "Measure wall" waits in sequence

#### Scenario: Browse without typing
- **WHEN** the field is empty and the user presses ↓
- **THEN** every task that may be chosen is listed in the project's order, the current next action is not among them, and Esc closes the list and sets `aria-expanded` to false

#### Scenario: Offline
- **WHEN** the device is offline and the user chooses a task in Place
- **THEN** the project leaves Place at once, and the edit is sent when the connection returns
