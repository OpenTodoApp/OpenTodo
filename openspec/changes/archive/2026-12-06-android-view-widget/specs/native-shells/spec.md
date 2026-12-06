## ADDED Requirements

### Requirement: Configurable View and Workspace widget on Android
The Android shell SHALL provide a resizable home-screen widget ("View") whose workspace and view are configured per widget instance, reusing the web app's widget publication and task completion pipeline.

#### Scenario: Choosing workspace and view when placing or reconfiguring the widget
- **WHEN** a user places a View widget, reconfigures it from the launcher, or taps its header
- **THEN** a native sheet rendered with OpenTodo's synced theme lets the user select a workspace ("All workspaces" or a published workspace) and a view (Today, Upcoming, Inbox, or a project in that workspace)
- **AND** saving updates that widget immediately with matching rows, count, and header title

#### Scenario: Completing or opening tasks from a View widget
- **WHEN** the user taps a task's completion circle in a View widget
- **THEN** the widget hides the row optimistically and queues completion through the existing background web run
- **WHEN** the user taps a task row
- **THEN** the app opens directly to that task

#### Scenario: Locked account hides task content
- **WHEN** the account is encrypted and locked
- **THEN** the View widget shows no task titles, workspace names, or project names, displaying only the locked state and task count
