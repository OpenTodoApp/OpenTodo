## ADDED Requirements

### Requirement: Sidebar view over the bridge
Over bridge version 2 the web app SHALL provide a `sidebar` view that lists exactly what the web sidebar lists at the same moment: the primary destinations in the person's order with their counts (also in words, for a screen reader), the favourites, the projects with their folders, colours and progress, the labels and the filters, which entry is selected, and each group's fold. A fold made through the `task` intent's `fold` action SHALL be stored where the web sidebar stores it. Entries for editing the sidebar SHALL open the web sidebar's own pages and dialogs. For an end-to-end encrypted account that is locked, the view SHALL carry the destinations and their counts only. The view reads local data only, so it works offline and follows every change that sync brings in.

#### Scenario: Same content
- **WHEN** an account has two favourites, a folder of three projects and four labels, and the `sidebar` view is computed while the web sidebar shows
- **THEN** both list the same entries in the same order, with the same counts, colours and folds

#### Scenario: A locked account
- **WHEN** an encrypted account is locked on the device
- **THEN** the `sidebar` view carries the destinations and their counts, and no project, label or filter name

#### Scenario: A project added elsewhere
- **WHEN** a project is created on the laptop and the tablet syncs
- **THEN** the `sidebar` view lists it in its place without the app being reopened

### Requirement: A task in the detail pane
When the shell shows a task's route in a detail pane beside a native list, the web app SHALL draw only the task page for that route, at the pane's width, and SHALL report the route as being in the pane. Closing the task SHALL report an empty pane instead of navigating back to the list. Opening another task while one is in the pane SHALL replace it without adding a history entry. Moving the task from the pane to the stack, or back, SHALL keep the page's state, because the page is not reloaded.

#### Scenario: Open, then another
- **WHEN** the person opens task A in the detail pane, then task B from the same list, then presses Back
- **THEN** B replaces A in the pane, and Back closes the pane and leaves the list where it was

#### Scenario: Narrower window
- **WHEN** a task is open in the detail pane with its notes being edited, and the window narrows below 900 dp
- **THEN** the task is pushed over the list with the notes still open and unsaved text kept
