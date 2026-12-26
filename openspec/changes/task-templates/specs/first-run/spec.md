## MODIFIED Requirements

### Requirement: More features in the sidebar
While the current workspace has any feature off and the person is its owner or an admin, the sidebar's footer SHALL show, beside the notification bell, in the sidebar, the icon rail and the phone drawer, a quiet button with the `blocks` icon and a small unfilled number, named and titled "n more features", n being the number of features off. It SHALL stay out of the destinations, favourites, projects, labels and views. Activating it SHALL open a sheet with the workspace's feature tiles as in Add more (each with its line, in the same order, with What each one does), each writing at once, disabled under one line while offline, and "Hide this button". The button SHALL leave when every feature is on. "Hide this button" SHALL write `features` into `tips` as an ordinary operation, so no device of the account shows the button again; Add features in More and Settings → Features stay. The button SHALL never show on a demo instance, in All workspaces or to a member who cannot change the switches.

#### Scenario: A new account
- **WHEN** a new owner who skipped the guide opens the Inbox on a 1280 px screen
- **THEN** the sidebar's footer shows the blocks button with 8 beside the bell, named "8 more features", and activating it opens a sheet whose first tile is Notes with its line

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
Help SHALL have a page "What else it can do" in Get started, opened by the screen id `first-run/more`, with one short section per feature — Notes, Habits, Routines, Calendar, Focus, Reviews, Time tracking, Locations, Task templates — and one for Next, each with one everyday example and a link to that feature's guide, and one line saying where to turn the features on. It SHALL be reachable from the setup's Turn on what you need, from the sidebar footer's features sheet, from Settings → Features and from Help's index, and SHALL be part of the in-app Help, so it opens offline.

#### Scenario: From the guide
- **WHEN** a new user activates "What each one does" on Turn on what you need while offline
- **THEN** the page opens in the Help panel, the Routines section shows its example and a link to the Routines guide, and the setup stays open behind it

#### Scenario: Task templates section
- **WHEN** a user opens What else it can do while offline
- **THEN** the page has a Task templates section after Locations, with a packing list as its example and a link to the Task templates guide

### Requirement: Full-page setup
The first time an account opens the Inbox, the app SHALL show a **setup** that fills the page over it, one step at a time:
1. **Welcome**: "Welcome to OpenTodo." and three plain sentences: a quiet place for everything you have to do; it runs on your own server, with no ads and no tracking; start small and turn on more whenever you like.
2. **How do you work?**: one plain sentence saying what Open Loops is and that the choice can be changed later in Settings, then Simple lists, Lists with method hints or Full Open Loops method as large cards, each title on one line and with one plain sentence saying what changes on screen, and a "What is Open Loops?" link that opens the method overview in the Help panel. Simple lists SHALL be preselected. Choosing Lists with method hints or Full Open Loops method SHALL show the starter setup offer of the `open-loops` capability. The choice SHALL be written when the person moves on from this step.
3. **What is it for?**: four starts, Personal life (Calendar, Notes, Habits), Work (Calendar, Notes, Focus, Time tracking, Reviews), Studying (Calendar, Notes, Focus, Habits) and Home and family (Calendar, Routines, Locations, Habits), each naming the features it turns on, and "Start with just the basics" (Calendar). On a new account Personal life SHALL be preselected; picking a start SHALL replace the next step's switches with its features and SHALL write nothing.
4. **Turn on what you need**: the nine feature switches of the account's default workspace (workspaces "Workspace features") as tiles, each with one plain line, in the order Notes, Habits, Routines, Calendar, Focus, Reviews, Time tracking, Locations, Task templates, switched as the start says (no start turns Task templates on), with "What each one does", which opens the Help page What else it can do while the setup keeps its step. A sentence SHALL name the start and say that Inbox, Today and the lists are always there. Toggling a tile SHALL write nothing; moving on SHALL send the switches that differ from the workspace's in one change. While offline the tiles SHALL be disabled under one line saying they need a connection, and moving on SHALL write none.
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

#### Scenario: Task templates tile
- **WHEN** a new owner picks Home and family, turns the Task templates tile on in Turn on what you need and continues
- **THEN** the tile was the ninth and off until then, and the default workspace has Routines, Locations, Habits and Task templates turned on in one change
