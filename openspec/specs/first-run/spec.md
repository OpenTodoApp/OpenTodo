# first-run Specification

## Purpose
Defines what a person sees the first time they sign in on a server: a short in-app start that produces a first task, a chosen appearance and an understanding of where things are, without a tour overlay.

## Requirements

### Requirement: Three-step first run
The first time an account opens the app, the Inbox SHALL show its ordinary page (header, quick add, the rows or the empty view) and, over it, a **start guide** with three steps, one at a time:
1. Add your first task: a quick add inside the step (the same quick add as the Inbox's), focused, with one example; the task lands in the Inbox behind the guide, and adding one moves the guide on.
2. Add more: one plain sentence saying the app starts with tasks, lists and the calendar and that the rest can be turned on now or later in Settings, then the eight feature switches of the account's default workspace (workspaces "Workspace features"), the same tiles as Settings → Workspaces → Features, each writing at once, each with one plain line saying what it is for, in the order Notes, Habits, Routines, Calendar, Focus, Reviews, Time tracking, Locations, and a "What each one does" link that opens the Help page What else it can do in the Help panel while the guide keeps its step. While offline the switches are disabled under one line saying they need a connection. Installing the app is not a step: it is the first-day checklist's third step.
3. How do you want to work: one plain sentence saying what Open Loops is and that the choice can be changed later in Settings, then Simple lists, Lists with method hints or Full Open Loops method, each with one plain sentence saying what changes on screen, and a "What is Open Loops?" link that opens the method overview in the Help panel. Simple lists is preselected. Light, dark or system follows as a second row of the same step.

The guide SHALL be a centred dialog from 640 px up and a bottom sheet below it, leaving the Inbox visible behind, and SHALL never be a row of the list. Each step SHALL be skippable, and the guide SHALL be closable at any step in every way an overlay closes (Close, Escape, a tap on the scrim, "Skip all"); closing it in any way counts as finishing it. Skipping or closing on the third step, or before it, SHALL leave the "How you work" preference unwritten, so it reads as `lists`. Finishing, in any way, SHALL be stored with the account's preferences as an ordinary operation, so the guide never returns on its own on that account, on a second device after sync included. The guide SHALL open only after the owner's welcome note, when that is shown, has been closed, and SHALL never open on a demo instance. Choosing Lists with method hints or Full Open Loops method SHALL show the starter setup offer of the `open-loops` capability. Choosing Full Open Loops method SHALL offer to open on the Loop home on this device. The guide SHALL work offline except for the second step's switches, which are workspace directory data: its other writes are the operations above, which converge by last-writer-wins.

Settings → Account → How you work SHALL end with a "Start guide" row: its title, one line naming what the guide covers ("Add a first task, add more, choose how you work."), its state ("Finished" or "Not finished", from the synced `first_run` preference), and an "Open the start guide" button. The button SHALL go to the Inbox and open the guide there at its first step, on this device, without writing anything until a step writes; closing it SHALL return nowhere else and write nothing. The row SHALL follow the card's row layout (label and description on the left, the action on the right) and SHALL be reachable with Tab.

#### Scenario: Complete the first run
- **WHEN** a new owner adds a task, turns Habits on in Add more, picks Lists with method hints, declines the starter labels and picks dark
- **THEN** the guide closes, the task is in the Inbox behind it the whole time, the preference is `companion`, the app is dark, the default workspace has Habits on and Notes still off, and reopening the app on another device after sync shows no guide

#### Scenario: Continue with the preselected choice
- **WHEN** a new user goes through the third step with Continue without choosing
- **THEN** the preference is `lists` and no method hint is shown

#### Scenario: Add more offline
- **WHEN** the device is offline on the second step
- **THEN** the switches are disabled under one line saying they need a connection, and Continue still moves on and Skip all still closes the guide

#### Scenario: Open Loops first from the start
- **WHEN** a new user picks Full Open Loops method and accepts the starter labels and the Loop home as start view
- **THEN** the sidebar shows the Open Loops destinations, the four context labels exist, and the next launch on this device opens the Loop home

#### Scenario: Skip all
- **WHEN** the user activates Skip all on the first step
- **THEN** the guide closes for good, the Inbox's empty view is shown, and the preference reads `lists`

#### Scenario: Closed with Escape
- **WHEN** the user presses Escape on the third step without choosing
- **THEN** the guide closes, the preference reads `lists`, and it does not return on any device of the account

#### Scenario: Learn before choosing
- **WHEN** the user activates "What is Open Loops?" on the third step
- **THEN** the method overview opens in the Help panel and the guide keeps its step and the task already added

#### Scenario: On a phone
- **WHEN** a new account opens the Inbox on a 390×844 screen
- **THEN** the guide is a sheet at the bottom of the screen with one step, the page header and the Inbox are visible above it, and the sheet is at most two thirds of the screen high

#### Scenario: After the welcome note
- **WHEN** a new owner opens a fresh server
- **THEN** the welcome note is shown first, and the start guide opens after it is closed

#### Scenario: Shown again from Settings
- **WHEN** a user who finished the guide opens Settings → Account → How you work and activates "Open the start guide" in the "Start guide" row, which reads "Finished"
- **THEN** the Inbox opens with the guide at its first step over it, adding a task there puts it in the Inbox behind the guide, and closing the guide writes nothing

#### Scenario: Not finished yet
- **WHEN** a user who closed the welcome note but has not finished the guide opens How you work
- **THEN** the "Start guide" row reads "Not finished" and its button opens the guide over the Inbox

#### Scenario: What each tile is for
- **WHEN** a new user reaches Add more on a 390×844 screen
- **THEN** Notes, Habits and Routines come first, every tile shows its name and one line such as "Rules that run steps for you" under Routines, and the intro names tasks, lists and the calendar

#### Scenario: Learn more before turning on
- **WHEN** the user activates "What each one does" on Add more
- **THEN** What else it can do opens in the Help panel, and closing it returns to Add more with the switches as they were

### Requirement: Welcome note for the owner
The first time the owner opens a server whose owner account was created in the last seven days and has no task yet, the app SHALL show a dialog thanking them for installing OpenTodo, with a link to open an issue on GitHub, a link to join the OpenTodo Discord server, a link to star the repository, a Buy Me a Coffee button followed by a quieter text link to sponsor on GitHub Sponsors, and one primary button that closes it. Every link SHALL open in a new tab and SHALL load nothing from the linked site into the app. Closing the dialog in any way SHALL record the preference `welcome` as `seen` through the op log, and the dialog SHALL never show again on any device of that account. It SHALL NOT show to members, on a demo instance, or for an account that already had tasks when the app opened or is older than seven days. The same links SHALL be available in Help and in Settings → About, where the owner can open the note again.

#### Scenario: New server
- **WHEN** the owner creates the owner account on a new server and the app opens
- **THEN** the dialog "Thanks for installing OpenTodo" is shown with the issue, Discord, star and coffee links and, after the coffee button, the GitHub Sponsors link, and after "Start using OpenTodo" it is gone, also after a reload and on the owner's phone after sync

#### Scenario: Discord link in the note
- **WHEN** the owner activates the Discord row of the welcome note
- **THEN** the Discord invite opens in a new tab, the note stays open, and the app has made no request to Discord before or after the activation

#### Scenario: Invited member
- **WHEN** a member invited by the owner signs in for the first time
- **THEN** no welcome dialog is shown

#### Scenario: Upgraded server
- **WHEN** the owner of a server that already has tasks upgrades to a version with the welcome note
- **THEN** no welcome dialog is shown

### Requirement: Sample tasks
The start guide's first step SHALL offer "Start with three sample tasks" beside its quick add. Choosing it SHALL create three tasks in the Inbox as ordinary operations on the device, each marked with the additive task field `sample` (true): one that explains the task panel in its notes, one due today at 10:00 with a 15-minute estimate, and one with a subtask. No label, project or other entity SHALL be created. The tasks SHALL sync, edit, complete and trash like any task, and SHALL converge by last-writer-wins per field like any task. A sample task's row SHALL show the muted word "Sample" in its metadata line and its panel SHALL show a one-line notice with "Remove sample tasks". "Remove sample tasks", offered in that notice, in the Inbox header's overflow while a sample task exists, and in the first-day checklist, SHALL trash every task still marked `sample`, open or completed, as ONE batch with the usual Undo toast. Sample tasks, open or completed, SHALL be excluded from Statistics, the Loop pulse and the weekly digest through the marker; completing one SHALL keep the marker. The offer SHALL appear once per account: after it is taken, or after the guide is finished, the first step SHALL not offer it again, on any device.

#### Scenario: Take the offer
- **WHEN** a new user activates "Start with three sample tasks" on the guide's first step
- **THEN** the Inbox behind the guide shows three tasks each marked "Sample", one due today at 10:00 with 15 m, one with a subtask, and the guide moves to its second step

#### Scenario: Remove in one tap
- **WHEN** the user has completed one sample task, edited another's title and activates "Remove sample tasks" in the Inbox header's overflow
- **THEN** all three go to the Trash as one batch, the toast reads "3 sample tasks removed" with Undo, and Undo restores all three with the edited title

#### Scenario: Never counted
- **WHEN** the user completes the sample task due today and opens Statistics, the Loop home and, the next week, receives the digest
- **THEN** none of them counts that completion, and the Loop pulse's completed-per-day shows nothing for it

#### Scenario: Offline and across devices
- **WHEN** the offer is taken on the phone while offline and the laptop later syncs
- **THEN** the laptop shows the three tasks marked "Sample", and removing them on the laptop empties the phone's Inbox of them after its next sync

#### Scenario: Older server
- **WHEN** the device syncs the sample tasks with a server that does not know `sample`
- **THEN** the field's operations are rejected as unknown, the tasks themselves sync as ordinary tasks, and the device keeps showing them as samples

#### Scenario: Offered once
- **WHEN** a user who took the offer reopens the start guide from Settings
- **THEN** the first step shows its quick add and no sample offer

### Requirement: First-day checklist
After the start guide's third step, the guide SHALL show a last view, "Your first day", with three steps whose done state is read from local data and never written: "Add a task" (a task not marked `sample` exists), "Plan today" (a task has a due date the user set, or Today was opened after the first task), and "Get it on another device" (the app is installed on this device, or the account's sync state shows a second device). Each step SHALL name one action that leads to it, and the view SHALL offer "Remove sample tasks" while any sample task exists. Until every step is done, the sidebar's More group SHALL list "Start guide" with "n of 3 done", which opens this view, with "Hide" in its menu; the entry SHALL leave when all three are done or when hidden. Hiding SHALL write the additive preference `start_checklist` as `hidden` through the operation log, so no device of the account shows the entry again; it SHALL converge by last-writer-wins and SHALL be written offline through the outbox. The entry SHALL never be a primary sidebar destination and SHALL never appear on a demo instance.

