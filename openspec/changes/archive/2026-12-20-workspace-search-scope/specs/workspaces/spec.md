## MODIFIED Requirements

### Requirement: The current workspace on a device
Each device SHALL remember the current workspace (never synced; the default workspace on a device that has not chosen one, or whose chosen workspace is gone). The sidebar's header row SHALL be the workspace control: the current workspace's icon or colour and name, opening a switcher that lists the user's workspaces with their Inbox and Today counts, marks the current one, and offers "New workspace" and "Manage workspaces". Every view, group, count, search and quick add SHALL show and act on the current workspace only, the command bar's search included (in All workspaces it searches every shown workspace and names each result's workspace): Inbox, Today, Upcoming, Calendar, Loop home, Next, Waiting, Anytime, Someday, Assigned to me, Completed, Updates, Trash, Filter, Review, Statistics, the Favourites, Projects, Labels and Filters groups, the labels overview, the archived projects list and the Plan. Switching SHALL keep the current view when it exists in the target workspace (the Inbox stays the Inbox) and open the Inbox otherwise. The switcher SHALL be reachable by keyboard from the sidebar and through the palette commands "Switch to workspace …" (one entry per workspace) and "New workspace"; no default key SHALL be assigned.

#### Scenario: Switch keeps the view
- **WHEN** the user is in Today of "Personal" with 4 tasks and switches to "Work"
- **THEN** Today shows Work's tasks due today, the sidebar's groups show Work's projects and labels, Inbox and Today counts are Work's, and the header reads "Work"

#### Scenario: Switch from a project
- **WHEN** the user is in the project "Garden" of "Personal" and switches to "Work"
- **THEN** the Inbox of Work opens, and switching back to Personal opens Personal's Inbox (the device does not return to "Garden")

#### Scenario: Remembered per device
- **WHEN** the user switches to "Work", reloads the app, and opens the app on another device
- **THEN** this device opens in Work and the other device opens in the workspace it last used

#### Scenario: Chosen workspace gone
- **WHEN** the device last used a workspace the user has since left or deleted
- **THEN** the app opens in the default workspace and a toast says the workspace is no longer available

#### Scenario: Offline switch
- **WHEN** the device is offline
- **THEN** the switcher lists the cached workspaces with their counts and switching works

#### Scenario: Palette crosses workspaces
- **WHEN** the user is in "Personal", opens the palette and types the title of a task that lives in "Work"
- **THEN** the task is not listed; only in All workspaces does the same search list it, with "Work" as its marker, and picking it switches the device to Work and opens the task

#### Scenario: Keyboard only
- **WHEN** the user focuses the workspace control with the keyboard, presses Enter, moves with the arrows and presses Enter on "Work"
- **THEN** the device switches to Work and focus lands on the page heading

