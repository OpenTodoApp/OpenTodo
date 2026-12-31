# first-run Specification

## Purpose
Defines what a person sees the first time they sign in on a server: a full-page setup that welcomes them, asks how they work and what the account is for, turns on the features that fit and points to support, without a tour overlay; then the first-day checklist and one-time suggestions.

## Requirements

### Requirement: Welcome note for the owner
The welcome note SHALL be a dialog thanking the owner for installing OpenTodo, with a link to open an issue on GitHub, a link to join the OpenTodo Discord server, a link to star the repository, a Buy Me a Coffee button followed by a quieter text link to sponsor on GitHub Sponsors, and one primary button that closes it. Every link SHALL open in a new tab and SHALL load nothing from the linked site into the app. It SHALL no longer open on its own: the setup's It's all set carries its support links, and finishing the setup records `welcome` as `seen` through the op log. Settings → About SHALL let the owner open the note again, and the same links SHALL be available in Help and in Settings → About.

#### Scenario: New server
- **WHEN** the owner creates the owner account on a new server and the app opens
- **THEN** the setup is shown and no welcome dialog, and It's all set offers Buy me a coffee, Star OpenTodo on GitHub and GitHub Sponsors

#### Scenario: Discord link in the note
- **WHEN** the owner opens the note from Settings → About and activates its Discord row
- **THEN** the Discord invite opens in a new tab, the note stays open, and the app has made no request to Discord before or after the activation

#### Scenario: Invited member
- **WHEN** a member invited by the owner signs in for the first time
- **THEN** no welcome dialog is shown

#### Scenario: Upgraded server
- **WHEN** the owner of a server that already has tasks upgrades to a version with the setup
- **THEN** neither the setup nor a welcome dialog is shown

### Requirement: Sample tasks
The setup's It's all set SHALL offer "Start with three sample tasks" beside Open OpenTodo; choosing it SHALL create the tasks and leave the setup. It SHALL create three tasks in the Inbox as ordinary operations on the device, each marked with the additive task field `sample` (true): one that explains the task panel in its notes, one due today at 10:00 with a 15-minute estimate, and one with a subtask. No label, project or other entity SHALL be created. The tasks SHALL sync, edit, complete and trash like any task, and SHALL converge by last-writer-wins per field like any task. A sample task's row SHALL show the muted word "Sample" in its metadata line and its panel SHALL show a one-line notice with "Remove sample tasks". "Remove sample tasks", offered in that notice, in the Inbox header's overflow while a sample task exists, and in the first-day checklist, SHALL trash every task still marked `sample`, open or completed, as ONE batch with the usual Undo toast. Sample tasks, open or completed, SHALL be excluded from Statistics, the Loop pulse and the weekly digest through the marker; completing one SHALL keep the marker. The offer SHALL appear once per account: after it is taken, or after the setup is finished, It's all set SHALL not offer it again, on any device.

#### Scenario: Take the offer
- **WHEN** a new user activates "Start with three sample tasks" on It's all set
- **THEN** the setup closes, and the Inbox shows the sample tasks each marked "Sample", one due today at 10:00 with 15 m in Today, one with a subtask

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
- **WHEN** a user who took the offer reopens the setup from Settings
- **THEN** It's all set shows Open OpenTodo and no sample offer

