## ADDED Requirements

### Requirement: Projects as a native screen on iPhone and iPad
With Native screens on, on iPhone and iPad, when the shell can draw it, the Projects tab SHALL be a native screen with one card per top-level project: its name, its colour, the web card's numbers (done of total, or open tasks for an area) and its next task, marked when pinned. Below the cards SHALL be the places whose feature is on. Every word and number SHALL come from the web app.

#### Scenario: Open a project
- **WHEN** the person taps a project's card
- **THEN** the project's list opens as a tap on the web card opened it

#### Scenario: Older app
- **WHEN** the app does not list the capability
- **THEN** the Projects tab is the web page

### Requirement: Changes from the native Projects screen
The native Projects screen SHALL offer New project, which asks for a name and opens the new project, and a menu with From a template… and Archived projects, which open the web app's dialog and page. Holding a card SHALL offer Pin to sidebar or Unpin from sidebar, and Archive with Undo. Each change SHALL go through the write the web page makes.

#### Scenario: New project
- **WHEN** the person taps New project, types "Garden" and confirms
- **THEN** a project named Garden exists and its list opens

#### Scenario: Pin from the hold menu
- **WHEN** the person holds a card and picks Pin to sidebar
- **THEN** the project is pinned in the sidebar and its card shows the mark

### Requirement: A native task page on iPhone
With Native screens on, on an iPhone, Open details in the quick sheet SHALL open a native task page when the web app gives it: the title and its done circle, the notes, When with the quick sheet's picks, Reminders, Repeat, Project, Priority, Labels, the subtasks with their circles and a field to add one, and rows for attachments, activity and all details. Every word and change SHALL come from the web app, with its Undo; offline the changes go to the outbox.

#### Scenario: Tick a subtask
- **WHEN** the person taps the circle of an open subtask on the native task page
- **THEN** the subtask is done, the progress counts it, and the toast offers Undo

#### Scenario: Edit notes
- **WHEN** the person edits plain notes on the native task page and leaves the field
- **THEN** the task's notes are the new text everywhere after sync

### Requirement: The web task page behind the native one
On the native task page, a row it does not draw (Reminders, Repeat, attachments, activity, all details) and notes that are not plain text SHALL open the web task page. A task that is done or in a project shared read-only SHALL show its values without changes. When the web app cannot give the page, Open details SHALL open the web task page as before.

#### Scenario: A detail the page does not draw
- **WHEN** the person taps Repeat
- **THEN** the web task page opens

#### Scenario: Older server
- **WHEN** the web app has no task page to give
- **THEN** Open details opens the web task page