#### Scenario: Steps tick from data
- **WHEN** a new user added "Call the dentist" and gave it tomorrow's date, and has not installed the app
- **THEN** the More group reads "Start guide · 2 of 3 done" and the view shows the third step open with "Install the app" as its action

#### Scenario: Done
- **WHEN** the user installs the app on the device
- **THEN** the third step is done, the More entry is gone on this device, and nothing was written for it

#### Scenario: Hide
- **WHEN** the user chooses Hide in the entry's menu on the laptop while offline, then both devices sync
- **THEN** the entry is gone on the laptop at once and on the phone after sync, and `start_checklist` reads `hidden` in the export

#### Scenario: Second device counts
- **WHEN** the user signs in on their phone and it syncs
- **THEN** the laptop's third step is done the next time the laptop syncs

### Requirement: Plain words in the start guide
The start guide and the offers it shows SHALL be understandable without Help. A method term (the method's name, a move, a principle, a context, the Loop home, the Places) SHALL appear only with a plain explanation in the same sentence or as the text of a link to its Help page. Option labels SHALL describe what the person gets, never an internal mode name. A test SHALL fail when a start guide string uses a term from the method vocabulary without one of these.

#### Scenario: A newcomer reads the second step
- **WHEN** a person who has never heard of Open Loops reaches "How do you want to work?"
- **THEN** the step says in one sentence what Open Loops is, each choice says what changes on screen in everyday words, and no label reads "Companion", "Lists only" or "Open Loops first"

#### Scenario: The starter labels offer
- **WHEN** the person picks Lists with method hints and has no context label
- **THEN** the offer to create the four context labels says, in the same sentence, that a context is where or how a task can be done and that any label starting with @ is one

#### Scenario: Same words in every language
- **WHEN** the interface language is German
- **THEN** the second step shows the translated labels, intro and offers, and `make i18n-check` reports no missing or untranslated entry for them

### Requirement: One-time suggestions
The app SHALL offer two features at the moment they would help, each as the second control of a toast that the person's own action shows, never as a dialog, banner or row, and each at most once per account:
- **Track as a habit**: when the person completes, from a list, the panel or the calendar, an occurrence of a repeating task with a calendar rule that is not a habit, and its series then holds at least three completed occurrences, while the current workspace allows Habits and the person's Habits choice is not off. The completion toast SHALL keep its Undo. The control SHALL mark the series as a habit and, while the Habits choice is not decided, turn Habits on in the same batch, then say "Tracked as a habit".
- **Repeat every day** or **Repeat every week**: when the person adds, from a list's quick add, a top-level task with no repeat rule and no date whose title, trimmed and compared without case, matches at least two other top-level tasks without a repeat rule completed in the last 35 days. The median gap between their completion days SHALL pick every day (two days or less) or every week (more). The control SHALL set that rule on the new task as one step with Undo.

Offering a suggestion SHALL write its id into the additive preference `tips` (a comma-separated list; clients SHALL keep ids they do not know) as an ordinary operation, synced to the person's devices, written offline through the outbox and converging by last-writer-wins. A suggestion whose id is in `tips` SHALL never be offered again on any device of the account. Suggestions SHALL never be offered on a demo instance.

#### Scenario: Third run
- **WHEN** a user with Habits not decided completes "Run", `every day`, for the third time
- **THEN** the toast reads "Task completed" with Undo and "Track as a habit", and activating it marks "Run" as a habit, turns Habits on, and says "Tracked as a habit"

#### Scenario: Offered once
- **WHEN** the same user later completes "Stretch", `every day`, for the third time, on their phone after sync
- **THEN** the toast shows Undo only

#### Scenario: Habits off
- **WHEN** a user who turned Habits off completes a daily task for the third time
- **THEN** no suggestion is offered and `tips` is unchanged

#### Scenario: Same task every week
- **WHEN** a user completed "Water the plants" on the 1st and the 8th, and on the 15th adds "water the plants " in the Inbox
- **THEN** a toast offers "Repeat every week", and activating it gives the new task `every week` with Undo

#### Scenario: A date was typed
- **WHEN** the same user instead adds "Water the plants tomorrow"
- **THEN** the Inbox's toast says where the task went, and no repeat suggestion is offered

#### Scenario: Offline
- **WHEN** the suggestion is offered while the device is offline
- **THEN** `tips` is written through the outbox, the action works offline, and after sync no device offers that suggestion again

### Requirement: More features in the sidebar
While the current workspace has any feature off and the person is its owner or an admin, the sidebar's footer SHALL show, beside the notification bell, in the sidebar, the icon rail and the phone drawer, a quiet button with the `blocks` icon and a small unfilled number, named and titled "n more features", n being the number of features off. It SHALL stay out of the destinations, favourites, projects, labels and views. Activating it SHALL open a sheet with the workspace's feature tiles as in Add more (each with its line, in the same order, with What each one does), each writing at once, disabled under one line while offline, and "Hide this button". The button SHALL leave when every feature is on. "Hide this button" SHALL write `features` into `tips` as an ordinary operation, so no device of the account shows the button again; Add features in More and Settings → Features stay. The button SHALL never show on a demo instance, in All workspaces or to a member who cannot change the switches.

#### Scenario: A new account
- **WHEN** a new owner who skipped the guide opens the Inbox on a 1280 px screen
- **THEN** the sidebar's footer shows the blocks button with 7 beside the bell, named "7 more features", and activating it opens a sheet whose first tile is Notes with its line

#### Scenario: All on
- **WHEN** the owner turns on the last feature that was off in that sheet
- **THEN** the button leaves the footer

#### Scenario: Hidden
- **WHEN** the owner chooses Hide this button in the sheet on the laptop, offline, and the phone syncs later
- **THEN** the button is gone on the laptop at once and on the phone after sync, and More still offers Add features

#### Scenario: A member
- **WHEN** a member who is not an admin opens a shared workspace with Notes off
- **THEN** no "more features" button is shown

### Requirement: What else it can do
Help SHALL have a page "What else it can do" in Get started, opened by the screen id `first-run/more`, with one short section per feature — Notes, Habits, Routines, Calendar, Focus, Reviews, Time tracking, Locations — and one for Next, each with one everyday example and a link to that feature's guide, and one line saying where to turn the features on. It SHALL be reachable from the start guide's Add more step, from Settings → Features and from Help's index, and SHALL be part of the in-app Help, so it opens offline.

#### Scenario: From the guide
- **WHEN** a new user activates "What each one does" on Add more while offline
- **THEN** the page opens in the Help panel, the Routines section shows its example and a link to the Routines guide, and the guide stays open behind it