### Requirement: First-day checklist
**Your first day** SHALL be a sheet with three steps whose done state is read from local data and never written: "Add a task" (a task not marked `sample` exists), "Plan today" (a task has a due date the user set, or Today was opened after the first task), and "Get it on another device" (the app is installed on this device, or the account's sync state shows a second device). Each step SHALL name one action that leads to it ("Add a task" goes to the Inbox), and the sheet SHALL offer "Remove sample tasks" while any sample task exists. Once the setup is finished, and until every step is done, the sidebar's More group SHALL list "Start guide" with "n of 3 done", which opens this sheet, with "Hide" in its menu; the entry SHALL leave when all three are done or when hidden. Hiding SHALL write the additive preference `start_checklist` as `hidden` through the operation log, so no device of the account shows the entry again; it SHALL converge by last-writer-wins and SHALL be written offline through the outbox. The entry SHALL never be a primary sidebar destination and SHALL never appear on a demo instance.

#### Scenario: Steps tick from data
- **WHEN** a new user added "Call the dentist" and gave it tomorrow's date, and has not installed the app
- **THEN** the More group reads "Start guide · 2 of 3 done" and the sheet shows the third step open with "Install the app" as its action

#### Scenario: Done
- **WHEN** the user installs the app on the device
- **THEN** the third step is done, the More entry is gone on this device, and nothing was written for it

#### Scenario: Hide
- **WHEN** the user chooses Hide in the entry's menu on the laptop while offline, then both devices sync
- **THEN** the entry is gone on the laptop at once and on the phone after sync, and `start_checklist` reads `hidden` in the export

#### Scenario: Second device counts
- **WHEN** the user signs in on their phone and it syncs
- **THEN** the laptop's third step is done the next time the laptop syncs

### Requirement: Plain words in the setup
The setup and the offers it shows SHALL be understandable without Help. A method term (the method's name, a move, a principle, a context, the Loop home, the Places) SHALL appear only with a plain explanation in the same sentence or as the text of a link to its Help page. Option labels SHALL describe what the person gets, never an internal mode name. A test SHALL fail when a setup string uses a term from the method vocabulary without one of these.

#### Scenario: A newcomer reads the second step
- **WHEN** a person who has never heard of Open Loops reaches "How do you work?"
- **THEN** the step says in one sentence what Open Loops is, each choice says what changes on screen in everyday words, and no label reads "Companion", "Lists only" or "Open Loops first"

#### Scenario: The starter labels offer
- **WHEN** the person picks Lists with method hints and has no context label
- **THEN** the offer to create the four context labels says, in the same sentence, that a context is where or how a task can be done and that any label starting with @ is one

#### Scenario: Same words in every language
- **WHEN** the interface language is German
- **THEN** the setup shows the translated labels, sentences and offers, and `make i18n-check` reports no missing or untranslated entry for them

### Requirement: One-time suggestions
The app SHALL offer two features at the moment they would help, each as the second control of a toast that the person's own action shows, never as a dialog, banner or row, and each at most once per account:
- **Track as a habit**: when the person completes, from a list, the panel or the calendar, an occurrence of a repeating task with a calendar rule that is not a habit, and its series then holds at least three completed occurrences, while the current workspace allows Habits and the person's Habits choice is not off. The completion toast SHALL keep its Undo. The control SHALL mark the series as a habit and, while the Habits choice is not decided, turn Habits on in the same batch, then say "Tracked as a habit".
- **Repeat every day** or **Repeat every week**: when the person adds, from a list's quick add, a top-level task with no repeat rule and no date whose title, trimmed and compared without case, matches at least two other top-level tasks without a repeat rule completed in the last 35 days. The median gap between their completion days SHALL pick every day (two days or less) or every week (more). The control SHALL set that rule on the new task as one step with Undo.

Offering a suggestion SHALL write its id into the additive preference `tips` (a comma-separated list; clients SHALL keep ids they do not know) as an ordinary operation, synced to the person's devices, written offline through the outbox and converging by last-writer-wins. A suggestion whose id is in `tips` SHALL never be offered again on any device of the account. Suggestions SHALL never be offered on a demo instance.

#### Scenario: Third run
- **WHEN** a user with Habits not decided completes "Run", `every day`, for the third time
- **THEN** the toast reads "“Run” completed" with Undo and "Track as a habit", and activating it marks "Run" as a habit, turns Habits on, and says "Tracked as a habit"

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
While any feature the person can turn on is off, the sidebar's footer SHALL show, beside the notification bell, in the sidebar, the icon rail and the phone drawer, a quiet button with the `blocks` icon and a small unfilled number, named and titled "n more features". The features it counts SHALL be the current workspace's features that are off, when the person is its owner or an admin and the workspace is not All workspaces, and the person's own switches that start off and are off: People, Goals, Objectives (only while the workspace allows Reviews), Time sectors, Energy levels and Billing. It SHALL stay out of the destinations, favourites, projects, labels and views. Activating it SHALL open a sheet with, under short headings, the features a release added that the account has not been offered yet (New, first, each tile saying New instead of Off), the workspace's tiles for its owner and admins (as in Add more, in the same order, disabled under one line while offline), and the person's own switches (Just for you, working offline), each tile with its line and writing at once, What each one does, and "Hide this button". Opening the sheet SHALL record the new features it shows as offered by writing `seen:<feature>` into `tips` as one ordinary operation. The button SHALL leave when every counted feature is on. "Hide this button" SHALL write `features` and the shown new features into `tips` as one ordinary operation; after that the button SHALL show only while a new feature not yet offered to the account is off, counting only those, and SHALL leave once its sheet has been opened. Add features in More and Settings → Features stay. The button SHALL never show on a demo instance. Writes to `tips` work offline through the outbox and converge across devices, keeping every id.

#### Scenario: A new account
- **WHEN** a new owner who skipped the guide opens the Inbox on a 1280 px screen
- **THEN** the sidebar's footer shows the blocks button with 12 beside the bell, named "12 more features", and activating it opens a sheet whose first tile is People under New, then Notes with its line

#### Scenario: Workspace features all on
- **WHEN** an owner whose workspace has every feature on, and who never turned People or Goals on, opens the Inbox
- **THEN** the button shows 6, and turning People on in the sheet sets the person's People switch

#### Scenario: All on
- **WHEN** the owner turns on the last counted feature that was off in that sheet
- **THEN** the button leaves the footer

#### Scenario: Hidden
- **WHEN** the owner chooses Hide this button in the sheet on the laptop, offline, and the phone syncs later
- **THEN** the button is gone on the laptop at once and on the phone after sync, and More still offers Add features

#### Scenario: A new feature after Hide
- **WHEN** an owner who hid the button before People existed, with People, Goals and Notes off, updates to the release that adds People
- **THEN** the button shows "1 more feature"; its sheet shows People first under New; once it is closed the button is gone, and Goals and Notes never brought it back

#### Scenario: A member
- **WHEN** a member who is not an admin opens a shared workspace with Notes off and Goals off
- **THEN** the button counts Goals and not Notes, and its sheet has no workspace tiles

### Requirement: What else it can do
Help SHALL have a page "What else it can do" in Get started, opened by the screen id `first-run/more`, with one short section per feature — Notes, Habits, Routines, Calendar, Focus, Reviews, Time tracking, Locations — and one for Next, each with one everyday example and a link to that feature's guide, and one line saying where to turn the features on. It SHALL be reachable from the setup's Turn on what you need, from the sidebar footer's features sheet, from Settings → Features and from Help's index, and SHALL be part of the in-app Help, so it opens offline.

#### Scenario: From the guide
- **WHEN** a new user activates "What each one does" on Turn on what you need while offline
- **THEN** the page opens in the Help panel, the Routines section shows its example and a link to the Routines guide, and the setup stays open behind it

### Requirement: Full-page setup
The first time an account opens the Inbox, the app SHALL show a **setup** that fills the page over it, one step at a time:
1. **Welcome**: "Welcome to OpenTodo." and three plain sentences: a quiet place for everything you have to do; it runs on your own server, with no ads and no tracking; start small and turn on more whenever you like.
2. **How do you work?**: one plain sentence saying what Open Loops is and that the choice can be changed later in Settings, then Simple lists, Lists with method hints or Full Open Loops method as large cards, each title on one line and with one plain sentence saying what changes on screen, and a "What is Open Loops?" link that opens the method overview in the Help panel. Simple lists SHALL be preselected. Choosing Lists with method hints or Full Open Loops method SHALL show the starter setup offer of the `open-loops` capability. The choice SHALL be written when the person moves on from this step.
3. **What is it for?**: four starts, Personal life (Calendar, Notes, Habits), Work (Calendar, Notes, Focus, Time tracking, Reviews), Studying (Calendar, Notes, Focus, Habits) and Home and family (Calendar, Routines, Locations, Habits), each naming the features it turns on, and "Start with just the basics" (Calendar). On a new account Personal life SHALL be preselected; picking a start SHALL replace the next step's switches with its features and SHALL write nothing.
4. **Turn on what you need**: the feature switches of the account's default workspace (workspaces "Workspace features") but Sharing, which stays on, as eight tiles, each with one plain line, in the order Notes, Habits, Routines, Calendar, Focus, Reviews, Time tracking, Locations, switched as the start says, with "What each one does", which opens the Help page What else it can do while the setup keeps its step. A sentence SHALL name the start and say that Inbox, Today and the lists are always there. Toggling a tile SHALL write nothing; moving on SHALL send the switches that differ from the workspace's in one change. While offline the tiles SHALL be disabled under one line saying they need a connection, and moving on SHALL write none.
5. **It's all set**: what was chosen ("Lists with method hints, with Notes, Habits and Calendar.") and that everything can change later in Settings, then Buy me a coffee, Star OpenTodo on GitHub and the GitHub Sponsors link, each opening a new tab and loading nothing from the linked site into the app, and **Open OpenTodo**, which closes the setup.

A person who cannot change the default workspace's switches (not its owner or an admin) SHALL go from How do you work? to It's all set. The setup SHALL be a modal dialog filling the viewport at every width, drawn on one dark stage whatever the app's theme (a night-blue ground with the person's accent), with the product's mark, the step indicator, **Skip setup** (except on the last step), **Back** (from the second step to the one before the last) and the primary button. Every way of leaving it (Skip setup, Escape, the browser's Back, Open OpenTodo, Start with three sample tasks) SHALL finish it: stored with the account's preferences as an ordinary operation (`first_run`), together with the welcome note's (`welcome` = `seen`), so neither returns on its own on that account, on a second device after sync included. Leaving before How do you work? is passed SHALL leave the "How you work" preference unwritten, so it reads as `lists`. The setup SHALL wait for this device's first sync, SHALL open only on an account with no task, and SHALL never open on a demo instance. It SHALL work offline except for the fourth step's switches, which are workspace directory data; its other writes are the operations above, which converge by last-writer-wins.

Settings → Account → How you work SHALL end with a "Setup" row: its title, one line naming what the setup covers ("Welcome, how you work, a start and your features."), its state ("Finished" or "Not finished", from the synced `first_run` preference), and an "Open setup" button. The button SHALL open the setup over the current screen at its first step, on this device, with no start preselected and the switches as the workspace has them, writing nothing until a step writes; leaving it SHALL write nothing else. The row SHALL follow the card's row layout and SHALL be reachable with Tab.

#### Scenario: Complete the setup
- **WHEN** a new owner continues on Welcome, picks Lists with method hints and declines the starter labels, picks Work, turns Habits on too and continues, then activates Open OpenTodo
- **THEN** the preference is `companion`, the default workspace has Notes, Habits, Focus, Reviews and Time tracking turned on in one change, It's all set named them, the setup is gone, and reopening the app on another device after sync shows no setup

#### Scenario: Continue with the preselected choices
- **WHEN** a new user continues through every step without choosing
- **THEN** the preference is `lists` and the default workspace has Notes and Habits on beside Calendar

#### Scenario: Just the basics
- **WHEN** a new user activates Start with just the basics and continues
- **THEN** only Calendar is on in Turn on what you need, and moving on changes no switch

#### Scenario: Offline
- **WHEN** the device is offline on Turn on what you need
- **THEN** the tiles are disabled under one line saying they need a connection, Continue moves on without writing a switch, and It's all set names the features the workspace has on

#### Scenario: A member
- **WHEN** a person whose default workspace they cannot manage opens the app for the first time
- **THEN** the setup has three steps: Welcome, How do you work? and It's all set

#### Scenario: Open Loops first from the start
- **WHEN** a new user picks Full Open Loops method and accepts the starter labels
- **THEN** the four context labels exist and the start view is left as it was

#### Scenario: Skip setup
- **WHEN** the user activates Skip setup on Welcome
- **THEN** the setup closes for good, the Inbox's empty view is shown, `welcome` is `seen` and the preference reads `lists`

#### Scenario: Closed with Escape
- **WHEN** the user presses Escape on How do you work? without choosing
- **THEN** the setup closes, the preference reads `lists`, and it does not return on any device of the account

#### Scenario: Learn before choosing
- **WHEN** the user activates "What is Open Loops?" on How do you work?
- **THEN** the method overview opens in the Help panel and the setup keeps its step

#### Scenario: On a phone
- **WHEN** a new account opens the Inbox on a 390×844 screen
- **THEN** the setup fills the screen, each step scrolls as one page, the method cards and the starts stack, and each method title stays on one line

#### Scenario: Shown again from Settings
- **WHEN** a user who finished the setup, with Habits on, activates "Open setup" in the "Setup" row, which reads "Finished", continues to What is it for? and on
- **THEN** the setup opens on Welcome over Settings, no start is preselected, Turn on what you need shows Calendar and Habits on, and leaving it with Skip setup writes nothing

#### Scenario: Not finished yet
- **WHEN** a user who has not finished the setup opens How you work
- **THEN** the "Setup" row reads "Not finished" and its button opens the setup
